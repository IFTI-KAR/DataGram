import type { Dataset, SortOption } from '../types.js';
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

export interface DataCiteRawItem {
  id: string;
  attributes: {
    doi: string;
    url?: string;
    titles?: Array<{ title?: string }>;
    descriptions?: Array<{ description?: string }>;
    creators?: Array<{ name?: string; givenName?: string; familyName?: string }>;
    publisher?: string;
    publicationYear?: number;
    created?: string;
    updated?: string;
    language?: string | null;
    subjects?: Array<{ subject?: string }>;
    formats?: string[];
    sizes?: string[];
    rightsList?: Array<{ rightsIdentifier?: string; rights?: string; rightsUri?: string }>;
    citationCount?: number;
    downloadCount?: number;
    viewCount?: number;
  };
}

interface DataCiteListResponse {
  data?: DataCiteRawItem[];
}

interface DataCiteDetailResponse {
  data?: DataCiteRawItem;
}

export function normalizeDataCiteItem(raw: DataCiteRawItem): Dataset {
  const a = raw.attributes;
  const title = stripHtml(a.titles?.[0]?.title) || a.doi;
  const desc = stripHtml(a.descriptions?.[0]?.description);
  const authors = (a.creators ?? [])
    .map((c) => c.name?.trim() || `${c.givenName ?? ''} ${c.familyName ?? ''}`.trim())
    .filter(Boolean);
  const subjects = (a.subjects ?? []).map((s) => s.subject?.trim() || '').filter(Boolean);
  const formats = (a.formats ?? [])
    .map((f) => f.split('/').pop()?.toLowerCase() ?? '')
    .filter((f) => f.length > 0 && f.length <= 10);

  const right = a.rightsList?.[0];
  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    right?.rightsIdentifier || right?.rights,
    right?.rightsUri
  );

  const classification = classifyDataset({
    title,
    description: desc,
    tags: [...subjects, a.publisher ?? 'datacite'],
    formats,
    source: 'datacite',
  });

  const publishedAt = a.publicationYear
    ? `${a.publicationYear}-01-01T00:00:00.000Z`
    : (a.created ?? new Date().toISOString());
  const updatedAt = a.updated ?? publishedAt;
  const year = a.publicationYear ?? extractYear(publishedAt);
  const citations = a.citationCount ?? 0;
  const downloads = a.downloadCount ?? 0;

  return {
    id: encodeDatasetId('datacite', a.doi),
    source: 'datacite',
    sourceId: a.doi,
    title,
    description:
      truncateText(desc, 460) ||
      `DOI-registered global research dataset published via ${a.publisher || 'DataCite'} (${a.doi}).`,
    readme: desc || undefined,
    authors: authors.length > 0 ? authors.slice(0, 8) : [a.publisher || 'DataCite Contributor'],
    publisher: a.publisher ? `DataCite · ${a.publisher}` : 'DataCite Commons',
    publishedAt,
    updatedAt,
    year,
    url: a.url || `https://doi.org/${a.doi}`,
    doi: a.doi,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: a.language ? [a.language] : ['en'],
    tags: Array.from(new Set(subjects)).slice(0, 10),
    formats: formats.length > 0 ? Array.from(new Set(formats)).slice(0, 4) : ['dataset'],
    sizeBytes: null,
    sizeLabel: a.sizes?.[0] ?? null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads,
    likes: Math.round((a.viewCount ?? 0) / 10),
    citations,
    popularityScore: computePopularityScore({
      downloads,
      likes: Math.round((a.viewCount ?? 0) / 10),
      citations,
      year,
      hasLivePreview: false,
    }),
    hasLivePreview: false,
  };
}

export async function fetchDataCiteDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 35);
  const url = new URL('https://api.datacite.org/dois');
  url.searchParams.set('resource-type-id', 'dataset');
  url.searchParams.set('page[size]', String(limit));
  if (params.q && params.q.trim()) {
    url.searchParams.set('query', params.q.trim());
    if (params.sort === 'latest') url.searchParams.set('sort', '-created');
    else if (params.sort === 'cited') url.searchParams.set('sort', '-citations');
    else url.searchParams.set('sort', 'relevance');
  } else {
    url.searchParams.set('sort', params.sort === 'latest' ? '-created' : '-citations');
  }

  const resp = await fetchJson<DataCiteListResponse>(url.toString(), { timeoutMs: 7500 });
  return (resp.data ?? []).filter((d) => Boolean(d.attributes?.doi)).map(normalizeDataCiteItem);
}

export async function fetchDataCiteDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<DataCiteDetailResponse>(
    `https://api.datacite.org/dois/${encodeURIComponent(sourceId)}`,
    { timeoutMs: 7500 }
  );
  if (!resp.data?.attributes?.doi) throw new Error(`DataCite dataset not found: ${sourceId}`);
  return normalizeDataCiteItem(resp.data);
}
