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

export interface OpenCanadaRawPackage {
  id: string;
  name?: string;
  title?: string;
  title_translated?: { en?: string; fr?: string };
  notes?: string;
  notes_translated?: { en?: string; fr?: string };
  license_title?: string;
  license_url?: string;
  metadata_created?: string;
  metadata_modified?: string;
  organization?: { title?: string };
  keywords?: { en?: string[]; fr?: string[] };
  resources?: Array<{
    name?: string;
    name_translated?: { en?: string; fr?: string };
    format?: string;
    url?: string;
    size?: number | null;
  }>;
}

interface OpenCanadaSearchResponse {
  result?: {
    results?: OpenCanadaRawPackage[];
  };
}

interface OpenCanadaShowResponse {
  result?: OpenCanadaRawPackage;
}

export function normalizeOpenCanadaPackage(raw: OpenCanadaRawPackage): Dataset {
  const title = (raw.title_translated?.en || raw.title || raw.name || raw.id).trim();
  const cleanDesc = stripHtml(raw.notes_translated?.en || raw.notes);
  const files: DatasetFile[] = (raw.resources ?? []).slice(0, 20).map((r, idx) => ({
    name: r.name_translated?.en || r.name || `resource-${idx + 1}`,
    sizeBytes: r.size ?? null,
    format: r.format?.toLowerCase() || undefined,
    downloadUrl: r.url,
  }));

  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const keywords = (raw.keywords?.en ?? []).filter(Boolean);
  const publisher = raw.organization?.title?.split('|')[0]?.trim() || 'Government of Canada';

  const classification = classifyDataset({
    title,
    description: cleanDesc,
    tags: [...keywords, 'canada', 'government'],
    formats,
    source: 'opencanada',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    raw.license_title || 'Open Government Licence - Canada',
    raw.license_url
  );
  const publishedAt = raw.metadata_created ?? new Date().toISOString();
  const updatedAt = raw.metadata_modified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);

  return {
    id: encodeDatasetId('opencanada', raw.id),
    source: 'opencanada',
    sourceId: raw.id,
    title,
    description:
      truncateText(cleanDesc, 460) || `Open Government of Canada dataset from ${publisher}.`,
    readme: cleanDesc || undefined,
    authors: [publisher],
    publisher: `Open Canada · ${publisher}`,
    publishedAt,
    updatedAt,
    year,
    url: `https://open.canada.ca/data/en/dataset/${raw.id}`,
    downloadUrl: files[0]?.downloadUrl,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: ['en', 'fr'],
    tags: keywords.slice(0, 10),
    formats: formats.length > 0 ? formats : ['csv'],
    sizeBytes: null,
    sizeLabel: files.length > 0 ? `${files.length} resources` : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 120,
      likes: 0,
      citations: 0,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.length > 0 ? files : undefined,
  };
}

export async function fetchOpenCanadaDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 10, 1), 30);
  const url = new URL('https://open.canada.ca/data/api/3/action/package_search');
  url.searchParams.set('rows', String(limit));
  if (params.q && params.q.trim()) {
    url.searchParams.set('q', params.q.trim());
    url.searchParams.set(
      'sort',
      params.sort === 'latest' ? 'metadata_modified desc' : 'score desc'
    );
  } else {
    url.searchParams.set('sort', 'metadata_modified desc');
  }

  const resp = await fetchJson<OpenCanadaSearchResponse>(url.toString(), { timeoutMs: 7500 });
  return (resp.result?.results ?? []).map(normalizeOpenCanadaPackage);
}

export async function fetchOpenCanadaDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<OpenCanadaShowResponse>(
    `https://open.canada.ca/data/api/3/action/package_show?id=${encodeURIComponent(sourceId)}`,
    { timeoutMs: 7500 }
  );
  if (!resp.result?.id) throw new Error(`Open Canada dataset not found: ${sourceId}`);
  return normalizeOpenCanadaPackage(resp.result);
}

export async function fetchOpenCanadaPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchOpenCanadaDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'opencanada',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: null,
    totalRows: null,
    note: 'Live Open Government of Canada dataset files and API distributions.',
  };
}
