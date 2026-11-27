import type { Dataset, DatasetFile, DatasetPreview, SortOption } from '../types.js';
import { fetchJson } from '../utils/http.js';
import { parseSearchQuery } from '../utils/searchRelevance.js';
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

export interface DataverseSearchItem {
  name: string;
  global_id: string;
  url?: string;
  description?: string;
  published_at?: string;
  updatedAt?: string;
  publisher?: string;
  authors?: string[];
  subjects?: string[];
  fileCount?: number;
  citation?: string;
}

interface DataverseSearchResponse {
  data?: {
    items?: DataverseSearchItem[];
  };
}

interface DataverseDetailResponse {
  data?: {
    persistentUrl?: string;
    publisher?: string;
    publicationDate?: string;
    latestVersion?: {
      license?: { name?: string; uri?: string };
      releaseTime?: string;
      lastUpdateTime?: string;
      files?: Array<{
        label?: string;
        dataFile?: {
          id?: number;
          filename?: string;
          filesize?: number;
          contentType?: string;
        };
      }>;
      metadataBlocks?: {
        citation?: {
          fields?: Array<{
            typeName: string;
            value: unknown;
          }>;
        };
      };
    };
  };
}

export function normalizeDataverseItem(raw: DataverseSearchItem): Dataset {
  const doi = raw.global_id?.replace(/^doi:/i, '');
  const description =
    stripHtml(raw.description) ||
    `Academic dataset archived on Harvard Dataverse (${raw.global_id}).`;
  const subjects = raw.subjects ?? [];

  const classification = classifyDataset({
    title: raw.name,
    description,
    tags: [...subjects, 'dataverse'],
    formats: ['tab', 'csv'],
    source: 'dataverse',
  });

  const publishedAt = raw.published_at ?? new Date().toISOString();
  const updatedAt = raw.updatedAt ?? publishedAt;
  const year = extractYear(publishedAt);

  const { license, commercialFriendly, licenseUrl } = normalizeLicense('CC0-1.0');

  return {
    id: encodeDatasetId('dataverse', raw.global_id),
    source: 'dataverse',
    sourceId: raw.global_id,
    title: raw.name,
    description: truncateText(description, 460),
    authors:
      raw.authors && raw.authors.length > 0
        ? raw.authors.slice(0, 8)
        : [raw.publisher ?? 'Harvard Dataverse Contributor'],
    publisher: raw.publisher || 'Harvard Dataverse',
    publishedAt,
    updatedAt,
    year,
    url:
      raw.url ??
      `https://dataverse.harvard.edu/dataset.xhtml?persistentId=${encodeURIComponent(raw.global_id)}`,
    doi,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: ['en'],
    tags: subjects.slice(0, 10),
    formats: ['csv', 'tab'],
    sizeBytes: null,
    sizeLabel: raw.fileCount ? `${raw.fileCount} ${raw.fileCount === 1 ? 'file' : 'files'}` : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: Math.max(10, (raw.fileCount ?? 1) * 18),
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: (raw.fileCount ?? 1) * 20,
      likes: 0,
      citations: 2,
      year,
      hasLivePreview: (raw.fileCount ?? 0) > 0,
    }),
    hasLivePreview: (raw.fileCount ?? 0) > 0,
  };
}

export async function fetchDataverseDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 16, 1), 40);
  const trimmed = params.q?.trim();
  const parsed = trimmed ? parseSearchQuery(trimmed) : null;

  const runQuery = async (qStr: string): Promise<Dataset[]> => {
    const url = new URL('https://dataverse.harvard.edu/api/search');
    url.searchParams.set('q', qStr);
    url.searchParams.set('type', 'dataset');
    url.searchParams.set('per_page', String(limit));
    if (!trimmed || params.sort === 'latest') {
      url.searchParams.set('sort', 'date');
      url.searchParams.set('order', 'desc');
    }
    const resp = await fetchJson<DataverseSearchResponse>(url.toString());
    return (resp.data?.items ?? []).filter((i) => Boolean(i.global_id)).map(normalizeDataverseItem);
  };

  if (!trimmed || !parsed) return runQuery('*');

  const strictQuery = parsed.allTokens.length > 1 ? parsed.allTokens.join(' AND ') : trimmed;
  const strictHits = await runQuery(strictQuery);
  if (strictHits.length >= 3 || parsed.anchorTokens.length === 0) {
    return strictHits;
  }

  const anchorQuery = parsed.anchorTokens.join(' AND ');
  if (anchorQuery && anchorQuery !== strictQuery) {
    return runQuery(anchorQuery);
  }
  return strictHits;
}

