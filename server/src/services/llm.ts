import type { Response } from 'express';
import type {
  CompareResponse,
  CompareRow,
  Dataset,
  DatasetPreview,
  SimplifyResponse,
} from '../types.js';

interface LlmProviderConfig {
  kind: 'openai-compatible' | 'gemini';
  name: string;
  apiKey: string;
  baseUrl?: string;
  model: string;
}

let groqRotationIndex = 0;

function collectGroqKeys(): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  const pushKey = (raw?: string) => {
    const val = raw?.trim();
    if (val && !seen.has(val)) {
      seen.add(val);
      ordered.push(val);
    }
  };

  // Comma-separated pool
  const groqPoolRaw = process.env.GROQ_API_KEYS?.trim();
  if (groqPoolRaw) {
    for (const k of groqPoolRaw.split(',')) pushKey(k);
  }

  // Numbered keys GROQ_API_KEY_1 .. GROQ_API_KEY_N sorted numerically
  const numbered = Object.keys(process.env)
    .filter((k) => /^GROQ_API_KEY_\d+$/.test(k))
    .sort((a, b) => Number(a.split('_').pop()) - Number(b.split('_').pop()));
  for (const envName of numbered) {
    pushKey(process.env[envName]);
  }

  // Single primary GROQ_API_KEY
  pushKey(process.env.GROQ_API_KEY);

  return ordered;
}

function getProviderChain(): LlmProviderConfig[] {
  const providers: LlmProviderConfig[] = [];
  const preferredProvider = (process.env.LLM_PROVIDER || '').trim().toLowerCase();
  const globalModel = process.env.LLM_MODEL?.trim();

  const addGroqProviders = () => {
    const keys = collectGroqKeys();
    if (keys.length === 0) return;
    const start = groqRotationIndex % keys.length;
    groqRotationIndex = (groqRotationIndex + 1) % keys.length;
    const model =
      (preferredProvider === 'groq' && globalModel) ||
      process.env.GROQ_MODEL?.trim() ||
      globalModel ||
      'llama-3.3-70b-versatile';
    const baseUrl =
      (preferredProvider === 'groq' && process.env.LLM_BASE_URL?.trim()) ||
      'https://api.groq.com/openai/v1';

    // Cap per-request fallback attempts to 6 rotated keys so one failing model doesn't loop 25 times
    const maxAttempts = Math.min(keys.length, 6);
    for (let i = 0; i < maxAttempts; i += 1) {
      const idx = (start + i) % keys.length;
      providers.push({
        kind: 'openai-compatible',
        name: `groq#${idx + 1}`,
        apiKey: keys[idx],
        baseUrl: baseUrl.replace(/\/$/, ''),
        model,
      });
    }
  };

  const addCustomOpenAiProvider = () => {
    const llmKey = process.env.LLM_API_KEY?.trim();
    if (!llmKey) return;
    providers.push({
      kind: 'openai-compatible',
      name: 'llm',
      apiKey: llmKey,
      baseUrl: (process.env.LLM_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, ''),
      model: globalModel || 'gpt-4o-mini',
    });
  };

  const addGeminiProvider = () => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) return;
    providers.push({
      kind: 'gemini',
      name: 'gemini',
      apiKey: geminiKey,
      model:
        (preferredProvider === 'gemini' && globalModel) ||
        process.env.GEMINI_MODEL?.trim() ||
        'gemini-2.0-flash',
    });
  };

  if (preferredProvider === 'gemini') {
    addGeminiProvider();
    addGroqProviders();
    addCustomOpenAiProvider();
  } else if (preferredProvider === 'openai') {
    addCustomOpenAiProvider();
    addGroqProviders();
    addGeminiProvider();
  } else {
    addGroqProviders();
    addCustomOpenAiProvider();
    addGeminiProvider();
  }

  return providers;
}

