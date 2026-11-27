import type { Dataset, DatasetFile, DatasetPreview } from '../types.js';
import { getCached, setCached } from '../utils/cache.js';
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

export interface DataGovV4Result {
  id?: string;
  slug?: string;
  popularity?: number;
  organization?: { name?: string; title?: string };
  dcat?: {
    identifier?: string;
    title?: string;
    description?: string;
    keyword?: string[];
    modified?: string;
    issued?: string;
    license?: string;
    publisher?: { name?: string };
    contactPoint?: { fn?: string };
    distribution?: Array<{
      title?: string;
      format?: string;
      mediaType?: string;
      downloadURL?: string;
      accessURL?: string;
    }>;
  };
}

export interface CkanRawPackage {
  id: string;
  name?: string;
  title: string;
  notes?: string;
  license_title?: string;
  license_id?: string;
  license_url?: string;
  metadata_created?: string;
  metadata_modified?: string;
  organization?: { title?: string; name?: string };
  tags?: Array<{ name?: string; display_name?: string }>;
  resources?: Array<{
    name?: string;
    format?: string;
    mimetype?: string;
    url?: string;
    size?: number | null;
  }>;
}

interface DataGovV4Response {
  results?: DataGovV4Result[];
}

function formatFromMediaType(mediaType?: string, url?: string): string | undefined {
  if (mediaType) {
    const lower = mediaType.toLowerCase();
    if (lower.includes('csv')) return 'csv';
    if (lower.includes('json')) return 'json';
    if (lower.includes('xml')) return 'xml';
    if (lower.includes('parquet')) return 'parquet';
    if (lower.includes('zip')) return 'zip';
    if (lower.includes('pdf')) return 'pdf';
    if (lower.includes('excel') || lower.includes('spreadsheet')) return 'xlsx';
  }
  if (url) {
    const clean = url.split('?')[0];
    const ext = clean.split('.').pop()?.toLowerCase();
    if (ext && ext.length <= 6 && /^[a-z0-9]+$/.test(ext)) return ext;
  }
  return undefined;
}

export function normalizeDataGovV4Item(raw: DataGovV4Result): Dataset {
  const dcat = raw.dcat ?? {};
  const sourceId =
    raw.id || raw.slug || dcat.identifier || `dg-${Math.abs(hashString(dcat.title ?? 'item'))}`;
  const title = (dcat.title ?? raw.slug ?? 'Data.gov Public Dataset').trim();
  const cleanDesc = stripHtml(dcat.description);

  const files: DatasetFile[] = (dcat.distribution ?? [])
    .filter((d) => Boolean(d.downloadURL || d.accessURL))
    .slice(0, 20)
    .map((d, idx) => {
      const url = d.downloadURL ?? d.accessURL;
      const fmt = d.format?.toLowerCase() ?? formatFromMediaType(d.mediaType, url);
      return {
        name: d.title || `resource-${idx + 1}${fmt ? `.${fmt}` : ''}`,
        sizeBytes: null,
        format: fmt,
        mediaType: d.mediaType,
        downloadUrl: url,
      };
    });

  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const keywords = (dcat.keyword ?? []).filter(Boolean);
  const publisher =
    dcat.publisher?.name ?? raw.organization?.title ?? dcat.contactPoint?.fn ?? 'Data.gov';

  const classification = classifyDataset({
    title,
    description: cleanDesc,
    tags: [...keywords, publisher, 'government'],
    formats,
    source: 'datagov',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    dcat.license || 'US Public Domain'
  );
  const publishedAt = dcat.issued ?? dcat.modified ?? new Date().toISOString();
  const updatedAt = dcat.modified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);

  const dataset: Dataset = {
    id: encodeDatasetId('datagov', sourceId),
    source: 'datagov',
    sourceId,
    title,
    description: truncateText(cleanDesc, 460) || `Public government dataset from ${publisher}.`,
    readme: cleanDesc,
    authors: [publisher],
    publisher,
    publishedAt,
    updatedAt,
    year,
    url: raw.slug
      ? `https://catalog.data.gov/dataset/${raw.slug}`
      : `https://catalog.data.gov/dataset/${sourceId}`,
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
    tags: keywords.slice(0, 10),
    formats: formats.length > 0 ? formats : ['csv'],
    sizeBytes: null,
    sizeLabel: files.length > 0 ? `${files.length} resources` : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: (raw.popularity ?? 25) * 12,
    likes: raw.popularity ?? 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: (raw.popularity ?? 25) * 12,
      likes: raw.popularity ?? 0,
      citations: 0,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files,
  };

  setCached(`datagov:item:${sourceId}`, dataset, 1800);
  return dataset;
}

