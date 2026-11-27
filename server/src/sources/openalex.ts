import type { Dataset, SortOption } from '../types.js';
import { fetchJson } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  dedupeDatasets,
  encodeDatasetId,
  extractYear,
  normalizeLicense,
  reconstructOpenAlexAbstract,
  truncateText,
} from '../utils/normalize.js';
import { parseSearchQuery } from '../utils/searchRelevance.js';

export interface OpenAlexRawWork {
  id: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  publication_date?: string | null;
  language?: string | null;
  cited_by_count?: number;
  abstract_inverted_index?: Record<string, number[]> | null;
  primary_location?: {
    landing_page_url?: string | null;
    pdf_url?: string | null;
    license?: string | null;
    source?: { display_name?: string | null } | null;
  } | null;
  open_access?: {
    oa_url?: string | null;
  } | null;
  authorships?: Array<{
    author?: { display_name?: string | null };
    institutions?: Array<{ display_name?: string | null }>;
  }>;
  concepts?: Array<{ display_name?: string; score?: number }>;
  topics?: Array<{ display_name?: string }>;
}

interface OpenAlexSearchResponse {
  results?: OpenAlexRawWork[];
}

export function normalizeOpenAlexWork(raw: OpenAlexRawWork): Dataset {
  const shortId = raw.id.replace(/^https?:\/\/openalex\.org\//i, '');
  const title = (raw.display_name || raw.title || shortId).trim();
  const abstractText = reconstructOpenAlexAbstract(raw.abstract_inverted_index);

  const authors = (raw.authorships ?? [])
    .map((a) => a.author?.display_name?.trim())
    .filter((n): n is string => Boolean(n));

  const concepts = [
    ...(raw.topics ?? []).map((t) => t.display_name ?? ''),
    ...(raw.concepts ?? []).slice(0, 6).map((c) => c.display_name ?? ''),
  ].filter(Boolean);

  const uniqueTags = Array.from(new Set(concepts)).slice(0, 10);

  const classification = classifyDataset({
    title,
    description: abstractText,
    tags: uniqueTags,
    formats: ['dataset'],
    source: 'openalex',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(
    raw.primary_location?.license ?? 'CC-BY-4.0'
  );
  const publishedAt = raw.publication_date
    ? new Date(raw.publication_date).toISOString()
    : raw.publication_year
      ? `${raw.publication_year}-01-01T00:00:00.000Z`
      : new Date().toISOString();
  const year = raw.publication_year ?? extractYear(publishedAt);
  const doi = raw.doi?.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') || undefined;
  const citations = raw.cited_by_count ?? 0;

  return {
    id: encodeDatasetId('openalex', shortId),
    source: 'openalex',
    sourceId: shortId,
    title,
    description:
      truncateText(abstractText, 460) ||
      `Citation-indexed research dataset in OpenAlex with ${citations.toLocaleString('en-US')} recorded citations.`,
    readme: abstractText,
    authors: authors.length > 0 ? authors.slice(0, 8) : ['OpenAlex Indexed Authors'],
    publisher: raw.primary_location?.source?.display_name ?? 'OpenAlex Research Index',
    publishedAt,
    updatedAt: publishedAt,
    year,
    url: raw.primary_location?.landing_page_url ?? raw.doi ?? raw.id,
    downloadUrl: raw.open_access?.oa_url ?? raw.primary_location?.pdf_url ?? undefined,
    doi,
    license,
    licenseUrl,
    commercialFriendly,
    modality: classification.modality,
    modalities: classification.modalities,
    domain: classification.domain,
    domains: classification.domains,
    tasks: classification.tasks,
    languages: raw.language ? [raw.language] : ['en'],
    tags: uniqueTags,
    formats: ['dataset'],
    sizeBytes: null,
    sizeLabel: citations > 0 ? `${citations.toLocaleString('en-US')} citations` : null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations,
    popularityScore: computePopularityScore({
      downloads: 0,
      likes: 0,
      citations,
      year,
      hasLivePreview: false,
    }),
    hasLivePreview: false,
  };
}

export async function fetchOpenAlexDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 16, 1), 40);

  const runSearch = async (searchTerm?: string): Promise<Dataset[]> => {
    const url = new URL('https://api.openalex.org/works');
    url.searchParams.set('filter', 'type:dataset');
    url.searchParams.set('per-page', String(limit));
    if (params.sort === 'latest') {
      url.searchParams.set('sort', 'publication_date:desc');
    } else if (!searchTerm) {
      url.searchParams.set('sort', 'cited_by_count:desc');
    } else if (params.sort === 'cited') {
      url.searchParams.set('sort', 'cited_by_count:desc');
    }
    if (searchTerm) {
      url.searchParams.set('search', searchTerm);
    }
    if (process.env.OPENALEX_API_KEY) {
      url.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
    }
    if (process.env.OPENALEX_MAILTO) {
      url.searchParams.set('mailto', process.env.OPENALEX_MAILTO);
    }
    const resp = await fetchJson<OpenAlexSearchResponse>(url.toString());
    return (resp.results ?? []).map(normalizeOpenAlexWork);
  };

  const trimmed = params.q?.trim();
  if (!trimmed) {
    return runSearch();
  }

  const parsed = parseSearchQuery(trimmed);
  const terms = Array.from(
    new Set(
      [trimmed, parsed.anchorQuery !== parsed.normalized ? parsed.anchorQuery : null].filter(
        (t): t is string => Boolean(t && t.length >= 2)
      )
    )
  );

  const settled = await Promise.allSettled(terms.map((t) => runSearch(t)));
  const combined = settled
    .filter((r): r is PromiseFulfilledResult<Dataset[]> => r.status === 'fulfilled')
    .flatMap((r) => r.value);

  return dedupeDatasets(combined).slice(0, limit);
}

export async function fetchOpenAlexDetail(sourceId: string): Promise<Dataset> {
  const url = new URL(`https://api.openalex.org/works/${encodeURIComponent(sourceId)}`);
  if (process.env.OPENALEX_API_KEY) {
    url.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
  }
  if (process.env.OPENALEX_MAILTO) {
    url.searchParams.set('mailto', process.env.OPENALEX_MAILTO);
  }
  const raw = await fetchJson<OpenAlexRawWork>(url.toString());
  return normalizeOpenAlexWork(raw);
}
