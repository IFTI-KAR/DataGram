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

export interface OsfRawNode {
  id: string;
  attributes: {
    title: string;
    description?: string | null;
    date_created?: string;
    date_modified?: string;
    tags?: string[];
  };
  links?: {
    html?: string;
  };
}

interface OsfListResponse {
  data?: OsfRawNode[];
}

interface OsfDetailResponse {
  data?: OsfRawNode;
}

export function normalizeOsfNode(raw: OsfRawNode): Dataset {
  const a = raw.attributes;
  const title = a.title.trim();
  const cleanDesc = stripHtml(a.description);
  const tags = (a.tags ?? []).filter(Boolean);

  const classification = classifyDataset({
    title,
    description: cleanDesc,
    tags: [...tags, 'osf', 'open-science'],
    formats: ['csv'],
    source: 'osf',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense('CC-BY-4.0');
  const publishedAt = a.date_created ?? new Date().toISOString();
  const updatedAt = a.date_modified ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);

  return {
    id: encodeDatasetId('osf', raw.id),
    source: 'osf',
    sourceId: raw.id,
    title,
    description:
      truncateText(cleanDesc, 460) ||
      `Open Science Framework (OSF) public research dataset component (${raw.id}).`,
    readme: cleanDesc || undefined,
    authors: ['OSF Research Contributors'],
    publisher: 'Open Science Framework (OSF)',
    publishedAt,
    updatedAt,
    year,
    url: raw.links?.html || `https://osf.io/${raw.id}/`,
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
    formats: ['csv'],
    sizeBytes: null,
    sizeLabel: null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 40,
      likes: 0,
      citations: 0,
      year,
      hasLivePreview: false,
    }),
    hasLivePreview: false,
  };
}

export async function fetchOsfDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 10, 1), 25);
  const url = new URL('https://api.osf.io/v2/nodes/');
  url.searchParams.set('filter[category]', 'data');
  url.searchParams.set('filter[public]', 'true');
  url.searchParams.set('page[size]', String(limit));
  if (params.q && params.q.trim()) {
    url.searchParams.set('filter[title]', params.q.trim());
  }

  const resp = await fetchJson<OsfListResponse>(url.toString(), { timeoutMs: 7500 });
  return (resp.data ?? [])
    .filter((n) => Boolean(n.id && n.attributes?.title))
    .map(normalizeOsfNode);
}

export async function fetchOsfDetail(sourceId: string): Promise<Dataset> {
  const resp = await fetchJson<OsfDetailResponse>(
    `https://api.osf.io/v2/nodes/${encodeURIComponent(sourceId)}/`,
    { timeoutMs: 7500 }
  );
  if (!resp.data?.id) throw new Error(`OSF dataset not found: ${sourceId}`);
  return normalizeOsfNode(resp.data);
}