export function getAiProviderSummary(): {
  configured: boolean;
  groqKeyCount: number;
  providers: string[];
} {
  const chain = getProviderChain();
  return {
    configured: chain.length > 0,
    groqKeyCount: collectGroqKeys().length,
    providers: chain.slice(0, 3).map((p) => `${p.name} (${p.model})`),
  };
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callOpenAiCompatible(
  provider: LlmProviderConfig,
  messages: ChatMessage[],
  jsonMode = false
): Promise<string> {
  const doRequest = (useJsonFormat: boolean) =>
    fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        messages,
        temperature: 0.3,
        ...(useJsonFormat ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(35_000),
    });

  let res = await doRequest(jsonMode);
  if (!res.ok && jsonMode && res.status === 400) {
    res = await doRequest(false);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`${provider.name} HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error(`${provider.name} returned empty content`);
  return content;
}

async function callGemini(
  provider: LlmProviderConfig,
  messages: ChatMessage[],
  jsonMode = false
): Promise<string> {
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n');
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
      contents,
      generationConfig: {
        temperature: 0.3,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    }),
    signal: AbortSignal.timeout(35_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`gemini HTTP ${res.status}: ${errText.slice(0, 160)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  if (!text) throw new Error('Gemini returned empty response');
  return text;
}

async function generateWithFallback(
  messages: ChatMessage[],
  jsonMode = false
): Promise<{ text: string; provider: string } | null> {
  const chain = getProviderChain();
  if (chain.length === 0) return null;

  let lastError: unknown = null;
  for (const provider of chain) {
    try {
      const text =
        provider.kind === 'gemini'
          ? await callGemini(provider, messages, jsonMode)
          : await callOpenAiCompatible(provider, messages, jsonMode);
      return { text, provider: `${provider.name} (${provider.model})` };
    } catch (err) {
      lastError = err;
    }
  }
  console.error('All LLM providers failed:', lastError);
  return null;
}

export async function generateTextWithFallback(
  messages: ChatMessage[],
  jsonMode = false
): Promise<{ text: string; provider: string } | null> {
  return generateWithFallback(messages, jsonMode);
}

export async function streamChatWithFallback(
  messages: ChatMessage[],
  callbacks: {
    onMeta: (meta: { configured: boolean; provider: string }) => void;
    onDelta: (text: string) => void;
  }
): Promise<boolean> {
  const chain = getProviderChain();
  if (chain.length === 0) return false;

  for (const provider of chain) {
    try {
      if (provider.kind === 'openai-compatible') {
        const upstream = await fetch(`${provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${provider.apiKey}`,
          },
          body: JSON.stringify({
            model: provider.model,
            messages,
            temperature: 0.3,
            stream: true,
          }),
          signal: AbortSignal.timeout(45_000),
        });

        if (!upstream.ok || !upstream.body) {
          throw new Error(`${provider.name} stream failed: HTTP ${upstream.status}`);
        }

        callbacks.onMeta({ configured: true, provider: `${provider.name} (${provider.model})` });

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                callbacks.onDelta(delta);
              }
            } catch {
              // ignore malformed chunk
            }
          }
        }
        return true;
      }

      const text = await callGemini(provider, messages, false);
      callbacks.onMeta({ configured: true, provider: `${provider.name} (${provider.model})` });
      const parts = text.match(/.{1,60}(\s|$)/g) ?? [text];
      for (const chunk of parts) {
        callbacks.onDelta(chunk);
      }
      return true;
    } catch {
      // try next provider
    }
  }

  return false;
}

