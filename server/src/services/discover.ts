import type { Response } from 'express';
import type { Dataset, DatasetModality, DatasetSource } from '../types.js';
import { dedupeDatasets } from '../utils/normalize.js';
import { parseSearchQuery, scoreDatasetRelevance } from '../utils/searchRelevance.js';
import { getUnifiedFeed } from './aggregator.js';
import { type ChatMessage, generateTextWithFallback, streamChatWithFallback } from './llm.js';

export interface DiscoveryPlan {
  queries: string[];
  modality?: DatasetModality;
  source?: DatasetSource;
  commercialOnly?: boolean;
  language?: string;
}

const VALID_MODALITIES = new Set<string>([
  'text',
  'image',
  'video',
  'audio',
  'tabular',
  'multimodal',
  'graph',
]);

const VALID_SOURCES = new Set<string>([
  'huggingface',
  'kaggle',
  'openml',
  'uci',
  'zenodo',
  'dataverse',
  'figshare',
  'dryad',
  'datacite',
  'openalex',
  'osf',
  'openneuro',
  'nasa',
  'datagov',
  'eudata',
  'hdx',
  'opencanada',
]);

export function buildFallbackDiscoveryPlan(question: string): DiscoveryPlan {
  const parsed = parseSearchQuery(question);
  const lower = question.toLowerCase();

  const queries: string[] = [];
  if (parsed.anchorQuery && parsed.anchorQuery.length >= 2) {
    queries.push(parsed.anchorQuery);
  }
  if (parsed.normalized && !queries.includes(parsed.normalized) && parsed.allTokens.length <= 5) {
    queries.push(parsed.normalized);
  }
  if (parsed.anchorTokens.length >= 2) {
    const pair = parsed.anchorTokens.slice(0, 2).join(' ');
    if (!queries.includes(pair)) queries.push(pair);
  }
  if (queries.length === 0) {
    queries.push(question.trim().slice(0, 80));
  }

  let modality: DatasetModality | undefined;
  if (/\b(image|vision|photo|ocr|detection|segmentation|satellite)\b/i.test(lower)) {
    modality = 'image';
  } else if (/\b(audio|speech|asr|voice|music|sound)\b/i.test(lower)) {
    modality = 'audio';
  } else if (/\b(video|3d|point cloud|lidar|robotics)\b/i.test(lower)) {
    modality = 'video';
  } else if (/\b(tabular|csv|spreadsheet|regression|structured)\b/i.test(lower)) {
    modality = 'tabular';
  } else if (/\b(multimodal|vision-language|vqa|image-text)\b/i.test(lower)) {
    modality = 'multimodal';
  } else if (/\b(graph|knowledge graph|network|gnn)\b/i.test(lower)) {
    modality = 'graph';
  }

  let source: DatasetSource | undefined;
  if (/\bhugging\s*face\b/i.test(lower)) source = 'huggingface';
  else if (/\bkaggle\b/i.test(lower)) source = 'kaggle';
  else if (/\bopenml\b/i.test(lower)) source = 'openml';
  else if (/\buci\b/i.test(lower)) source = 'uci';
  else if (/\bzenodo\b/i.test(lower)) source = 'zenodo';
  else if (/\bdataverse\b/i.test(lower)) source = 'dataverse';
  else if (/\bfigshare\b/i.test(lower)) source = 'figshare';
  else if (/\bdryad\b/i.test(lower)) source = 'dryad';
  else if (/\bdatacite\b/i.test(lower)) source = 'datacite';
  else if (/\bopenalex\b/i.test(lower)) source = 'openalex';
  else if (/\bosf\b/i.test(lower)) source = 'osf';
  else if (/\bopenneuro\b/i.test(lower)) source = 'openneuro';
  else if (/\bnasa\b/i.test(lower)) source = 'nasa';
  else if (/\bdata\.gov\b/i.test(lower)) source = 'datagov';
  else if (/\beu\s*data|data\.europa\b/i.test(lower)) source = 'eudata';
  else if (/\bhdx|humanitarian\b/i.test(lower)) source = 'hdx';
  else if (/\bopen\s*canada\b/i.test(lower)) source = 'opencanada';

  const commercialOnly = /\b(commercial|mit|apache|cc0|permissive|production)\b/i.test(lower);

  return {
    queries: queries.slice(0, 3),
    modality,
    source,
    commercialOnly: commercialOnly || undefined,
  };
}

