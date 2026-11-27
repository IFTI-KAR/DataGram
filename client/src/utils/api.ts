import type {
  CompareResponse,
  Dataset,
  DatasetModality,
  DatasetPreview,
  DatasetSource,
  DomainSlug,
  FeedResponse,
  FeedTab,
  SimplifyResponse,
  SizeBracket,
  SortOption,
} from '../types/dataset';

export interface FeedParams {
  tab?: FeedTab;
  q?: string;
  source?: DatasetSource | 'all';
  domain?: DomainSlug | 'all';
  domains?: DomainSlug[];
  modality?: DatasetModality | 'all';
  task?: string;
  license?: 'commercial' | 'mit' | 'apache' | 'cc-by' | 'cc0' | 'all';
  sizeBracket?: SizeBracket | 'all';
  minRows?: number;
  maxRows?: number;
  language?: string;
  hasLivePreview?: boolean;
  yearFrom?: number;
  yearTo?: number;
  sort?: SortOption;
  cursor?: string;
  limit?: number;
}

export async function fetchFeed(params: FeedParams): Promise<FeedResponse> {
  const qs = new URLSearchParams();
  if (params.tab) qs.set('tab', params.tab);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.source && params.source !== 'all') qs.set('source', params.source);
  if (params.domain && params.domain !== 'all') qs.set('domain', params.domain);
  if (params.domains && params.domains.length > 0) qs.set('domains', params.domains.join(','));
  if (params.modality && params.modality !== 'all') qs.set('modality', params.modality);
  if (params.task && params.task !== 'all') qs.set('task', params.task);
  if (params.license && params.license !== 'all') qs.set('license', params.license);
  if (params.sizeBracket && params.sizeBracket !== 'all') qs.set('sizeBracket', params.sizeBracket);
  if (params.minRows != null) qs.set('minRows', String(params.minRows));
  if (params.maxRows != null) qs.set('maxRows', String(params.maxRows));
  if (params.language && params.language !== 'all') qs.set('language', params.language);
  if (params.hasLivePreview) qs.set('hasLivePreview', 'true');
  if (params.yearFrom != null) qs.set('yearFrom', String(params.yearFrom));
  if (params.yearTo != null) qs.set('yearTo', String(params.yearTo));
  if (params.sort) qs.set('sort', params.sort);
  if (params.cursor) qs.set('cursor', params.cursor);
  if (params.limit) qs.set('limit', String(params.limit));

  const res = await fetch(`/api/feed?${qs.toString()}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Feed request failed (${res.status})`);
  }
  return res.json();
}

export async function fetchTrending(): Promise<{ items: Dataset[]; generatedAt: string }> {
  const res = await fetch('/api/trending');
  if (!res.ok) throw new Error('Failed to load trending datasets');
  return res.json();
}

export async function fetchDatasetDetail(
  id: string
): Promise<{ dataset: Dataset; jsonLd: Record<string, unknown> }> {
  const res = await fetch(`/api/datasets/${encodeURIComponent(id)}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Dataset not found');
  }
  return res.json();
}

export async function fetchDatasetPreview(
  id: string,
  config?: string,
  split?: string
): Promise<DatasetPreview> {
  const qs = new URLSearchParams();
  if (config) qs.set('config', config);
  if (split) qs.set('split', split);
  const queryStr = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`/api/datasets/${encodeURIComponent(id)}/preview${queryStr}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Preview failed');
  }
  return res.json();
}

export async function fetchAiBreakdown(
  datasetId: string,
  level: 'eli5' | 'practitioner' | 'researcher'
): Promise<SimplifyResponse> {
  const res = await fetch('/api/simplify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ datasetId, level }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'AI breakdown failed');
  }
  return res.json();
}

export async function fetchComparison(
  datasetIds: string[],
  focusPrompt?: string
): Promise<CompareResponse> {
  const res = await fetch('/api/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ datasetIds, focusPrompt }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Comparison failed');
  }
  return res.json();
}

export async function streamDatasetChatRequest(params: {
  datasetId: string;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  onMeta?: (meta: { configured: boolean; provider: string }) => void;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      datasetId: params.datasetId,
      question: params.question,
      history: params.history,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Chat failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentEvent = 'message';
        continue;
      }
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
        continue;
      }
      if (line.startsWith('data:')) {
        const jsonStr = line.slice(5).trim();
        try {
          const payload = JSON.parse(jsonStr);
          if (currentEvent === 'meta' && params.onMeta) {
            params.onMeta(payload);
          } else if (currentEvent === 'delta' && typeof payload.text === 'string') {
            params.onDelta(payload.text);
          } else if (currentEvent === 'error' && typeof payload.message === 'string') {
            throw new Error(payload.message);
          }
        } catch (err) {
          if (currentEvent === 'error') throw err;
        }
      }
    }
  }
}

export async function streamDatasetDiscoveryRequest(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  onStatus?: (status: { step: string; message: string; queries?: string[] }) => void;
  onDatasets?: (payload: { datasets: Dataset[]; queries: string[]; totalFound: number }) => void;
  onMeta?: (meta: { configured: boolean; provider: string }) => void;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const res = await fetch('/api/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: params.question,
      history: params.history,
    }),
    signal: params.signal,
  });

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Discovery chat failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent = 'message';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentEvent = 'message';
        continue;
      }
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
        continue;
      }
      if (line.startsWith('data:')) {
        const jsonStr = line.slice(5).trim();
        try {
          const payload = JSON.parse(jsonStr);
          if (currentEvent === 'status' && params.onStatus) {
            params.onStatus(payload);
          } else if (currentEvent === 'datasets' && params.onDatasets) {
            params.onDatasets(payload);
          } else if (currentEvent === 'meta' && params.onMeta) {
            params.onMeta(payload);
          } else if (currentEvent === 'delta' && typeof payload.text === 'string') {
            params.onDelta(payload.text);
          } else if (currentEvent === 'error' && typeof payload.message === 'string') {
            throw new Error(payload.message);
          }
        } catch (err) {
          if (currentEvent === 'error') throw err;
        }
      }
    }
  }
}