export function buildDatasetContextBlock(
  dataset: Dataset,
  preview?: DatasetPreview | null
): string {
  const parts: string[] = [
    `Title: ${dataset.title}`,
    `Source: ${dataset.source} (${dataset.sourceId})`,
    `URL: ${dataset.url}`,
    `Authors: ${dataset.authors.join(', ')}`,
    `Publisher: ${dataset.publisher}`,
    `Published/Updated: ${dataset.year ?? 'Unknown'} (updated ${dataset.updatedAt})`,
    `License: ${dataset.license} (Commercial-friendly: ${dataset.commercialFriendly ? 'Yes' : 'No / Verify terms'})`,
    `Modality: ${dataset.modalities.join(', ')} | Domain: ${dataset.domains.join(', ')}`,
    `Tasks: ${dataset.tasks.join(', ')}`,
    `Formats: ${dataset.formats.join(', ')} | Size: ${dataset.sizeLabel ?? 'Unknown'} | Rows: ${dataset.numRows ?? 'Unknown'}`,
    `Stats: ${dataset.downloads} downloads, ${dataset.likes} likes, ${dataset.citations} citations`,
    `Description: ${dataset.description}`,
  ];

  const splits = preview?.splits?.length ? preview.splits : dataset.splits;
  if (splits && splits.length > 0) {
    parts.push(
      `Splits: ${splits.map((s) => `${s.config ? `${s.config}/` : ''}${s.name} (${s.numRows ?? '?'} rows)`).join('; ')}`
    );
  }

  const columns = preview?.columns?.length ? preview.columns : dataset.columns;
  if (columns && columns.length > 0) {
    parts.push(
      `Columns (${columns.length}): ${columns
        .slice(0, 30)
        .map((c) => `${c.name}: ${c.type}${c.isTarget ? ' [target]' : ''}`)
        .join(', ')}`
    );
  }

  const files = preview?.files?.length ? preview.files : dataset.files;
  if (files && files.length > 0) {
    parts.push(
      `Files (${files.length}): ${files
        .slice(0, 12)
        .map((f) => `${f.name}${f.sizeBytes ? ` (${Math.round(f.sizeBytes / 1024)} KB)` : ''}`)
        .join(', ')}`
    );
  }

  if (preview?.rows && preview.rows.length > 0) {
    parts.push(`Sample Rows (first 3): ${JSON.stringify(preview.rows.slice(0, 3)).slice(0, 2600)}`);
  }

  if (dataset.readme) {
    parts.push(`Dataset README / Documentation:\n${dataset.readme.slice(0, 8000)}`);
  }

  return parts.join('\n');
}

function buildFallbackSimplify(
  dataset: Dataset,
  preview: DatasetPreview | null,
  level: 'eli5' | 'practitioner' | 'researcher'
): SimplifyResponse {
  const splits = preview?.splits?.length ? preview.splits : (dataset.splits ?? []);
  const columns = preview?.columns?.length ? preview.columns : (dataset.columns ?? []);
  const files = preview?.files?.length ? preview.files : (dataset.files ?? []);

  const schemaBits: string[] = [];
  if (splits.length > 0) {
    schemaBits.push(
      `${splits.length} split(s): ${splits.map((s) => `${s.name}${s.numRows ? ` (${s.numRows.toLocaleString('en-US')} rows)` : ''}`).join(', ')}`
    );
  }
  if (columns.length > 0) {
    schemaBits.push(
      `${columns.length} columns including ${columns
        .slice(0, 6)
        .map((c) => `${c.name} (${c.type})`)
        .join(', ')}`
    );
  }
  if (files.length > 0) {
    schemaBits.push(`${files.length} downloadable file(s) in ${dataset.formats.join(', ')} format`);
  }

  const toneLead =
    level === 'eli5'
      ? `In plain terms, "${dataset.title}" is a public ${dataset.modality} dataset from ${dataset.publisher} covering ${dataset.tasks.join(', ').toLowerCase()}.`
      : level === 'researcher'
        ? `"${dataset.title}" (${dataset.sourceId}) is a ${dataset.modality} corpus indexed from ${dataset.publisher} (${dataset.year ?? 'n.d.'}) supporting ${dataset.tasks.join(', ')} evaluation and empirical modeling.`
        : `"${dataset.title}" is a ${dataset.modality} dataset hosted on ${dataset.publisher} in ${dataset.formats.join('/')} format for ${dataset.tasks.join(', ')}.`;

  return {
    configured: false,
    level,
    summary: `${toneLead} ${dataset.description} Configure LLM_API_KEY, GROQ_API_KEYS, or GEMINI_API_KEY on the server to unlock deep LLM synthesis of the full README and sample rows.`,
    schemaAndSplits:
      schemaBits.length > 0
        ? schemaBits.join('. ') + '.'
        : `Distributed via ${dataset.publisher} in ${dataset.formats.join(', ')} format${dataset.sizeLabel ? ` (${dataset.sizeLabel})` : ''}.`,
    bestUseCases: [
      `${dataset.tasks[0] ?? 'Model development'} in the ${dataset.domain} domain`,
      `Benchmarking ${dataset.modality} pipelines using ${dataset.formats[0] ?? 'standard'} loaders`,
      `Reproducible analysis backed by ${dataset.doi ? `DOI ${dataset.doi}` : dataset.publisher}`,
    ],
    licenseAndCommercialSafety: dataset.commercialFriendly
      ? `Licensed under ${dataset.license}, which is generally permissive for commercial and research use. Always verify upstream attribution and sub-asset terms before production training.`
      : `Listed license is "${dataset.license}". Commercial safety is not confirmed — inspect the upstream license and data card before commercial training or redistribution.`,
    biasesAndLimitations: [
      'Check class balance, missing values, and collection date drift before deploying models trained on this dataset.',
      'Automated metadata fallback active: configure an LLM provider key for README-level bias and provenance analysis.',
    ],
    quickStats:
      [
        dataset.sizeLabel,
        dataset.numRows ? `${dataset.numRows.toLocaleString('en-US')} rows` : null,
        dataset.downloads > 0 ? `${dataset.downloads.toLocaleString('en-US')} downloads` : null,
        dataset.citations > 0 ? `${dataset.citations.toLocaleString('en-US')} citations` : null,
      ]
        .filter(Boolean)
        .join(' · ') || `${dataset.source} · ${dataset.modality}`,
  };
}

