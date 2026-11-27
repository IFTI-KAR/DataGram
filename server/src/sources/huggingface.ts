import type { Dataset, DatasetColumn, DatasetPreview, DatasetSplit, SortOption } from '../types.js';
import { fetchJson, fetchText } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  computeSizeBracket,
  dedupeDatasets,
  encodeDatasetId,
  extractYear,
  formatBytes,
  normalizeLicense,
  parseHfSizeCategory,
  truncateText,
} from '../utils/normalize.js';
import { parseSearchQuery } from '../utils/searchRelevance.js';

export interface HfRawDataset {
  id: string;
  author?: string;
  sha?: string;
  lastModified?: string;
  createdAt?: string;
  description?: string;
  downloads?: number;
  likes?: number;
  tags?: string[];
  cardData?: {
    pretty_name?: string;
    license?: string | string[];
    language?: string | string[];
    task_categories?: string[];
    size_categories?: string | string[];
    dataset_info?: {
      dataset_size?: number;
      download_size?: number;
      splits?: Array<{ name: string; num_examples?: number; num_bytes?: number }>;
    };
  };
  siblings?: Array<{ rfilename: string; size?: number }>;
}

function getHfHeaders(): Record<string, string> {
  const token = process.env.HF_TOKEN;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function normalizeHuggingFaceDataset(raw: HfRawDataset): Dataset {
  const tags = Array.isArray(raw.tags) ? raw.tags : [];
  const cardLicense = raw.cardData?.license;
  const rawLicense =
    (Array.isArray(cardLicense) ? cardLicense[0] : cardLicense) ??
    tags.find((t) => t.startsWith('license:'))?.replace('license:', '');
  const { license, commercialFriendly, licenseUrl } = normalizeLicense(rawLicense);

  const formats = tags.filter((t) => t.startsWith('format:')).map((t) => t.replace('format:', ''));
  if (formats.length === 0) formats.push('parquet');

  const languages = new Set<string>();
  const cardLang = raw.cardData?.language;
  if (Array.isArray(cardLang)) cardLang.forEach((l) => languages.add(l));
  else if (typeof cardLang === 'string') languages.add(cardLang);
  for (const tag of tags) {
    if (tag.startsWith('language:')) {
      languages.add(tag.replace('language:', ''));
    }
  }

  const title = raw.cardData?.pretty_name?.trim() || raw.id;
  const cleanDescription = (raw.description ?? '')
    .replace(/\t+/g, ' ')
    .replace(/\s+\n/g, '\n')
    .trim();
  const description =
    truncateText(cleanDescription, 460) ||
    `Public dataset "${raw.id}" hosted on Hugging Face Hub with standardized loader and preview support.`;

  const classification = classifyDataset({
    title,
    description: `${description} ${raw.id}`,
    tags,
    formats,
    source: 'huggingface',
  });

  const sizeInfo = parseHfSizeCategory(tags);
  const rawBytes =
    raw.cardData?.dataset_info?.dataset_size ?? raw.cardData?.dataset_info?.download_size ?? null;

  const splits: DatasetSplit[] | undefined = raw.cardData?.dataset_info?.splits?.map((s) => ({
    name: s.name,
    numRows: s.num_examples ?? null,
    numBytes: s.num_bytes ?? null,
  }));

  const splitRows = splits?.reduce((acc, s) => acc + (s.numRows ?? 0), 0) || null;
  const numRows = splitRows ?? sizeInfo.rows;
  const publishedAt = raw.createdAt ?? raw.lastModified ?? new Date().toISOString();
  const updatedAt = raw.lastModified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);
  const downloads = raw.downloads ?? 0;
  const likes = raw.likes ?? 0;

  const cleanTags = tags
    .filter(
      (t) =>
        !t.startsWith('region:') &&
        !t.startsWith('license:') &&
        !t.startsWith('size_categories:') &&
        !t.startsWith('library:')
    )
    .map((t) => t.replace(/^[a-z_]+:/, ''))
    .slice(0, 10);

  const author =
    raw.author || (raw.id.includes('/') ? raw.id.split('/')[0] : 'Hugging Face Community');

  const files = raw.siblings?.slice(0, 25).map((s) => ({
    name: s.rfilename,
    sizeBytes: s.size ?? null,
    format: s.rfilename.includes('.') ? s.rfilename.split('.').pop()?.toLowerCase() : undefined,
    downloadUrl: `https://huggingface.co/datasets/${raw.id}/resolve/main/${encodeURI(s.rfilename)}`,
  }));

  return {
    id: encodeDatasetId('huggingface', raw.id),
    source: 'huggingface',
    sourceId: raw.id,
    title,
    description,
    authors: [author],
    publisher: 'Hugging Face Hub',
    publishedAt,
    updatedAt,
    year,
    url: `https://huggingface.co/datasets/${raw.id}`,
    downloadUrl: `https://huggingface.co/datasets/${raw.id}/tree/main`,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: languages.size > 0 ? Array.from(languages).slice(0, 6) : ['en'],
    tags: cleanTags,
    formats,
    sizeBytes: rawBytes,
    sizeLabel: formatBytes(rawBytes) ?? sizeInfo.label,
    sizeBracket: computeSizeBracket(rawBytes),
    numRows,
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
    splits,
    files,
  };
}