export function normalizeCkanPackage(pkg: CkanRawPackage): Dataset {
  const cleanDesc = stripHtml(pkg.notes);
  const files: DatasetFile[] = (pkg.resources ?? []).slice(0, 20).map((r, idx) => ({
    name: r.name || `resource-${idx + 1}`,
    sizeBytes: r.size ?? null,
    format: r.format?.toLowerCase() ?? formatFromMediaType(r.mimetype, r.url),
    mediaType: r.mimetype,
    downloadUrl: r.url,
  }));

  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);
  const tags = (pkg.tags ?? []).map((t) => t.display_name || t.name || '').filter(Boolean);
  const publisher = pkg.organization?.title ?? 'Data.gov';

  const classification = classifyDataset({
    title: pkg.title,
    description: cleanDesc,
    tags: [...tags, publisher, 'government'],
    formats,
    source: 'datagov',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    pkg.license_title ?? pkg.license_id ?? 'US Public Domain',
    pkg.license_url
  );
  const publishedAt = pkg.metadata_created ?? new Date().toISOString();
  const updatedAt = pkg.metadata_modified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);

  return {
    id: encodeDatasetId('datagov', pkg.id),
    source: 'datagov',
    sourceId: pkg.id,
    title: pkg.title.trim(),
    description:
      truncateText(cleanDesc, 460) || `Open government dataset published by ${publisher}.`,
    readme: cleanDesc,
    authors: [publisher],
    publisher,
    publishedAt,
    updatedAt,
    year,
    url: `https://catalog.data.gov/dataset/${pkg.name ?? pkg.id}`,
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
    sizeBytes: null,
    sizeLabel: files.length > 0 ? `${files.length} resources` : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 120,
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
    files,
  };
}

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return h;
}

export async function fetchDataGovDatasets(params: {
  q?: string;
  limit?: number;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 14, 1), 30);
  const apiKey = process.env.DATAGOV_API_KEY || 'DEMO_KEY';
  const query = params.q?.trim() || 'climate';

  const url = new URL('https://api.gsa.gov/technology/datagov/v4/search');
  url.searchParams.set('q', query);
  url.searchParams.set('api_key', apiKey);

  const resp = await fetchJson<DataGovV4Response>(url.toString(), { timeoutMs: 8500 });
  return (resp.results ?? []).slice(0, limit).map(normalizeDataGovV4Item);
}

export async function fetchDataGovDetail(sourceId: string): Promise<Dataset> {
  const cached = getCached<Dataset>(`datagov:item:${sourceId}`);
  if (cached) return cached;

  const apiKey = process.env.DATAGOV_API_KEY || 'DEMO_KEY';
  const url = new URL('https://api.gsa.gov/technology/datagov/v4/search');
  url.searchParams.set('q', sourceId);
  url.searchParams.set('api_key', apiKey);

  const resp = await fetchJson<DataGovV4Response>(url.toString(), { timeoutMs: 8500 });
  const match =
    (resp.results ?? []).find((r) => r.id === sourceId || r.slug === sourceId) ?? resp.results?.[0];

  if (!match) {
    throw new Error(`Data.gov dataset not found: ${sourceId}`);
  }
  return normalizeDataGovV4Item(match);
}

export async function fetchDataGovPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchDataGovDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'datagov',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: null,
    totalRows: null,
    note: 'Live Data.gov DCAT distributions with direct CSV, JSON, and API download links.',
  };
}
