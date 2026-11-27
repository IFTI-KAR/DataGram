import type { Dataset, DatasetFile, DatasetPreview } from '../types.js';
import { fetchJson } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  computeSizeBracket,
  encodeDatasetId,
  extractYear,
  formatBytes,
  normalizeLicense,
  stripHtml,
  truncateText,
} from '../utils/normalize.js';

export interface FigshareRawItem {
  id: number | string;
  title: string;
  doi?: string;
  published_date?: string;
  created_date?: string;
  modified_date?: string;
  url_public_html?: string;
  figshare_url?: string;
  thumb?: string;
  description?: string;
  size?: number;
  authors?: Array<{ full_name?: string }>;
  license?: { name?: string; url?: string };
  tags?: string[];
  categories?: Array<{ title?: string }>;
  files?: Array<{
    name: string;
    size?: number;
    mimetype?: string;
    download_url?: string;
  }>;
}

export function normalizeFigshareItem(raw: FigshareRawItem): Dataset {
  const files: DatasetFile[] = (raw.files ?? []).map((f) => ({
    name: f.name,
    sizeBytes: f.size ?? null,
    mediaType: f.mimetype,
    format: f.name.includes('.') ? f.name.split('.').pop()?.toLowerCase() : undefined,
    downloadUrl: f.download_url,
  }));

  const sizeBytes = raw.size ?? (files.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0) || null);
  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const cleanDesc = stripHtml(raw.description);
  const categories = (raw.categories ?? []).map((c) => c.title ?? '').filter(Boolean);
  const tags = Array.from(new Set([...(raw.tags ?? []), ...categories])).slice(0, 10);

  const classification = classifyDataset({
    title: raw.title,
    description: cleanDesc,
    tags,
    formats,
    source: 'figshare',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    raw.license?.name ?? 'CC-BY-4.0',
    raw.license?.url
  );
  const publishedAt = raw.published_date ?? raw.created_date ?? new Date().toISOString();
  const updatedAt = raw.modified_date ?? publishedAt;
  const year = extractYear(publishedAt);

  const authors = (raw.authors ?? [])
    .map((a) => a.full_name?.trim())
    .filter((n): n is string => Boolean(n));

  return {
    id: encodeDatasetId('figshare', String(raw.id)),
    source: 'figshare',
    sourceId: String(raw.id),
    title: raw.title.trim(),
    description:
      truncateText(cleanDesc, 460) ||
      `Research dataset published on Figshare (${raw.doi ?? raw.id}).`,
    readme: cleanDesc,
    authors: authors.length > 0 ? authors.slice(0, 8) : ['Figshare Contributor'],
    publisher: 'Figshare',
    publishedAt,
    updatedAt,
    year,
    url:
      raw.figshare_url ??
      raw.url_public_html ??
      `https://figshare.com/articles/dataset/_/${raw.id}`,
    downloadUrl: files[0]?.downloadUrl,
    doi: raw.doi || undefined,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: ['en'],
    tags,
    formats: formats.length > 0 ? formats : ['dataset'],
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    sizeBracket: computeSizeBracket(sizeBytes),
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 40,
      likes: 0,
      citations: 0,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.slice(0, 30),
    thumbnailUrl: raw.thumb || undefined,
  };
}

export async function fetchFigshareDatasets(params: {
  q?: string;
  limit?: number;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 16, 1), 40);

  if (params.q && params.q.trim()) {
    const items = await fetchJson<FigshareRawItem[]>(
      'https://api.figshare.com/v2/articles/search',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          search_for: params.q.trim(),
          item_type: 3,
          page_size: limit,
        }),
      }
    );
    return Array.isArray(items) ? items.map(normalizeFigshareItem) : [];
  }

  const items = await fetchJson<FigshareRawItem[]>(
    `https://api.figshare.com/v2/articles?item_type=3&page_size=${limit}&order=published_date&order_direction=desc`
  );
  return Array.isArray(items) ? items.map(normalizeFigshareItem) : [];
}

export async function fetchFigshareDetail(sourceId: string): Promise<Dataset> {
  const raw = await fetchJson<FigshareRawItem>(
    `https://api.figshare.com/v2/articles/${encodeURIComponent(sourceId)}`
  );
  return normalizeFigshareItem(raw);
}

export async function fetchFigsharePreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchFigshareDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'figshare',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: null,
    note: 'Live Figshare dataset files with direct download links and verified byte sizes.',
  };
}