export async function fetchHuggingFaceDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 24, 1), 60);
  const hfSort =
    params.sort === 'latest'
      ? 'lastModified'
      : params.sort === 'cited'
        ? 'likes'
        : params.sort === 'downloads'
          ? 'downloads'
          : 'trendingScore';

  const runSearch = async (searchTerm?: string): Promise<Dataset[]> => {
    const url = new URL('https://huggingface.co/api/datasets');
    url.searchParams.set('limit', String(limit));
    if (!searchTerm || params.sort !== 'top') {
      url.searchParams.set('sort', hfSort);
      url.searchParams.set('direction', '-1');
    }
    url.searchParams.set('full', 'true');
    if (searchTerm) {
      url.searchParams.set('search', searchTerm);
    }
    const rawList = await fetchJson<HfRawDataset[]>(url.toString(), {
      headers: getHfHeaders(),
    });
    if (!Array.isArray(rawList)) return [];
    return rawList.filter((item) => Boolean(item?.id)).map(normalizeHuggingFaceDataset);
  };

  const trimmed = params.q?.trim();
  if (!trimmed) {
    return runSearch();
  }

  const parsed = parseSearchQuery(trimmed);
  const candidateTerms = Array.from(
    new Set(
      [
        trimmed,
        parsed.anchorQuery !== parsed.normalized ? parsed.anchorQuery : null,
        parsed.anchorTokens[0] && parsed.anchorTokens[0] !== parsed.anchorQuery
          ? parsed.anchorTokens[0]
          : null,
      ].filter((t): t is string => Boolean(t && t.length >= 2))
    )
  ).slice(0, 2);

  // HF search only matches substrings of repo ID/author/tags, so query both full phrase and core anchor term
  const settled = await Promise.allSettled(candidateTerms.map((term) => runSearch(term)));
  const combined = settled
    .filter((r): r is PromiseFulfilledResult<Dataset[]> => r.status === 'fulfilled')
    .flatMap((r) => r.value);

  return dedupeDatasets(combined).slice(0, limit);
}

export async function fetchHuggingFaceDetail(sourceId: string): Promise<Dataset> {
  const [meta, readmeResult] = await Promise.allSettled([
    fetchJson<HfRawDataset>(`https://huggingface.co/api/datasets/${sourceId}`, {
      headers: getHfHeaders(),
    }),
    fetchText(`https://huggingface.co/datasets/${sourceId}/raw/main/README.md`, {
      headers: getHfHeaders(),
      timeoutMs: 6500,
    }),
  ]);

  if (meta.status !== 'fulfilled') {
    throw new Error(`Hugging Face dataset not found: ${sourceId}`);
  }

  const dataset = normalizeHuggingFaceDataset(meta.value);
  if (readmeResult.status === 'fulfilled' && readmeResult.value) {
    dataset.readme = readmeResult.value.slice(0, 24_000);
  }
  return dataset;
}

interface HfSplitsResp {
  splits?: Array<{ dataset: string; config: string; split: string }>;
}

interface HfSizeResp {
  size?: {
    dataset?: {
      num_bytes_parquet_files?: number;
      num_bytes_memory?: number;
      num_rows?: number;
    };
    splits?: Array<{
      config: string;
      split: string;
      num_rows?: number;
      num_bytes_parquet_files?: number;
      num_bytes_memory?: number;
    }>;
  };
}