export async function planDiscoveryQueries(
  question: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<DiscoveryPlan> {
  const fallback = buildFallbackDiscoveryPlan(question);

  const recentContext = history
    .slice(-4)
    .map((m) => `${m.role}: ${m.content.slice(0, 350)}`)
    .join('\n');

  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `You are Datagram's Search Query Planner. Convert the user's natural-language dataset request into 2 to 3 crisp, high-recall keyword queries that work well across 17 live public repositories: Hugging Face, Kaggle, OpenML, UCI ML Repository, Zenodo, Harvard Dataverse, Figshare, Dryad, DataCite, OpenAlex, OSF, OpenNeuro, NASA Earthdata, Data.gov, European Data Portal, UN HDX, and Open Canada.
Return ONLY valid JSON:
{
  "queries": ["short focused query 1", "synonym or acronym query 2"],
  "modality": "text" | "image" | "video" | "audio" | "tabular" | "multimodal" | "graph" | null,
  "source": "huggingface" | "kaggle" | "openml" | "uci" | "zenodo" | "dataverse" | "figshare" | "dryad" | "datacite" | "openalex" | "osf" | "openneuro" | "nasa" | "datagov" | "eudata" | "hdx" | "opencanada" | null,
  "commercialOnly": true | false,
  "language": "en" | "bn" | ... | null
}
Rules:
- Keep each query 1 to 4 words (e.g. "NCTB", "Bangladesh textbook", "clinical QA", "medical question answering").
- Always include any exact acronym, proper noun, or dataset family name as a standalone query.
- Set modality/source/commercialOnly/language ONLY when the user clearly requested them.`,
    },
    {
      role: 'user',
      content: recentContext
        ? `Conversation so far:\n${recentContext}\n\nLatest user request:\n${question}`
        : question,
    },
  ];

  const llmRes = await generateTextWithFallback(messages, true);
  if (!llmRes) return fallback;

  try {
    const cleaned = llmRes.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<{
      queries: unknown;
      modality: unknown;
      source: unknown;
      commercialOnly: unknown;
      language: unknown;
    }>;

    const rawQueries = Array.isArray(parsed.queries)
      ? parsed.queries
          .map((q) => (typeof q === 'string' ? q.trim() : ''))
          .filter((q) => q.length >= 2 && q.length <= 70)
      : [];

    const queries = Array.from(new Set(rawQueries)).slice(0, 3);
    if (queries.length === 0) return fallback;

    const modality =
      typeof parsed.modality === 'string' && VALID_MODALITIES.has(parsed.modality)
        ? (parsed.modality as DatasetModality)
        : undefined;
    const source =
      typeof parsed.source === 'string' && VALID_SOURCES.has(parsed.source)
        ? (parsed.source as DatasetSource)
        : undefined;
    const language =
      typeof parsed.language === 'string' && parsed.language.trim().length === 2
        ? parsed.language.trim().toLowerCase()
        : undefined;

    return {
      queries,
      modality,
      source,
      commercialOnly: parsed.commercialOnly === true ? true : undefined,
      language,
    };
  } catch {
    return fallback;
  }
}

export function rankDiscoveryCandidates(
  candidates: Dataset[],
  queries: string[],
  question: string,
  commercialOnly?: boolean
): Dataset[] {
  if (candidates.length <= 1) return candidates;
  const parsedQueries = Array.from(new Set([...queries, question]))
    .map((q) => parseSearchQuery(q))
    .filter((p) => p.allTokens.length > 0);

  if (parsedQueries.length === 0) return candidates;

  const scored = candidates.map((ds) => {
    let bestScore = 0;
    let queriesMatched = 0;
    for (const pq of parsedQueries) {
      const rel = scoreDatasetRelevance(ds, pq);
      if (rel.anchorHits > 0) queriesMatched += 1;
      if (rel.score > bestScore) bestScore = rel.score;
    }
    const multiQueryBonus = Math.min(25, Math.max(0, queriesMatched - 1) * 12);
    const commercialBonus = commercialOnly && ds.commercialFriendly ? 18 : 0;
    const popTie = Math.min(20, ds.popularityScore * 0.16);
    return {
      ds,
      total: bestScore + multiQueryBonus + commercialBonus + popTie,
    };
  });

  scored.sort((a, b) => b.total - a.total);
  return scored.map((s) => s.ds);
}