export async function fetchDataverseDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<DataverseDetailResponse>(
    `https://dataverse.harvard.edu/api/datasets/:persistentId/?persistentId=${encodeURIComponent(sourceId)}`
  );
  const data = resp.data;
  const lv = data?.latestVersion;
  if (!data || !lv) {
    throw new Error(`Harvard Dataverse dataset not found: ${sourceId}`);
  }

  const fields = lv.metadataBlocks?.citation?.fields ?? [];
  const findField = (name: string) => fields.find((f) => f.typeName === name)?.value;

  const title = String(findField('title') ?? sourceId);
  const descArr = findField('dsDescription') as
    Array<{ dsDescriptionValue?: { value?: string } }> | undefined;
  const description = stripHtml(
    descArr?.map((d) => d.dsDescriptionValue?.value ?? '').join('\n\n') ?? ''
  );

  const authorArr = findField('author') as Array<{ authorName?: { value?: string } }> | undefined;
  const authors = (authorArr ?? [])
    .map((a) => a.authorName?.value?.trim())
    .filter((x): x is string => Boolean(x));

  const subjects = ((findField('subject') as string[] | undefined) ?? []).filter(Boolean);

  const files: DatasetFile[] = (lv.files ?? []).map((f) => {
    const df = f.dataFile;
    const name = f.label ?? df?.filename ?? 'file';
    const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() : undefined;
    return {
      name,
      sizeBytes: df?.filesize ?? null,
      format: ext,
      mediaType: df?.contentType,
      downloadUrl: df?.id
        ? `https://dataverse.harvard.edu/api/access/datafile/${df.id}`
        : undefined,
    };
  });

  const totalBytes = files.reduce((acc, f) => acc + (f.sizeBytes ?? 0), 0) || null;
  const formats = Array.from(
    new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
  ).slice(0, 6);

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    lv.license?.name ?? 'CC0-1.0',
    lv.license?.uri
  );

  const classification = classifyDataset({
    title,
    description,
    tags: [...subjects, 'dataverse'],
    formats,
    source: 'dataverse',
  });

  const publishedAt = lv.releaseTime ?? data.publicationDate ?? new Date().toISOString();
  const updatedAt = lv.lastUpdateTime ?? publishedAt;
  const year = extractYear(publishedAt);

  return {
    id: encodeDatasetId('dataverse', sourceId),
    source: 'dataverse',
    sourceId,
    title,
    description:
      truncateText(description, 460) || `Dataset archived in Harvard Dataverse (${sourceId}).`,
    readme: description,
    authors: authors.length > 0 ? authors.slice(0, 8) : ['Harvard Dataverse Contributor'],
    publisher: data.publisher ?? 'Harvard Dataverse',
    publishedAt,
    updatedAt,
    year,
    url:
      data.persistentUrl ??
      `https://dataverse.harvard.edu/dataset.xhtml?persistentId=${encodeURIComponent(sourceId)}`,
    downloadUrl: files[0]?.downloadUrl,
    doi: sourceId.replace(/^doi:/i, ''),
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: ['en'],
    tags: subjects.slice(0, 10),
    formats: formats.length > 0 ? formats : ['tab'],
    sizeBytes: totalBytes,
    sizeLabel: formatBytes(totalBytes) ?? `${files.length} files`,
    sizeBracket: computeSizeBracket(totalBytes),
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: Math.max(20, files.length * 15),
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: files.length * 20,
      likes: 0,
      citations: 3,
      year,
      hasLivePreview: files.length > 0,
    }),
    hasLivePreview: files.length > 0,
    files: files.slice(0, 35),
  };
}

export async function fetchDataversePreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchDataverseDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'dataverse',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: null,
    note: 'Live Harvard Dataverse file bundle with MIME types, byte sizes, and persistent download links.',
  };
}
