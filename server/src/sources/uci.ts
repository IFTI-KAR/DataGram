import type { Dataset, DatasetColumn, DatasetFile, DatasetPreview } from '../types.js';
import { cachedFetch } from '../utils/cache.js';
import { fetchJson } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  encodeDatasetId,
  extractYear,
  normalizeLicense,
  truncateText,
} from '../utils/normalize.js';
import { parseSearchQuery } from '../utils/searchRelevance.js';

interface UciListEntry {
  id: number;
  name: string;
}

export interface UciRawDetail {
  uci_id: number;
  name: string;
  repository_url?: string;
  data_url?: string | null;
  abstract?: string | null;
  area?: string | null;
  tasks?: string[];
  characteristics?: string[];
  num_instances?: number | null;
  num_features?: number | null;
  target_col?: string[] | null;
  year_of_dataset_creation?: number | null;
  last_updated?: string | null;
  dataset_doi?: string | null;
  creators?: string[];
  variables?: Array<{
    name: string;
    role?: string;
    type?: string;
    missing_values?: string;
  }>;
}

interface UciListResponse {
  data?: UciListEntry[];
}

interface UciDetailResponse {
  data?: UciRawDetail;
}

const FEATURED_UCI_IDS = [2, 53, 45, 186, 17, 19, 109, 350, 222, 144, 602, 850];

export function normalizeUciDataset(raw: UciRawDetail): Dataset {
  const idStr = String(raw.uci_id);
  const title = raw.name.trim();
  const abstract = (raw.abstract ?? '').trim();
  const tags = Array.from(
    new Set([
      ...(raw.area ? [raw.area] : []),
      ...(raw.tasks ?? []),
      ...(raw.characteristics ?? []),
      'uci',
    ])
  ).slice(0, 10);

  const columns: DatasetColumn[] = (raw.variables ?? []).slice(0, 40).map((v) => ({
    name: v.name,
    type: (v.type || 'string').toLowerCase(),
    isTarget: v.role === 'Target' || Boolean(raw.target_col?.includes(v.name)),
    nullable: v.missing_values === 'yes',
  }));

  const files: DatasetFile[] = raw.data_url
    ? [
        {
          name: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.csv`,
          format: 'csv',
          downloadUrl: raw.data_url,
          mediaType: 'text/csv',
        },
      ]
    : [];

  const classification = classifyDataset({
    title,
    description: `${abstract} ${raw.area ?? ''}`,
    tags,
    formats: ['csv'],
    source: 'uci',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense('CC-BY-4.0');
  const updatedAt = raw.last_updated
    ? new Date(raw.last_updated).toISOString()
    : raw.year_of_dataset_creation
      ? `${raw.year_of_dataset_creation}-01-01T00:00:00.000Z`
      : new Date().toISOString();
  const year = raw.year_of_dataset_creation ?? extractYear(updatedAt);

  return {
    id: encodeDatasetId('uci', idStr),
    source: 'uci',
    sourceId: idStr,
    title,
    description:
      truncateText(abstract, 460) ||
      `UCI Machine Learning Repository benchmark dataset "${title}" (${raw.num_instances ?? '?'} instances, ${raw.num_features ?? '?'} features).`,
    readme: abstract || undefined,
    authors:
      raw.creators && raw.creators.length > 0 ? raw.creators.slice(0, 8) : ['UCI ML Archive'],
    publisher: 'UCI ML Repository',
    publishedAt: raw.year_of_dataset_creation
      ? `${raw.year_of_dataset_creation}-01-01T00:00:00.000Z`
      : updatedAt,
    updatedAt,
    year,
    url: raw.repository_url || `https://archive.ics.uci.edu/dataset/${idStr}`,
    downloadUrl: raw.data_url ?? undefined,
    doi: raw.dataset_doi ?? undefined,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: raw.tasks && raw.tasks.length > 0 ? raw.tasks.slice(0, 5) : classification.tasks,
    languages: ['en'],
    tags,
    formats: ['csv'],
    sizeBytes: null,
    sizeLabel: raw.num_instances ? `${raw.num_instances.toLocaleString('en-US')} rows` : null,
    sizeBracket: null,
    numRows: raw.num_instances ?? null,
    numFeatures: raw.num_features ?? (columns.length || null),
    numClasses: null,
    downloads: Math.max(500, Math.min(200_000, (raw.num_instances ?? 1000) * 2)),
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 4000,
      likes: 25,
      citations: 20,
      year,
      hasLivePreview: columns.length > 0 || files.length > 0,
    }),
    hasLivePreview: columns.length > 0 || files.length > 0,
    columns: columns.length > 0 ? columns : undefined,
    files: files.length > 0 ? files : undefined,
  };
}

export async function fetchUciDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<UciDetailResponse>(
    `https://archive.ics.uci.edu/api/dataset?id=${encodeURIComponent(sourceId)}`,
    { timeoutMs: 7500 }
  );
  if (!resp.data?.uci_id) {
    throw new Error(`UCI dataset not found: ${sourceId}`);
  }
  return normalizeUciDataset(resp.data);
}

export async function fetchUciDatasets(params: { q?: string; limit?: number }): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 10, 1), 20);
  const catalog = await cachedFetch('uci:catalog:list', 3600, async () => {
    const resp = await fetchJson<UciListResponse>('https://archive.ics.uci.edu/api/datasets/list', {
      timeoutMs: 8000,
    });
    return resp.data ?? [];
  });

  let targetIds: number[] = [];
  if (params.q && params.q.trim()) {
    const parsed = parseSearchQuery(params.q);
    if (parsed.anchorTokens.length === 0) return [];
    const matched = catalog.filter((entry) => {
      const lower = entry.name.toLowerCase();
      return parsed.anchorTokens.every((t) => lower.includes(t));
    });
    targetIds = matched.slice(0, Math.min(limit, 8)).map((e) => e.id);
  } else {
    targetIds = FEATURED_UCI_IDS.slice(0, Math.min(limit, 8));
  }

  if (targetIds.length === 0) return [];

  const settled = await Promise.allSettled(
    targetIds.map((id) => cachedFetch(`uci:item:${id}`, 3600, () => fetchUciDetail(String(id))))
  );

  return settled
    .filter((r): r is PromiseFulfilledResult<Dataset> => r.status === 'fulfilled')
    .map((r) => r.value);
}

export async function fetchUciPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchUciDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'uci',
    available: (detail.columns?.length ?? 0) > 0 || (detail.files?.length ?? 0) > 0,
    previewType: (detail.columns?.length ?? 0) > 0 ? 'schema' : 'files',
    splits: detail.numRows ? [{ name: 'full', numRows: detail.numRows }] : [],
    columns: detail.columns ?? [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: null,
    totalRows: detail.numRows,
    note: 'Live UCI Machine Learning Repository variable schema, roles, missing-value flags, and CSV download link.',
  };
}