export async function streamDatasetDiscovery(params: {
  res: Response;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<void> {
  const { res, question, history } = params;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Step 1: Plan smart queries
  sendEvent('status', {
    step: 'planning',
    message: 'Understanding your dataset requirements...',
  });

  const plan = await planDiscoveryQueries(question, history);

  sendEvent('status', {
    step: 'searching',
    queries: plan.queries,
    filters: {
      modality: plan.modality,
      source: plan.source,
      commercialOnly: plan.commercialOnly,
      language: plan.language,
    },
    message: `Searching live repositories for ${plan.queries.map((q) => `"${q}"`).join(', ')}...`,
  });

  // Step 2: Live multi-query fan-out across repositories
  const settled = await Promise.allSettled(
    plan.queries.map((q) =>
      getUnifiedFeed({
        q,
        source: plan.source ?? 'all',
        modality: plan.modality ?? 'all',
        license: plan.commercialOnly ? 'commercial' : 'all',
        language: plan.language,
        sort: 'top',
        limit: 12,
      })
    )
  );

  let combined = dedupeDatasets(
    settled
      .filter(
        (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof getUnifiedFeed>>> =>
          r.status === 'fulfilled'
      )
      .flatMap((r) => r.value.items)
  );

  // Relax modality/language filter if overly strict combination yielded < 3 results
  if (combined.length < 3 && (plan.modality || plan.language || plan.commercialOnly)) {
    const relaxed = await Promise.allSettled(
      plan.queries.slice(0, 2).map((q) =>
        getUnifiedFeed({
          q,
          source: plan.source ?? 'all',
          sort: 'top',
          limit: 12,
        })
      )
    );
    combined = dedupeDatasets([
      ...combined,
      ...relaxed
        .filter(
          (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof getUnifiedFeed>>> =>
            r.status === 'fulfilled'
        )
        .flatMap((r) => r.value.items),
    ]);
  }

  // Re-rank union of per-query results by best match across planned synonym queries
  const ranked = rankDiscoveryCandidates(combined, plan.queries, question, plan.commercialOnly);
  const topDatasets: Dataset[] = ranked.slice(0, 10);

  sendEvent('datasets', {
    datasets: topDatasets,
    queries: plan.queries,
    totalFound: combined.length,
  });

  sendEvent('status', {
    step: 'synthesizing',
    message: `Found ${topDatasets.length} live datasets — synthesizing recommendations...`,
  });

  // Step 3: Stream grounded AI recommendations
  const datasetCatalogBlock =
    topDatasets.length > 0
      ? topDatasets
          .map(
            (d, idx) =>
              `[${idx + 1}] Title: ${d.title} | DatagramPath: /dataset/${encodeURIComponent(d.id)} | SourceURL: ${d.url} | Source: ${d.publisher} (${d.source}) | ID: ${d.sourceId} | Modality: ${d.modalities.join(', ')} | Tasks: ${d.tasks.join(', ')} | Formats: ${d.formats.join(', ')} | Size: ${d.sizeLabel ?? 'unknown'} | Rows: ${d.numRows ?? 'unknown'} | License: ${d.license} (Commercial OK: ${d.commercialFriendly ? 'Yes' : 'No/Verify'}) | Live Preview: ${d.hasLivePreview ? 'Yes' : 'No'} | Downloads: ${d.downloads} | Citations: ${d.citations} | Description: ${d.description.slice(0, 260)}`
          )
          .join('\n')
      : 'No exact live matches returned for those queries.';

  const synthesisMessages: ChatMessage[] = [
    {
      role: 'system',
      content: `You are Datagram AI Dataset Finder, an expert ML data engineer helping researchers and developers find the best REAL public datasets.
Rules:
1. Recommend ONLY datasets from the LIVE SEARCH RESULTS provided below. NEVER invent, hallucinate, or cite datasets that are not in the list.
2. Start with a concise direct recommendation (2-3 sentences), followed by a compact Markdown comparison table of the top 3-6 picks (columns: Dataset | Source | Scale & Format | License | Best For).
3. Always format dataset titles as clickable Markdown links using their exact DatagramPath (e.g. [Dataset Title](/dataset/...)) so clicking opens the dataset in a new tab.
4. Highlight commercial safety, live preview availability, and any caveats (missing license, small scale, language mismatch).
5. If the user's request is broad or no exact match was found, explain what was found and suggest 2-3 concrete ways to refine the search.
6. Keep responses crisp, structured, and actionable — users also see clickable cards below your message to Preview, Load in Code, Cite, or Compare each dataset.`,
    },
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 3000) })),
    {
      role: 'user',
      content: `User request: ${question}\nPlanned queries used: ${plan.queries.join(', ')}\n\nLIVE SEARCH RESULTS (${topDatasets.length} datasets):\n${datasetCatalogBlock}`,
    },
  ];

  const streamed = await streamChatWithFallback(synthesisMessages, {
    onMeta: (meta) => sendEvent('meta', meta),
    onDelta: (text) => sendEvent('delta', { text }),
  });

  if (!streamed) {
    // Graceful deterministic fallback if LLM providers are unconfigured or unreachable
    sendEvent('meta', { configured: false, provider: 'live-search-fallback' });
    const fallbackLines =
      topDatasets.length > 0
        ? [
            `Found **${topDatasets.length} live public datasets** across open repositories for *${plan.queries.join(', ')}*:`,
            '',
            '| Dataset | Source | Modality & Format | License |',
            '| --- | --- | --- | --- |',
            ...topDatasets
              .slice(0, 6)
              .map(
                (d) =>
                  `| [**${d.title.replace(/\|/g, '/')}**](/dataset/${encodeURIComponent(d.id)}) | [${d.publisher}](${d.url}) | ${d.modality} (${d.formats.slice(0, 2).join(', ')}) | ${d.license}${d.commercialFriendly ? ' (Commercial OK)' : ''} |`
              ),
            '',
            'Use the clickable dataset cards below to **Preview rows**, **Load in Code**, **Cite**, or send the top picks straight to **Compare**.',
          ].join('\n')
        : `No live datasets matched **${plan.queries.join(', ')}** across the indexed repositories. Try broadening your query or removing strict license/modality filters.`;

    sendEvent('delta', { text: fallbackLines });
  }

  sendEvent('done', { ok: true });
  res.end();
}