interface HfFirstRowsResp {
  features?: Array<{
    name: string;
    type?: { dtype?: string; _type?: string; names?: string[] } | Record<string, unknown>;
  }>;
  rows?: Array<{ row_idx: number; row: Record<string, unknown> }>;
}

function formatHfFeatureType(typeObj: unknown): string {
  if (!typeObj || typeof typeObj !== 'object') return 'unknown';
  const obj = typeObj as Record<string, unknown>;
  if (typeof obj.dtype === 'string') return obj.dtype;
  if (obj._type === 'ClassLabel') return 'class_label';
  if (obj._type === 'Image') return 'image';
  if (obj._type === 'Audio') return 'audio';
  if (obj._type === 'Sequence') return 'list';
  if (typeof obj._type === 'string') return obj._type.toLowerCase();
  return 'struct';
}

export async function fetchHuggingFacePreview(
  sourceId: string,
  requestedConfig?: string,
  requestedSplit?: string
): Promise<DatasetPreview> {
  const datasetId = encodeDatasetId('huggingface', sourceId);
  const enc = encodeURIComponent(sourceId);
  const headers = getHfHeaders();

  const [splitsRes, sizeRes] = await Promise.allSettled([
    fetchJson<HfSplitsResp>(`https://datasets-server.huggingface.co/splits?dataset=${enc}`, {
      headers,
      timeoutMs: 8000,
    }),
    fetchJson<HfSizeResp>(`https://datasets-server.huggingface.co/size?dataset=${enc}`, {
      headers,
      timeoutMs: 8000,
    }),
  ]);

  const rawSplits = splitsRes.status === 'fulfilled' ? (splitsRes.value.splits ?? []) : [];
  const sizeSplits = sizeRes.status === 'fulfilled' ? (sizeRes.value.size?.splits ?? []) : [];

  const splits: DatasetSplit[] = rawSplits.map((s) => {
    const match = sizeSplits.find((ss) => ss.config === s.config && ss.split === s.split);
    return {
      config: s.config,
      name: s.split,
      numRows: match?.num_rows ?? null,
      numBytes: match?.num_bytes_parquet_files ?? match?.num_bytes_memory ?? null,
    };
  });

  if (splits.length === 0) {
    return {
      datasetId,
      source: 'huggingface',
      available: false,
      previewType: 'none',
      splits: [],
      columns: [],
      rows: [],
      files: [],
      totalSizeBytes: null,
      totalRows: null,
      note: 'Hugging Face Datasets Server does not have an active parquet preview for this dataset (it may be gated or use a custom script).',
    };
  }

  const selected =
    splits.find(
      (s) =>
        (!requestedConfig || s.config === requestedConfig) &&
        (!requestedSplit || s.name === requestedSplit)
    ) ?? splits[0];

  const activeConfig = selected.config ?? 'default';
  const activeSplit = selected.name;

  let columns: DatasetColumn[] = [];
  let rows: Record<string, unknown>[] = [];

  try {
    const firstRows = await fetchJson<HfFirstRowsResp>(
      `https://datasets-server.huggingface.co/first-rows?dataset=${enc}&config=${encodeURIComponent(activeConfig)}&split=${encodeURIComponent(activeSplit)}`,
      { headers, timeoutMs: 8500 }
    );
    columns = (firstRows.features ?? []).map((f) => ({
      name: f.name,
      type: formatHfFeatureType(f.type),
    }));
    rows = (firstRows.rows ?? []).slice(0, 20).map((r) => r.row);
  } catch {
    // Splits & sizes still available even if first-rows timed out
  }

  const totalSizeBytes =
    sizeRes.status === 'fulfilled'
      ? (sizeRes.value.size?.dataset?.num_bytes_parquet_files ??
        sizeRes.value.size?.dataset?.num_bytes_memory ??
        null)
      : null;

  const totalRows =
    sizeRes.status === 'fulfilled'
      ? (sizeRes.value.size?.dataset?.num_rows ??
        splits.reduce((acc, s) => acc + (s.numRows ?? 0), 0))
      : splits.reduce((acc, s) => acc + (s.numRows ?? 0), 0) || null;

  return {
    datasetId,
    source: 'huggingface',
    available: columns.length > 0 || rows.length > 0 || splits.length > 0,
    previewType: rows.length > 0 ? 'rows' : 'schema',
    splits,
    activeConfig,
    activeSplit,
    columns,
    rows,
    files: [],
    totalSizeBytes,
    totalRows,
  };
}
