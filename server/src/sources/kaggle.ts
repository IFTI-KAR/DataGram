import type { Dataset, SortOption } from '../types.js';
import { fetchJson } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  computeSizeBracket,
  encodeDatasetId,
  extractYear,
  formatBytes,
  normalizeLicense,
  truncateText,
} from '../utils/normalize.js';

export interface KaggleRawDataset {
  ref: string;
  title?: string;
  subtitle?: string;
  creatorName?: string;
  totalBytes?: number;
  lastUpdated?: string;
  downloadCount?: number;
  voteCount?: number;
  licenseName?: string;
  url?: string;
  tags?: Array<{ name?: string }>;
}

export function isKaggleConfigured(): boolean {
  return Boolean(process.env.KAGGLE_USERNAME && process.env.KAGGLE_KEY);
}

export function normalizeKaggleDataset(raw: KaggleRawDataset): Dataset {
  const title = raw.title?.trim() || raw.ref;
  const description = raw.subtitle?.trim() || `Public dataset "${title}" hosted on Kaggle.`;
  const tags = (raw.tags ?? []).map((t) => t.name ?? '').filter(Boolean);

  const classification = classifyDataset({
    title,
    description,
    tags,
    formats: ['csv'],
    source: 'kaggle',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(raw.licenseName);
  const updatedAt = raw.lastUpdated ?? new Date().toISOString();
  const year = extractYear(updatedAt);
  const downloads = raw.downloadCount ?? 0;
  const likes = raw.voteCount ?? 0;
  const sizeBytes = raw.totalBytes ?? null;

  return {
    id: encodeDatasetId('kaggle', raw.ref),
    source: 'kaggle',
    sourceId: raw.ref,
    title,
    description: truncateText(description, 460),
    authors: [raw.creatorName ?? raw.ref.split('/')[0] ?? 'Kaggle Contributor'],
    publisher: 'Kaggle',
    publishedAt: updatedAt,
    updatedAt,
    year,
    url: raw.url ?? `https://www.kaggle.com/datasets/${raw.ref}`,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: ['en'],
    tags: tags.slice(0, 10),
    formats: ['csv'],
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    sizeBracket: computeSizeBracket(sizeBytes),
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads,
    likes,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads,
      likes,
      citations: 0,
      year,
      hasLivePreview: false,
    }),
    hasLivePreview: false,
  };
}

export async function fetchKaggleDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  if (!isKaggleConfigured()) {
    return [];
  }
  const auth = Buffer.from(`${process.env.KAGGLE_USERNAME}:${process.env.KAGGLE_KEY}`).toString(
    'base64'
  );
  const url = new URL('https://www.kaggle.com/api/v1/datasets/list');
  url.searchParams.set('pageSize', String(Math.min(params.limit ?? 15, 30)));
  if (params.q && params.q.trim()) {
    url.searchParams.set('search', params.q.trim());
  }
  if (params.sort === 'downloads') url.searchParams.set('sortBy', 'hottest');
  else if (params.sort === 'cited') url.searchParams.set('sortBy', 'votes');
  else if (params.sort === 'latest') url.searchParams.set('sortBy', 'updated');

  const items = await fetchJson<KaggleRawDataset[]>(url.toString(), {
    headers: { Authorization: `Basic ${auth}` },
  });
  return Array.isArray(items) ? items.map(normalizeKaggleDataset) : [];
}
