import { DOMAIN_MAP, isDomainSlug } from '../domains.js';
import { fetchDataCiteDatasets, fetchDataCiteDetail } from '../sources/datacite.js';
import {
  fetchDataGovDatasets,
  fetchDataGovDetail,
  fetchDataGovPreview,
} from '../sources/datagov.js';
import {
  fetchDataverseDatasets,
  fetchDataverseDetail,
  fetchDataversePreview,
} from '../sources/dataverse.js';
import { fetchDryadDatasets, fetchDryadDetail, fetchDryadPreview } from '../sources/dryad.js';
import { fetchEuDatasets, fetchEuDetail, fetchEuPreview } from '../sources/eudata.js';
import {
  fetchFigshareDatasets,
  fetchFigshareDetail,
  fetchFigsharePreview,
} from '../sources/figshare.js';
import { fetchHdxDatasets, fetchHdxDetail, fetchHdxPreview } from '../sources/hdx.js';
import {
  fetchHuggingFaceDatasets,
  fetchHuggingFaceDetail,
  fetchHuggingFacePreview,
} from '../sources/huggingface.js';
import {
  fetchKaggleDatasets,
  fetchKaggleDetail,
  fetchKagglePreview,
  isKaggleConfigured,
} from '../sources/kaggle.js';
import { fetchNasaDatasets, fetchNasaDetail, fetchNasaPreview } from '../sources/nasa.js';
import { fetchOpenAlexDatasets, fetchOpenAlexDetail } from '../sources/openalex.js';
import {
  fetchOpenCanadaDatasets,
  fetchOpenCanadaDetail,
  fetchOpenCanadaPreview,
} from '../sources/opencanada.js';
import { fetchOpenMlDatasets, fetchOpenMlDetail, fetchOpenMlPreview } from '../sources/openml.js';
import {
  fetchOpenNeuroDatasets,
  fetchOpenNeuroDetail,
  fetchOpenNeuroPreview,
} from '../sources/openneuro.js';
import { fetchOsfDatasets, fetchOsfDetail } from '../sources/osf.js';
import { fetchUciDatasets, fetchUciDetail, fetchUciPreview } from '../sources/uci.js';
import { fetchZenodoDatasets, fetchZenodoDetail, fetchZenodoPreview } from '../sources/zenodo.js';
import type {
  Dataset,
  DatasetPreview,
  DatasetSource,
  FeedQuery,
  FeedResponse,
  SortOption,
  SourceStatus,
} from '../types.js';
import { cachedFetch, getCached, setCached } from '../utils/cache.js';
import { decodeDatasetId, dedupeDatasets } from '../utils/normalize.js';
import { filterAndRankByRelevance } from '../utils/searchRelevance.js';

const ALL_SOURCES: DatasetSource[] = [
  'huggingface',
  'kaggle',
  'openml',
  'uci',
  'zenodo',
  'dataverse',
  'figshare',
  'dryad',
  'datacite',
  'openalex',
  'osf',
  'openneuro',
  'nasa',
  'datagov',
  'eudata',
  'hdx',
  'opencanada',
];

function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ offset }), 'utf8').toString('base64url');
}

function decodeCursor(cursor?: string): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      offset?: number;
    };
    return typeof parsed.offset === 'number' && parsed.offset >= 0 ? parsed.offset : 0;
  } catch {
    return 0;
  }
}

