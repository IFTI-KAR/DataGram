import type { Dataset, DatasetColumn, DatasetFile, DatasetPreview, SortOption } from '../types.js';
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
  titleNullable?: string;
  subtitle?: string;
  subtitleNullable?: string;
  description?: string;
  descriptionNullable?: string;
  creatorName?: string;
  creatorNameNullable?: string;
  ownerName?: string;
  totalBytes?: number;
  totalBytesNullable?: number;
  lastUpdated?: string;
  downloadCount?: number;
  voteCount?: number;
  licenseName?: string;
  licenseNameNullable?: string;
  url?: string;
  urlNullable?: string;
  thumbnailImageUrl?: string;
  tags?: Array<{ name?: string; nameNullable?: string }>;
}

interface KaggleFilesResponse {
  datasetFiles?: Array<{
    name?: string;
    nameNullable?: string;
    totalBytes?: number;
    fileType?: string;
    columns?: Array<{ name?: string; type?: string; description?: string }>;
  }>;
}

export function isKaggleConfigured(): boolean {
  return Boolean(
    process.env.KAGGLE_API_TOKEN?.trim() ||
    (process.env.KAGGLE_KEY?.trim() &&
      (process.env.KAGGLE_KEY.trim().startsWith('KGAT_') || process.env.KAGGLE_USERNAME?.trim()))
  );
}

function getKaggleAuthHeaders(): Record<string, string> {
  const token = process.env.KAGGLE_API_TOKEN?.trim();
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  const key = process.env.KAGGLE_KEY?.trim();
  if (key?.startsWith('KGAT_')) {
    return { Authorization: `Bearer ${key}` };
  }
  const auth = Buffer.from(`${process.env.KAGGLE_USERNAME}:${key}`).toString('base64');
  return { Authorization: `Basic ${auth}` };
}

export function normalizeKaggleDataset(raw: KaggleRawDataset): Dataset {
  const title = (raw.title || raw.titleNullable)?.trim() || raw.ref;
  const subtitle = (raw.subtitle || raw.subtitleNullable)?.trim() || '';
  const readme = (raw.description || raw.descriptionNullable)?.trim() || '';
  const description =
    subtitle ||
    truncateText(readme.replace(/^#+\s*/gm, ''), 420) ||
    `Public dataset "${title}" hosted on Kaggle.`;
  const tags = (raw.tags ?? []).map((t) => (t.name || t.nameNullable || '').trim()).filter(Boolean);

  const classification = classifyDataset({
    title,
    description: `${description} ${readme.slice(0, 600)}`,
    tags,
    formats: ['csv'],
    source: 'kaggle',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    raw.licenseName || raw.licenseNameNullable
  );
  const updatedAt = raw.lastUpdated ?? new Date().toISOString();
  const year = extractYear(updatedAt);
  const downloads = raw.downloadCount ?? 0;
  const likes = raw.voteCount ?? 0;
  const sizeBytes = raw.totalBytes ?? raw.totalBytesNullable ?? null;
  const author =
    (raw.creatorName || raw.creatorNameNullable || raw.ownerName)?.trim() ||
    raw.ref.split('/')[0] ||
    'Kaggle Contributor';

  return {
    id: encodeDatasetId('kaggle', raw.ref),
    source: 'kaggle',
    sourceId: raw.ref,
    title,
    description: truncateText(description, 460),
    readme: readme || undefined,
    authors: [author],
    publisher: 'Kaggle',
    publishedAt: updatedAt,
    updatedAt,
    year,
    url: raw.url || raw.urlNullable || `https://www.kaggle.com/datasets/${raw.ref}`,
    downloadUrl: `https://www.kaggle.com/api/v1/datasets/download/${raw.ref}`,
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
      hasLivePreview: true,
    }),
    hasLivePreview: true,
    thumbnailUrl: raw.thumbnailImageUrl || undefined,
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
  const url = new URL('https://www.kaggle.com/api/v1/datasets/list');
  url.searchParams.set('pageSize', String(Math.min(params.limit ?? 15, 30)));
  if (params.q && params.q.trim()) {
    url.searchParams.set('search', params.q.trim());
  }
  if (params.sort === 'downloads') url.searchParams.set('sortBy', 'hottest');
  else if (params.sort === 'cited') url.searchParams.set('sortBy', 'votes');
  else if (params.sort === 'latest') url.searchParams.set('sortBy', 'updated');

  const items = await fetchJson<KaggleRawDataset[]>(url.toString(), {
    headers: getKaggleAuthHeaders(),
  });
  return Array.isArray(items) ? items.map(normalizeKaggleDataset) : [];
}

export async function fetchKaggleDetail(sourceId: string): Promise<Dataset> {
  if (!isKaggleConfigured()) {
    throw new Error('Kaggle API credentials are not configured on the server.');
  }
  const headers = getKaggleAuthHeaders();
  const [viewRes, filesRes] = await Promise.allSettled([
    fetchJson<KaggleRawDataset>(`https://www.kaggle.com/api/v1/datasets/view/${sourceId}`, {
      headers,
    }),
    fetchJson<KaggleFilesResponse>(`https://www.kaggle.com/api/v1/datasets/list/${sourceId}`, {
      headers,
    }),
  ]);

  if (viewRes.status !== 'fulfilled' || !viewRes.value?.ref) {
    throw new Error(`Kaggle dataset not found: ${sourceId}`);
  }

  const dataset = normalizeKaggleDataset(viewRes.value);

  if (filesRes.status === 'fulfilled' && Array.isArray(filesRes.value.datasetFiles)) {
    const files: DatasetFile[] = filesRes.value.datasetFiles.slice(0, 30).map((f) => {
      const name = (f.name || f.nameNullable || 'file').trim();
      const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() : undefined;
      return {
        name,
        sizeBytes: f.totalBytes ?? null,
        format: ext || f.fileType?.replace(/^\./, '') || undefined,
        downloadUrl: `https://www.kaggle.com/datasets/${sourceId}`,
      };
    });

    const columns: DatasetColumn[] = [];
    for (const f of filesRes.value.datasetFiles) {
      if (Array.isArray(f.columns) && f.columns.length > 0) {
        for (const c of f.columns.slice(0, 30)) {
          if (c.name) {
            columns.push({ name: c.name, type: c.type || 'string' });
          }
        }
        break;
      }
    }

    if (files.length > 0) {
      dataset.files = files;
      const formats = Array.from(
        new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
      ).slice(0, 6);
      if (formats.length > 0) dataset.formats = formats;
    }
    if (columns.length > 0) {
      dataset.columns = columns;
    }
  }

  return dataset;
}

export async function fetchKagglePreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchKaggleDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'kaggle',
    available: (detail.files?.length ?? 0) > 0 || (detail.columns?.length ?? 0) > 0,
    previewType: (detail.columns?.length ?? 0) > 0 ? 'schema' : 'files',
    splits: [],
    columns: detail.columns ?? [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: null,
    note: 'Live Kaggle file manifest and column schema retrieved via Kaggle API.',
  };
}