export async function generateDatasetBreakdown(
  dataset: Dataset,
  preview: DatasetPreview | null,
  level: 'eli5' | 'practitioner' | 'researcher'
): Promise<SimplifyResponse> {
  const context = buildDatasetContextBlock(dataset, preview);
  const audienceGuide =
    level === 'eli5'
      ? 'Explain simply for a newcomer with concrete examples and minimal jargon.'
      : level === 'researcher'
        ? 'Write at a peer-reviewed ML/data-science researcher level with attention to provenance, schema, splits, leakage, and evaluation rigor.'
        : 'Write for a practical ML engineer deciding whether to load, preprocess, and train on this dataset today.';

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `You are an expert dataset analyst for Datagram. Respond ONLY with valid JSON matching this schema:
{
  "summary": "string (3-4 sentences grounded strictly in the provided metadata/README)",
  "schemaAndSplits": "string (concise overview of splits, columns, formats, and scale)",
  "bestUseCases": ["string", "string", "string"],
  "licenseAndCommercialSafety": "string (accurate assessment of license & commercial training safety)",
  "biasesAndLimitations": ["string", "string", "string"],
  "quickStats": "string (one crisp summary line of key metrics)"
}
Never fabricate numbers or columns not present in the context.`,
    },
    {
      role: 'user',
      content: `Audience: ${audienceGuide}\n\nDataset Context:\n${context}`,
    },
  ];

  const result = await generateWithFallback(messages, true);
  if (!result) {
    return buildFallbackSimplify(dataset, preview, level);
  }

  try {
    const cleaned = result.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<SimplifyResponse>;
    return {
      configured: true,
      provider: result.provider,
      level,
      summary: parsed.summary || dataset.description,
      schemaAndSplits: parsed.schemaAndSplits || 'See Preview tab for split and schema details.',
      bestUseCases:
        Array.isArray(parsed.bestUseCases) && parsed.bestUseCases.length > 0
          ? parsed.bestUseCases.map(String)
          : [`${dataset.tasks[0] ?? 'Modeling'} on ${dataset.modality} data`],
      licenseAndCommercialSafety:
        parsed.licenseAndCommercialSafety || `License: ${dataset.license}`,
      biasesAndLimitations:
        Array.isArray(parsed.biasesAndLimitations) && parsed.biasesAndLimitations.length > 0
          ? parsed.biasesAndLimitations.map(String)
          : ['Review upstream dataset card for collection bias and filtering notes.'],
      quickStats: parsed.quickStats || `${dataset.source} · ${dataset.modality}`,
    };
  } catch {
    return {
      ...buildFallbackSimplify(dataset, preview, level),
      configured: true,
      provider: result.provider,
      summary: result.text.slice(0, 1200),
    };
  }
}

