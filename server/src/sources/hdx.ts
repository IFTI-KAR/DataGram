import type { Dataset, DatasetFile, DatasetPreview, SortOption } from '../types.js';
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

export interface HdxRawPackage {
  id: string;
  name?: string;
  title: string;
  notes?: string;
  license_title?: string;
  license_id?: string;
  license_url?: string;
  metadata_created?: string;
  metadata_modified?: string;
  dataset_source?: string;
  total_res_downloads?: number;
  organization?: { title?: string; name?: string };
  tags?: Array<{ name?: string; display_name?: string }>;
  resources?: Array<{
    name?: string;
    format?: string;
    mimetype?: string;
    url?: string;
    download_url?: string;
    size?: number | null;
  }>;
}

interface HdxSearchResponse {
  result?: {
    results?: HdxRawPackage[];
  };
}

interface HdxShowResponse {
  result?: HdxRawPackage;
}

export function normalizeHdxPackage(raw: HdxRawPackage): Dataset {
  const cleanDesc = stripHtml(raw.notes);
  const files: DatasetFile[] = (raw.resources ?? []).slice(0, 25).map((r, idx) => ({
    name: r.name || `resource-${idx + 1}`,
    sizeBytes: r.size ?? null,
    format: r.format?.toLowerCase() || undefined,
    mediaType: r.mimetype,
    downloadUrl: r.download_url || r.url,
  }));

  const totalBytes = files.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0) || null;
  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const tags = (raw.tags ?? []).map((t) => t.display_name || t.name || '').filter(Boolean);
  const publisher = raw.organization?.title || raw.dataset_source || 'HDX (UN OCHA)';

  const classification = classifyDataset({
    title: raw.title,
    description: cleanDesc,
    tags: [...tags, 'humanitarian', 'hdx'],
    formats,
    source: 'hdx',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    raw.license_title || raw.license_id,
    raw.license_url
  );
  const publishedAt = raw.metadata_created ?? new Date().toISOString();
  const updatedAt = raw.metadata_modified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);
  const downloads = raw.total_res_downloads ?? 0;

  return {
    id: encodeDatasetId('hdx', raw.id),
    source: 'hdx',
    sourceId: raw.id,
    title: raw.title.trim(),
    description:
      truncateText(cleanDesc, 460) || `Open humanitarian & development dataset from ${publisher}.`,
    readme: cleanDesc || undefined,
    authors: [raw.dataset_source?.trim() || publisher],
    publisher: `HDX · ${publisher}`,
    publishedAt,
    updatedAt,
    year,
    url: `https://data.humdata.org/dataset/${raw.name ?? raw.id}`,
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
    tags: tags.slice(0, 10),
    formats: formats.length > 0 ? formats : ['csv'],
    sizeBytes: totalBytes,
    sizeLabel: formatBytes(totalBytes) ?? (files.length > 0 ? `${files.length} files` : null),
    sizeBracket: computeSizeBracket(totalBytes),
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads,
      likes: 0,
      citations: 0,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.length > 0 ? files : undefined,
  };
}

export async function fetchHdxDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 35);
  const url = new URL('https://data.humdata.org/api/3/action/package_search');
  url.searchParams.set('rows', String(limit));
  if (params.q && params.q.trim()) {
    url.searchParams.set('q', params.q.trim());
    url.searchParams.set(
      'sort',
      params.sort === 'latest'
        ? 'metadata_modified desc'
        : params.sort === 'downloads'
          ? 'total_res_downloads desc'
          : 'score desc, total_res_downloads desc'
    );
  } else {
    url.searchParams.set(
      'sort',
      params.sort === 'latest' ? 'metadata_modified desc' : 'total_res_downloads desc'
    );
  }

  const resp = await fetchJson<HdxSearchResponse>(url.toString(), { timeoutMs: 7500 });
  return (resp.result?.results ?? []).map(normalizeHdxPackage);
}

export async function fetchHdxDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<HdxShowResponse>(
    `https://data.humdata.org/api/3/action/package_show?id=${encodeURIComponent(sourceId)}`,
    { timeoutMs: 7500 }
  );
  if (!resp.result?.id) throw new Error(`HDX dataset not found: ${sourceId}`);
  return normalizeHdxPackage(resp.result);
}

export async function fetchHdxPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchHdxDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'hdx',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: null,
    note: 'Live Humanitarian Data Exchange (UN OCHA) files with direct CSV, XLSX, and GeoJSON links.',
  };
}