async function fetchFromSource(
  source: DatasetSource,
  params: { q?: string; limit: number; sort?: SortOption }
): Promise<{ items: Dataset[]; status: SourceStatus }> {
  const start = Date.now();
  if (source === 'kaggle' && !isKaggleConfigured()) {
    return {
      items: [],
      status: {
        source,
        ok: true,
        count: 0,
        latencyMs: 0,
        skipped: true,
      },
    };
  }

  try {
    let items: Dataset[] = [];
    switch (source) {
      case 'huggingface':
        items = await fetchHuggingFaceDatasets(params);
        break;
      case 'openml':
        items = await fetchOpenMlDatasets(params);
        break;
      case 'zenodo':
        items = await fetchZenodoDatasets(params);
        break;
      case 'dataverse':
        items = await fetchDataverseDatasets(params);
        break;
      case 'figshare':
        items = await fetchFigshareDatasets(params);
        break;
      case 'dryad':
        items = await fetchDryadDatasets(params);
        break;
      case 'datagov':
        items = await fetchDataGovDatasets(params);
        break;
      case 'openalex':
        items = await fetchOpenAlexDatasets(params);
        break;
      case 'kaggle':
        items = await fetchKaggleDatasets(params);
        break;
      case 'uci':
        items = await fetchUciDatasets(params);
        break;
      case 'nasa':
        items = await fetchNasaDatasets(params);
        break;
      case 'hdx':
        items = await fetchHdxDatasets(params);
        break;
      case 'eudata':
        items = await fetchEuDatasets(params);
        break;
      case 'openneuro':
        items = await fetchOpenNeuroDatasets(params);
        break;
      case 'datacite':
        items = await fetchDataCiteDatasets(params);
        break;
      case 'osf':
        items = await fetchOsfDatasets(params);
        break;
      case 'opencanada':
        items = await fetchOpenCanadaDatasets(params);
        break;
    }

    for (const ds of items) {
      setCached(`dataset:summary:${ds.id}`, ds, 900);
    }

    return {
      items,
      status: {
        source,
        ok: true,
        count: items.length,
        latencyMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      items: [],
      status: {
        source,
        ok: false,
        count: 0,
        latencyMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Upstream fetch failed',
      },
    };
  }
}

function matchesLicenseFilter(dataset: Dataset, filter: FeedQuery['license']): boolean {
  if (!filter || filter === 'all') return true;
  const lic = dataset.license.toLowerCase();
  if (filter === 'commercial') return dataset.commercialFriendly;
  if (filter === 'mit') return lic.includes('mit');
  if (filter === 'apache') return lic.includes('apache');
  if (filter === 'cc-by') return lic.includes('cc-by') && !lic.includes('nc');
  if (filter === 'cc0') return lic.includes('cc0') || lic.includes('public domain');
  return true;
}

export function applyFeedFilters(items: Dataset[], query: FeedQuery): Dataset[] {
  return items.filter((d) => {
    if (query.source && query.source !== 'all' && d.source !== query.source) {
      return false;
    }
    if (query.domain && query.domain !== 'all') {
      if (!d.domains.includes(query.domain) && d.domain !== query.domain) {
        return false;
      }
    }
    if (query.domains && query.domains.length > 0) {
      const hasMatch = query.domains.some((slug) => d.domain === slug || d.domains.includes(slug));
      if (!hasMatch) return false;
    }
    if (query.modality && query.modality !== 'all') {
      if (d.modality !== query.modality && !d.modalities.includes(query.modality)) {
        return false;
      }
    }
    if (query.task && query.task.trim() && query.task !== 'all') {
      const needle = query.task.trim().toLowerCase();
      const hay = `${d.tasks.join(' ')} ${d.tags.join(' ')} ${d.description}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    if (!matchesLicenseFilter(d, query.license)) {
      return false;
    }
    if (query.sizeBracket && query.sizeBracket !== 'all') {
      if (d.sizeBracket !== query.sizeBracket) return false;
    }
    if (query.minRows != null && Number.isFinite(query.minRows)) {
      if (d.numRows == null || d.numRows < query.minRows) return false;
    }
    if (query.maxRows != null && Number.isFinite(query.maxRows)) {
      if (d.numRows == null || d.numRows > query.maxRows) return false;
    }
    if (query.language && query.language.trim() && query.language !== 'all') {
      const lang = query.language.trim().toLowerCase();
      if (!d.languages.some((l) => l.toLowerCase().startsWith(lang))) return false;
    }
    if (query.hasLivePreview) {
      if (!d.hasLivePreview) return false;
    }
    if (query.yearFrom != null && Number.isFinite(query.yearFrom)) {
      if (!d.year || d.year < query.yearFrom) return false;
    }
    if (query.yearTo != null && Number.isFinite(query.yearTo)) {
      if (!d.year || d.year > query.yearTo) return false;
    }
    return true;
  });
}

function interleaveBySource(items: Dataset[]): Dataset[] {
  const buckets = new Map<DatasetSource, Dataset[]>();
  for (const item of items) {
    const arr = buckets.get(item.source) ?? [];
    arr.push(item);
    buckets.set(item.source, arr);
  }
  const order: DatasetSource[] = [
    'huggingface',
    'kaggle',
    'openml',
    'uci',
    'zenodo',
    'dataverse',
    'openalex',
    'datacite',
    'nasa',
    'hdx',
    'openneuro',
    'dryad',
    'figshare',
    'eudata',
    'datagov',
    'osf',
    'opencanada',
  ];
  const result: Dataset[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const src of order) {
      const arr = buckets.get(src);
      if (arr && arr.length > 0) {
        const next = arr.shift();
        if (next) {
          result.push(next);
          added = true;
        }
      }
    }
  }
  return result;
}

export function sortFeedItems(items: Dataset[], query: FeedQuery): Dataset[] {
  const effectiveSort: SortOption =
    query.sort ??
    (query.tab === 'most-downloaded' ? 'downloads' : query.tab === 'latest' ? 'latest' : 'top');

  const trimmedQuery = query.q?.trim();
  const working = trimmedQuery
    ? filterAndRankByRelevance(items, trimmedQuery, effectiveSort !== 'top')
    : [...items];

  if (effectiveSort === 'downloads') {
    return working.sort(
      (a, b) => b.downloads - a.downloads || b.popularityScore - a.popularityScore
    );
  }
  if (effectiveSort === 'cited') {
    return working.sort(
      (a, b) =>
        b.citations + b.likes - (a.citations + a.likes) || b.popularityScore - a.popularityScore
    );
  }
  if (effectiveSort === 'latest') {
    return working.sort(
      (a, b) =>
        new Date(b.updatedAt || b.publishedAt).getTime() -
        new Date(a.updatedAt || a.publishedAt).getTime()
    );
  }

  // For explicit text searches sorted by 'top', preserve relevance order instead of interleaving unrelated sources
  if (trimmedQuery) {
    return working;
  }

  // 'top' / 'for-you' / 'trending': blend diversity across sources for discovery feel
  working.sort((a, b) => b.popularityScore - a.popularityScore);
  if (
    query.tab === 'for-you' ||
    query.tab === 'trending' ||
    !query.source ||
    query.source === 'all'
  ) {
    return interleaveBySource(working);
  }
  return working;
}

export async function getUnifiedFeed(query: FeedQuery): Promise<FeedResponse> {
  const limit = Math.min(Math.max(query.limit ?? 20, 1), 60);
  const offset = decodeCursor(query.cursor);

  const selectedSources: DatasetSource[] =
    query.source && query.source !== 'all' ? [query.source] : ALL_SOURCES;

  // Build upstream search query if user searched or selected a specific domain
  const domainInfo =
    query.domain && query.domain !== 'all' && isDomainSlug(query.domain)
      ? DOMAIN_MAP.get(query.domain)
      : undefined;

  const upstreamQuery = query.q?.trim() || (domainInfo ? domainInfo.searchQuery : undefined);
  const effectiveSort: SortOption =
    query.sort ??
    (query.tab === 'most-downloaded' ? 'downloads' : query.tab === 'latest' ? 'latest' : 'top');

  const perSourceLimit = selectedSources.length === 1 ? 35 : 8;
  const cacheKey = `feed:${selectedSources.join(',')}:${upstreamQuery ?? '__all__'}:${effectiveSort}:${perSourceLimit}`;

  const rawBundle = await cachedFetch(cacheKey, 240, async () => {
    const settled = await Promise.all(
      selectedSources.map((src) =>
        fetchFromSource(src, {
          q: upstreamQuery,
          limit: perSourceLimit,
          sort: effectiveSort,
        })
      )
    );
    const items = dedupeDatasets(settled.flatMap((s) => s.items));
    const statuses = settled.map((s) => s.status);
    return { items, statuses, generatedAt: new Date().toISOString() };
  });

  // Remember latest datasets for sitemap/RSS
  if (!upstreamQuery && rawBundle.items.length > 0) {
    setCached('seo:recent-datasets', rawBundle.items.slice(0, 60), 1800);
  }

  let filtered = applyFeedFilters(rawBundle.items, query);

  // If domain filter was strict and yielded very few items even with domain upstreamQuery,
  // allow items fetched specifically using that domain's search query to surface gracefully.
  if (filtered.length === 0 && domainInfo && !query.q) {
    filtered = applyFeedFilters(rawBundle.items, { ...query, domain: 'all' });
  }

  const sorted = sortFeedItems(filtered, query);
  const pageItems = sorted.slice(offset, offset + limit);
  const nextOffset = offset + pageItems.length;
  const nextCursor = nextOffset < sorted.length ? encodeCursor(nextOffset) : null;

  return {
    items: pageItems,
    nextCursor,
    totalEstimate: sorted.length,
    sources: rawBundle.statuses,
    generatedAt: rawBundle.generatedAt,
  };
}

export async function getDatasetById(id: string): Promise<Dataset> {
  const decoded = decodeDatasetId(id);
  if (!decoded) {
    throw new Error(`Invalid dataset id format: ${id}`);
  }

  return cachedFetch(`dataset:detail:${id}`, 600, async () => {
    switch (decoded.source) {
      case 'huggingface':
        return fetchHuggingFaceDetail(decoded.sourceId);
      case 'openml':
        return fetchOpenMlDetail(decoded.sourceId);
      case 'zenodo':
        return fetchZenodoDetail(decoded.sourceId);
      case 'dataverse':
        return fetchDataverseDetail(decoded.sourceId);
      case 'figshare':
        return fetchFigshareDetail(decoded.sourceId);
      case 'dryad':
        return fetchDryadDetail(decoded.sourceId);
      case 'datagov':
        return fetchDataGovDetail(decoded.sourceId);
      case 'openalex':
        return fetchOpenAlexDetail(decoded.sourceId);
      case 'kaggle': {
        if (isKaggleConfigured()) {
          return fetchKaggleDetail(decoded.sourceId);
        }
        const cached = getCached<Dataset>(`dataset:summary:${id}`);
        if (cached) return cached;
        throw new Error('Kaggle dataset details require active feed cache or API credentials');
      }
      case 'uci':
        return fetchUciDetail(decoded.sourceId);
      case 'nasa':
        return fetchNasaDetail(decoded.sourceId);
      case 'hdx':
        return fetchHdxDetail(decoded.sourceId);
      case 'eudata':
        return fetchEuDetail(decoded.sourceId);
      case 'openneuro':
        return fetchOpenNeuroDetail(decoded.sourceId);
      case 'datacite':
        return fetchDataCiteDetail(decoded.sourceId);
      case 'osf':
        return fetchOsfDetail(decoded.sourceId);
      case 'opencanada':
        return fetchOpenCanadaDetail(decoded.sourceId);
    }
  });
}

export async function getDatasetPreview(
  id: string,
  config?: string,
  split?: string
): Promise<DatasetPreview> {
  const decoded = decodeDatasetId(id);
  if (!decoded) {
    throw new Error(`Invalid dataset id format: ${id}`);
  }

  const cacheKey = `dataset:preview:${id}:${config ?? ''}:${split ?? ''}`;
  return cachedFetch(cacheKey, 600, async () => {
    switch (decoded.source) {
      case 'huggingface':
        return fetchHuggingFacePreview(decoded.sourceId, config, split);
      case 'openml':
        return fetchOpenMlPreview(decoded.sourceId);
      case 'zenodo':
        return fetchZenodoPreview(decoded.sourceId);
      case 'dataverse':
        return fetchDataversePreview(decoded.sourceId);
      case 'figshare':
        return fetchFigsharePreview(decoded.sourceId);
      case 'dryad':
        return fetchDryadPreview(decoded.sourceId);
      case 'datagov':
        return fetchDataGovPreview(decoded.sourceId);
      case 'kaggle':
        return fetchKagglePreview(decoded.sourceId);
      case 'uci':
        return fetchUciPreview(decoded.sourceId);
      case 'nasa':
        return fetchNasaPreview(decoded.sourceId);
      case 'hdx':
        return fetchHdxPreview(decoded.sourceId);
      case 'eudata':
        return fetchEuPreview(decoded.sourceId);
      case 'openneuro':
        return fetchOpenNeuroPreview(decoded.sourceId);
      case 'opencanada':
        return fetchOpenCanadaPreview(decoded.sourceId);
      case 'openalex':
      case 'datacite':
      case 'osf': {
        const detail = await getDatasetById(id);
        return {
          datasetId: id,
          source: decoded.source,
          available: (detail.files?.length ?? 0) > 0,
          previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
          splits: detail.splits ?? [],
          columns: detail.columns ?? [],
          rows: [],
          files: detail.files ?? [],
          totalSizeBytes: detail.sizeBytes,
          totalRows: detail.numRows,
          note:
            decoded.source === 'openalex'
              ? 'OpenAlex indexes scholarly metadata and citation graphs; follow the landing URL or DOI to download source files.'
              : 'Live preview is not directly exposed for this repository.',
        };
      }
    }
  });
}

export async function getRecentDatasetsForSeo(): Promise<Dataset[]> {
  const cached = getCached<Dataset[]>('seo:recent-datasets');
  if (cached && cached.length > 0) return cached;
  const feed = await getUnifiedFeed({ tab: 'trending', limit: 35 });
  return feed.items;
}