export async function streamDatasetChat(params: {
  res: Response;
  dataset: Dataset;
  preview: DatasetPreview | null;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  question: string;
}): Promise<void> {
  const { res, dataset, preview, history, question } = params;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const chain = getProviderChain();
  const context = buildDatasetContextBlock(dataset, preview);

  if (chain.length === 0) {
    const fallbackReply = [
      `**AI Chat Fallback (No LLM API Key Configured)**`,
      '',
      `I can still answer from the live metadata fetched for **${dataset.title}** (\`${dataset.sourceId}\`):`,
      `- **License & Commercial Status:** ${dataset.license} (${dataset.commercialFriendly ? 'Permissive / commercial-friendly — verify upstream terms' : 'Non-commercial or unverified — review license before commercial use'}).`,
      `- **Modality & Format:** ${dataset.modalities.join(', ')} (${dataset.formats.join(', ')})${dataset.sizeLabel ? ` · ${dataset.sizeLabel}` : ''}.`,
      preview?.columns?.length
        ? `- **Detected Columns (${preview.columns.length}):** ${preview.columns
            .slice(0, 8)
            .map((c) => `\`${c.name}\` (${c.type})`)
            .join(', ')}.`
        : `- **Source Link:** ${dataset.url}`,
      '',
      `To enable full multi-turn AI streaming chat grounded in the README and sample rows, set \`LLM_API_KEY\`, \`GROQ_API_KEYS\`, or \`GEMINI_API_KEY\` in your server environment.`,
    ].join('\n');

    sendEvent('meta', { configured: false, provider: 'metadata-fallback' });
    const chunks = fallbackReply.match(/.{1,48}(\s|$)/g) ?? [fallbackReply];
    for (const chunk of chunks) {
      sendEvent('delta', { text: chunk });
    }
    sendEvent('done', { ok: true });
    res.end();
    return;
  }

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `You are Datagram's AI Dataset Assistant. Answer questions specifically about the dataset below using ONLY facts grounded in its README, schema, split stats, license, and sample rows. When writing code (PyTorch, Pandas, Polars, Hugging Face datasets, DuckDB), use the dataset's exact ID, columns, and format. Be concise, accurate, and clear.\n\nDATASET CONTEXT:\n${context}`,
    },
    ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: question },
  ];

  // Try OpenAI-compatible streaming first
  for (const provider of chain) {
    try {
      if (provider.kind === 'openai-compatible') {
        const upstream = await fetch(`${provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${provider.apiKey}`,
          },
          body: JSON.stringify({
            model: provider.model,
            messages,
            temperature: 0.3,
            stream: true,
          }),
          signal: AbortSignal.timeout(45_000),
        });

        if (!upstream.ok || !upstream.body) {
          throw new Error(`${provider.name} stream failed: HTTP ${upstream.status}`);
        }

        sendEvent('meta', { configured: true, provider: `${provider.name} (${provider.model})` });

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                sendEvent('delta', { text: delta });
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }

        sendEvent('done', { ok: true });
        res.end();
        return;
      }

      // Gemini non-streaming fallback streamed cleanly to client
      const text = await callGemini(provider, messages, false);
      sendEvent('meta', { configured: true, provider: `${provider.name} (${provider.model})` });
      const parts = text.match(/.{1,60}(\s|$)/g) ?? [text];
      for (const chunk of parts) {
        sendEvent('delta', { text: chunk });
      }
      sendEvent('done', { ok: true });
      res.end();
      return;
    } catch {
      // Try next provider in chain
    }
  }

  sendEvent('error', {
    message: 'All configured AI providers failed to respond. Check API keys or quota.',
  });
  sendEvent('done', { ok: false });
  res.end();
}

