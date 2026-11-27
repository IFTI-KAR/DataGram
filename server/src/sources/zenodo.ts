import { parseSearchQuery } from '../utils/searchRelevance.js';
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

export interface ZenodoRawRecord {
  id: number | string;
  created?: string;
  modified?: string;
  doi?: string;
  doi_url?: string;
  links?: {
    self_html?: string;
    html?: string;
  };
  metadata?: {
    title?: string;
    description?: string;
    publication_date?: string;
    creators?: Array<{ name?: string; affiliation?: string }>;
    keywords?: string[];
    license?: { id?: string };
    language?: string;
  };
  files?: Array<{
    key?: string;
    size?: number;
    type?: string;
    links?: { self?: string };
  }>;
  stats?: {
    downloads?: number;
    unique_downloads?: number;
    views?: number;
  };
}

interface ZenodoSearchResponse {
  hits?: {
    hits?: ZenodoRawRecord[];
  };
}

export function normalizeZenodoRecord(raw: ZenodoRawRecord): Dataset {
  const meta = raw.metadata ?? {};
  const files: DatasetFile[] = (raw.files ?? []).map((f) => {
    const name = f.key ?? 'file';
    const ext = f.type || (name.includes('.') ? name.split('.').pop()?.toLowerCase() : undefined);
    return {
      name,
      sizeBytes: f.size ?? null,
      format: ext,
      downloadUrl: f.links?.self,
    };
  });

  const totalBytes = files.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0) || null;
  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const cleanDesc = stripHtml(meta.description);
  const title = (meta.title ?? `Zenodo Dataset #${raw.id}`).trim();
  const keywords = (meta.keywords ?? []).filter(Boolean);

  const classification = classifyDataset({
    title,
    description: cleanDesc,
    tags: keywords,
    formats,
    source: 'zenodo',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(meta.license?.id);
  const publishedAt = meta.publication_date
    ? new Date(meta.publication_date).toISOString()
    : (raw.created ?? new Date().toISOString());
  const updatedAt = raw.modified ?? publishedAt;
  const year = extractYear(meta.publication_date) ?? extractYear(publishedAt);

  const authors = (meta.creators ?? [])
    .map((c) => c.name?.trim())
    .filter((n): n is string => Boolean(n));

  const downloads = raw.stats?.downloads ?? raw.stats?.unique_downloads ?? 0;
  const views = raw.stats?.views ?? 0;

  return {
    id: encodeDatasetId('zenodo', String(raw.id)),
    source: 'zenodo',
    sourceId: String(raw.id),
    title,
    description:
      truncateText(cleanDesc, 460) ||
      `Scientific dataset archived on Zenodo (${raw.doi ?? raw.id}).`,
    readme: cleanDesc,
    authors: authors.length > 0 ? authors.slice(0, 8) : ['Zenodo Contributor'],
    publisher: 'Zenodo (CERN)',
    publishedAt,
    updatedAt,
    year,
    url:
      raw.links?.self_html ??
      raw.links?.html ??
      raw.doi_url ??
      `https://zenodo.org/records/${raw.id}`,
    downloadUrl: files[0]?.downloadUrl,
    doi: raw.doi,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: meta.language ? [meta.language] : ['en'],
    tags: keywords.slice(0, 10),
    formats: formats.length > 0 ? formats : ['archive'],
    sizeBytes: totalBytes,
    sizeLabel: formatBytes(totalBytes),
    sizeBracket: computeSizeBracket(totalBytes),
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads,
    likes: Math.round(views / 10),
    citations: 0,
    popularityScore: computePopularityScore({
      downloads,
      likes: Math.round(views / 10),
      citations: 0,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.slice(0, 30),
  };
}

export async function fetchZenodoDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 16, 1), 40);
  const runQuery = async (qStr?: string): Promise<Dataset[]> => {
    const url = new URL('https://zenodo.org/api/records');
    url.searchParams.set('type', 'dataset');
    url.searchParams.set('size', String(limit));
    url.searchParams.set(
      'sort',
      params.sort === 'latest' ? 'mostrecent' : qStr ? 'bestmatch' : 'mostrecent'
    );
    if (qStr) url.searchParams.set('q', qStr);
    const resp = await fetchJson<ZenodoSearchResponse>(url.toString());
    return (resp.hits?.hits ?? []).map(normalizeZenodoRecord);
  };

  const trimmed = params.q?.trim();
  if (!trimmed) return runQuery();

  const parsed = parseSearchQuery(trimmed);
  // Use AND semantics across tokens so Zenodo doesn't flood results with unrelated matches on "english" or "version"
  const strictQuery = parsed.allTokens.length > 1 ? parsed.allTokens.join(' AND ') : trimmed;
  const strictHits = await runQuery(strictQuery);
  if (strictHits.length >= 3 || parsed.anchorTokens.length === 0) {
    return strictHits;
  }

  // Fallback to anchor tokens only (e.g. "nctb") when full AND query is too narrow
  const anchorQuery = parsed.anchorTokens.join(' AND ');
  if (anchorQuery && anchorQuery !== strictQuery) {
    const anchorHits = await runQuery(anchorQuery);
    const seen = new Set(strictHits.map((d) => d.id));
    return [...strictHits, ...anchorHits.filter((d) => !seen.has(d.id))].slice(0, limit);
  }
  return strictHits;
}

export async function fetchZenodoDetail(sourceId: string): Promise<Dataset> {
  const raw = await fetchJson<ZenodoRawRecord>(`https://zenodo.org/api/records/${sourceId}`);
  return normalizeZenodoRecord(raw);
}

export async function fetchZenodoPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchZenodoDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'zenodo',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: null,
    note: 'Live Zenodo archive manifest with verified file sizes and direct download links.',
  };
}
