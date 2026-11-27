import type { Dataset, DatasetFile, DatasetPreview, DomainSlug, SortOption } from '../types.js';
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

export interface NasaCmrEntry {
  id: string;
  dataset_id?: string;
  title?: string;
  short_name?: string;
  entry_id?: string;
  summary?: string;
  updated?: string;
  time_start?: string;
  data_center?: string;
  organizations?: string[];
  original_format?: string;
  cloud_hosted?: boolean;
  links?: Array<{ href?: string; rel?: string; title?: string; type?: string }>;
}

interface NasaCmrResponse {
  feed?: {
    entry?: NasaCmrEntry[];
  };
}

export function normalizeNasaCollection(raw: NasaCmrEntry): Dataset {
  const title = (raw.dataset_id || raw.title || raw.short_name || raw.id).trim();
  const cleanSummary = stripHtml(raw.summary);
  const publisher = raw.organizations?.[0] || raw.data_center || 'NASA Earthdata';

  const dataLinks = (raw.links ?? []).filter(
    (l) => l.href && (l.href.startsWith('http://') || l.href.startsWith('https://'))
  );
  const landingUrl =
    dataLinks.find((l) => l.rel?.includes('metadata'))?.href ??
    dataLinks[0]?.href ??
    `https://search.earthdata.nasa.gov/search/granules?p=${encodeURIComponent(raw.id)}`;

  const files: DatasetFile[] = dataLinks.slice(0, 12).map((l, idx) => ({
    name: l.title || `${raw.short_name || 'nasa'}-resource-${idx + 1}`,
    downloadUrl: l.href,
    mediaType: l.type,
    format: raw.original_format?.toLowerCase() || 'hdf5',
  }));

  const tags = Array.from(
    new Set(
      [
        'nasa',
        'earthdata',
        'satellite',
        'climate',
        raw.short_name,
        raw.data_center,
        raw.cloud_hosted ? 'cloud-hosted' : null,
      ].filter((x): x is string => Boolean(x))
    )
  ).slice(0, 10);

  const classification = classifyDataset({
    title,
    description: cleanSummary,
    tags,
    formats: ['netcdf', 'hdf5'],
    source: 'nasa',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense('US Public Domain');
  const updatedAt = raw.updated ?? new Date().toISOString();
  const publishedAt = raw.time_start ?? updatedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);

  return {
    id: encodeDatasetId('nasa', raw.id),
    source: 'nasa',
    sourceId: raw.id,
    title,
    description:
      truncateText(cleanSummary, 460) ||
      `NASA Earthdata satellite & Earth observation collection (${raw.short_name ?? raw.id}).`,
    readme: cleanSummary || undefined,
    authors: [publisher],
    publisher: `NASA Earthdata (${publisher})`,
    publishedAt,
    updatedAt,
    year,
    url: landingUrl,
    downloadUrl: files[0]?.downloadUrl,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: Array.from(new Set(['image', ...classification.modalities])),
    domain: 'climate-geo',
    domains: Array.from(new Set<DomainSlug>(['climate-geo', ...classification.domains])).slice(
      0,
      3
    ),
    tasks: classification.tasks,
    languages: ['en'],
    tags,
    formats: ['netcdf', 'hdf5'],
    sizeBytes: null,
    sizeLabel: raw.cloud_hosted ? 'Cloud-hosted' : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 800,
      likes: 15,
      citations: 10,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.length > 0 ? files : undefined,
  };
}

export async function fetchNasaDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 35);
  const url = new URL('https://cmr.earthdata.nasa.gov/search/collections.json');
  url.searchParams.set('page_size', String(limit));
  url.searchParams.set('sort_key', params.sort === 'latest' ? '-revision_date' : '-usage_score');
  if (params.q && params.q.trim()) {
    url.searchParams.set('keyword', params.q.trim());
  }

  const resp = await fetchJson<NasaCmrResponse>(url.toString(), { timeoutMs: 7500 });
  return (resp.feed?.entry ?? []).filter((e) => Boolean(e.id)).map(normalizeNasaCollection);
}

export async function fetchNasaDetail(sourceId: string): Promise<Dataset> {
  const url = `https://cmr.earthdata.nasa.gov/search/collections.json?concept_id=${encodeURIComponent(sourceId)}`;
  const resp = await fetchJson<NasaCmrResponse>(url, { timeoutMs: 7500 });
  const entry = resp.feed?.entry?.[0];
  if (!entry) throw new Error(`NASA Earthdata collection not found: ${sourceId}`);
  return normalizeNasaCollection(entry);
}

export async function fetchNasaPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchNasaDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'nasa',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: null,
    totalRows: null,
    note: 'Live NASA Earthdata CMR collection access links and metadata resources.',
  };
}