export async function generateDatasetComparison(
  datasets: Dataset[],
  focusPrompt?: string
): Promise<CompareResponse> {
  const deterministicMatrix: CompareRow[] = datasets.map((d) => {
    const sizeHasRows = Boolean(d.sizeLabel && /\brows\b/i.test(d.sizeLabel));
    const colCount = d.columns?.length || d.numFeatures || null;
    return {
      datasetId: d.id,
      title: d.title,
      source: d.publisher,
      modalityAndTask: `${d.modalities.join(', ')} · ${d.tasks.slice(0, 3).join(', ')}`,
      sizeAndSplits:
        [
          d.sizeLabel,
          !sizeHasRows && d.numRows ? `${d.numRows.toLocaleString('en-US')} rows` : null,
          d.splits?.length ? `${d.splits.length} splits` : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'See source repository',
      schemaFormat:
        [d.formats.join(', ').toUpperCase(), colCount ? `${colCount} columns` : null]
          .filter(Boolean)
          .join(' · ') || 'Standard archive',
      license: `${d.license}${d.commercialFriendly ? ' (Commercial OK)' : ' (Verify terms)'}`,
      strengthsAndLimitations: d.commercialFriendly
        ? `Permissive license (${d.license}); ${d.hasLivePreview ? 'live preview supported' : 'direct repository download'}. Verify split contamination and domain fit.`
        : `Hosted on ${d.publisher} (${d.year ?? 'n.d.'}); review ${d.license} restrictions before commercial deployment.`,
    };
  });

  const summaryContext = datasets
    .map(
      (d, idx) =>
        `[${idx + 1}] id=${d.id} | title=${d.title} | source=${d.source} | modality=${d.modalities.join(',')} | tasks=${d.tasks.join(',')} | size=${d.sizeLabel ?? 'unknown'} | rows=${d.numRows ?? 'unknown'} | formats=${d.formats.join(',')} | license=${d.license} (commercial=${d.commercialFriendly}) | downloads=${d.downloads} | citations=${d.citations} | desc=${d.description.slice(0, 300)}`
    )
    .join('\n');

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `You are Datagram's Benchmark & Dataset Comparison Architect. Compare the given datasets accurately and return ONLY valid JSON:
{
  "matrix": [
    {
      "datasetId": "exact id",
      "title": "dataset title",
      "source": "repository name",
      "modalityAndTask": "concise modality + tasks",
      "sizeAndSplits": "size, rows, splits",
      "schemaFormat": "formats, columns, schema notes",
      "license": "license + commercial safety",
      "strengthsAndLimitations": "2 concise trade-offs tailored to the focus prompt"
    }
  ],
  "recommendationSummary": "3-5 sentence concrete recommendation referencing exact dataset titles",
  "gapsAndConsiderations": ["gap 1", "gap 2", "gap 3"]
}`,
    },
    {
      role: 'user',
      content: `Use-case focus: ${focusPrompt?.trim() || 'General ML benchmarking, licensing safety, and ease of ingestion'}\n\nDatasets (${datasets.length}):\n${summaryContext}`,
    },
  ];

  const result = await generateWithFallback(messages, true);
  if (!result) {
    const commercialCount = datasets.filter((d) => d.commercialFriendly).length;
    const previewCount = datasets.filter((d) => d.hasLivePreview).length;
    const topByPop = [...datasets].sort((a, b) => b.popularityScore - a.popularityScore)[0];
    return {
      configured: false,
      focusPrompt,
      matrix: deterministicMatrix,
      recommendationSummary: `Compared ${datasets.length} live datasets across ${new Set(datasets.map((d) => d.source)).size} repositories${focusPrompt ? ` for "${focusPrompt}"` : ''}. ${commercialCount} of ${datasets.length} have confirmed commercial-friendly licenses and ${previewCount} support instant schema/file preview. "${topByPop?.title}" currently leads on combined community adoption and discoverability. Configure LLM_API_KEY, GROQ_API_KEYS, or GEMINI_API_KEY to generate deep AI trade-off analysis.`,
      gapsAndConsiderations: [
        commercialCount < datasets.length
          ? `${datasets.length - commercialCount} selected dataset(s) have restrictive or unverified licenses — audit before commercial model training.`
          : 'All selected datasets carry permissive licenses; verify attribution requirements for each upstream source.',
        'Cross-check column schemas, train/test split boundaries, and temporal overlap before merging multiple sources into one benchmark.',
        'Inspect live sample rows or file manifests before downloading multi-gigabyte archives.',
      ],
      generatedAt: new Date().toISOString(),
    };
  }

  try {
    const cleaned = result.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<CompareResponse>;
    return {
      configured: true,
      provider: result.provider,
      focusPrompt,
      matrix:
        Array.isArray(parsed.matrix) && parsed.matrix.length > 0
          ? parsed.matrix
          : deterministicMatrix,
      recommendationSummary: parsed.recommendationSummary || 'Comparison complete.',
      gapsAndConsiderations:
        Array.isArray(parsed.gapsAndConsiderations) && parsed.gapsAndConsiderations.length > 0
          ? parsed.gapsAndConsiderations.map(String)
          : ['Verify split overlap and licensing before combining datasets.'],
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return {
      configured: true,
      provider: result.provider,
      focusPrompt,
      matrix: deterministicMatrix,
      recommendationSummary: result.text.slice(0, 1200),
      gapsAndConsiderations: ['Verify licensing and column alignment across selected datasets.'],
      generatedAt: new Date().toISOString(),
    };
  }
}
