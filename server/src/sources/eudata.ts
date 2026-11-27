import type { Dataset, DatasetFile, DatasetPreview, SortOption } from '../types.js';
import { fetchJson } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  encodeDatasetId,
  extractYear,
  normalizeLicense,
  stripHtml,
  truncateText,
} from '../utils/normalize.js';

export interface EuDataRawResult {
  id: string;
  title?: Record<string, string>;
  description?: Record<string, string>;
  modified?: string;
  issued?: string;
  country?: { label?: string; id?: string };
  publisher?: { name?: string };
  keywords?: Array<{ label?: string }>;
  categories?: Array<{ title?: Record<string, string> }>;
  distributions?: Array<{
    title?: Record<string, string>;
    format?: { id?: string; label?: string };
    access_url?: string[];
    download_url?: string[];
    license?: { id?: string; label?: string; resource?: string };
  }>;
}

interface EuSearchResponse {
  result?: {
    results?: EuDataRawResult[];
  };
}

interface EuDetailResponse {
  result?: EuDataRawResult;
}

function pickLocalized(map?: Record<string, string>): string {
  if (!map || typeof map !== 'object') return '';
  return (
    map.en || map.EN || Object.values(map).find((v) => typeof v === 'string' && v.trim()) || ''
  );
}

export function normalizeEuDataset(raw: EuDataRawResult): Dataset {
  const title = stripHtml(pickLocalized(raw.title)) || raw.id;
  const desc = stripHtml(pickLocalized(raw.description));

  const files: DatasetFile[] = (raw.distributions ?? []).slice(0, 15).map((d, idx) => {
    const fmt = (d.format?.id || d.format?.label || '').toLowerCase() || undefined;
    const url = d.download_url?.[0] || d.access_url?.[0];
    return {
      name: pickLocalized(d.title) || `distribution-${idx + 1}${fmt ? `.${fmt}` : ''}`,
      format: fmt,
      downloadUrl: url,
    };
  });

  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const keywords = [
    ...(raw.keywords ?? []).map((k) => k.label ?? ''),
    ...(raw.categories ?? []).map((c) => pickLocalized(c.title)),
    ...(raw.country?.label ? [raw.country.label] : []),
  ].filter(Boolean);

  const firstLic = raw.distributions?.find((d) => d.license?.label || d.license?.id)?.license;
  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    firstLic?.label || firstLic?.id || 'CC-BY-4.0',
    firstLic?.resource
  );

  const classification = classifyDataset({
    title,
    description: desc,
    tags: [...keywords, 'europe', 'open-data'],
    formats,
    source: 'eudata',
  });

  const publishedAt = raw.issued ?? raw.modified ?? new Date().toISOString();
  const updatedAt = raw.modified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);
  const publisher = raw.publisher?.name || raw.country?.label || 'European Data Portal';

  return {
    id: encodeDatasetId('eudata', raw.id),
    source: 'eudata',
    sourceId: raw.id,
    title,
    description:
      truncateText(desc, 460) || `Official European open dataset published by ${publisher}.`,
    readme: desc || undefined,
    authors: [publisher],
    publisher: `EU Data · ${publisher}`,
    publishedAt,
    updatedAt,
    year,
    url: `https://data.europa.eu/data/datasets/${encodeURIComponent(raw.id)}`,
    downloadUrl: files[0]?.downloadUrl,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: ['en'],
    tags: Array.from(new Set(keywords)).slice(0, 10),
    formats: formats.length > 0 ? formats : ['csv'],
    sizeBytes: null,
    sizeLabel: files.length > 0 ? `${files.length} distributions` : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 180,
      likes: 0,
      citations: 0,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.length > 0 ? files : undefined,
  };
}

export async function fetchEuDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 35);
  const url = new URL('https://data.europa.eu/api/hub/search/search');
  url.searchParams.set('filter', 'dataset');
  url.searchParams.set('limit', String(limit));
  if (params.q && params.q.trim()) {
    url.searchParams.set('q', params.q.trim());
  }
  if (params.sort === 'latest') {
    url.searchParams.set('sort', 'modified+desc');
  }

  const resp = await fetchJson<EuSearchResponse>(url.toString(), { timeoutMs: 7500 });
  return (resp.result?.results ?? []).filter((r) => Boolean(r.id)).map(normalizeEuDataset);
}

export async function fetchEuDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<EuDetailResponse>(
    `https://data.europa.eu/api/hub/search/datasets/${encodeURIComponent(sourceId)}`,
    { timeoutMs: 7500 }
  );
  if (!resp.result?.id) throw new Error(`EU Data dataset not found: ${sourceId}`);
  return normalizeEuDataset(resp.result);
}

export async function fetchEuPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchEuDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'eudata',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: null,
    totalRows: null,
    note: 'Live European Data Portal distributions with direct CSV, JSON, and API access links.',
  };
}
