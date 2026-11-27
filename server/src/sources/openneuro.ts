import type { Dataset, DatasetPreview, DomainSlug, SortOption } from '../types.js';
import { fetchJson } from '../utils/http.js';
import {
  classifyDataset,
  computePopularityScore,
  computeSizeBracket,
  encodeDatasetId,
  extractYear,
  formatBytes,
  normalizeLicense,
} from '../utils/normalize.js';

export interface OpenNeuroNode {
  id: string;
  created?: string;
  name?: string;
  analytics?: { views?: number; downloads?: number };
  latestSnapshot?: {
    tag?: string;
    created?: string;
    readme?: string;
    description?: {
      Name?: string;
      Authors?: string[];
      License?: string;
      DatasetDOI?: string;
    };
    summary?: {
      totalFiles?: number;
      size?: number;
      modalities?: string[];
      tasks?: string[];
      subjects?: string[];
    };
  };
}

interface OpenNeuroListResp {
  data?: {
    datasets?: {
      edges?: Array<{ node: OpenNeuroNode }>;
    };
    advancedSearch?: {
      edges?: Array<{ node: OpenNeuroNode }>;
    };
  };
}

interface OpenNeuroDetailResp {
  data?: {
    dataset?: OpenNeuroNode;
  };
}

export function normalizeOpenNeuroDataset(node: OpenNeuroNode): Dataset {
  const snap = node.latestSnapshot;
  const desc = snap?.description;
  const sum = snap?.summary;

  const title = (desc?.Name || node.name || node.id).replace(/\s+/g, ' ').trim();
  const modalities = (sum?.modalities ?? []).filter(Boolean);
  const subjectsCount = sum?.subjects?.length ?? null;
  const sizeBytes = sum?.size ?? null;
  const totalFiles = sum?.totalFiles ?? null;

  const summaryLine = [
    'OpenNeuro BIDS neuroimaging dataset',
    modalities.length > 0 ? `(${modalities.join(', ').toUpperCase()})` : null,
    subjectsCount ? `across ${subjectsCount} subjects` : null,
    totalFiles ? `with ${totalFiles.toLocaleString('en-US')} files` : null,
    sum?.tasks && sum.tasks.length > 0
      ? `covering tasks: ${sum.tasks.slice(0, 5).join(', ')}`
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(desc?.License || 'CC0-1.0');
  const publishedAt = node.created ?? snap?.created ?? new Date().toISOString();
  const updatedAt = snap?.created ?? publishedAt;
  const year = extractYear(updatedAt) ?? extractYear(publishedAt);
  const doi = desc?.DatasetDOI?.replace(/^doi:/i, '') || undefined;

  const classification = classifyDataset({
    title,
    description: `${summaryLine} ${snap?.readme?.slice(0, 400) ?? ''}`,
    tags: [...modalities, ...(sum?.tasks ?? []), 'neuroimaging', 'bids', 'medical'],
    formats: ['bids', 'nifti'],
    source: 'openneuro',
  });

  const downloads = node.analytics?.downloads ?? 0;
  const views = node.analytics?.views ?? 0;

  return {
    id: encodeDatasetId('openneuro', node.id),
    source: 'openneuro',
    sourceId: node.id,
    title,
    description: `${summaryLine}.`,
    readme: snap?.readme || undefined,
    authors:
      desc?.Authors && desc.Authors.length > 0
        ? desc.Authors.slice(0, 8)
        : ['OpenNeuro Contributor'],
    publisher: 'OpenNeuro (Stanford)',
    publishedAt,
    updatedAt,
    year,
    url: `https://openneuro.org/datasets/${node.id}`,
    downloadUrl: `https://openneuro.org/datasets/${node.id}/versions/${snap?.tag ?? '1.0.0'}/download`,
    doi,
    license,
    licenseUrl,
    commercialFriendly,
    modality: modalities.some((m) => /mri|pet/i.test(m)) ? 'image' : classification.modality,
    modalities: Array.from(new Set(['image', ...classification.modalities])),
    domain: 'medical-bio',
    domains: Array.from(new Set<DomainSlug>(['medical-bio', ...classification.domains])).slice(
      0,
      3
    ),
    tasks: sum?.tasks && sum.tasks.length > 0 ? sum.tasks.slice(0, 5) : ['Neuroimaging'],
    languages: ['en'],
    tags: Array.from(new Set(['openneuro', 'bids', ...modalities])).slice(0, 10),
    formats: ['bids', 'nifti'],
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes) ?? (totalFiles ? `${totalFiles} files` : null),
    sizeBracket: computeSizeBracket(sizeBytes),
    numRows: subjectsCount,
    numFeatures: totalFiles,
    numClasses: null,
    downloads,
    likes: Math.round(views / 100),
    citations: 0,
    popularityScore: computePopularityScore({
      downloads,
      likes: Math.round(views / 100),
      citations: 0,
      year,
      hasLivePreview: false,
    }),
    hasLivePreview: false,
  };
}

const OPENNEURO_NODE_FIELDS = `
  id
  created
  name
  analytics { views downloads }
  latestSnapshot {
    tag
    created
    description { Name Authors License DatasetDOI }
    summary { totalFiles size modalities tasks subjects }
  }
`;

export async function fetchOpenNeuroDatasets(params: {
  q?: string;
  limit?: number;
  sort?: SortOption;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 10, 1), 25);
  const trimmed = params.q?.trim() ?? '';

  if (trimmed) {
    const keywords = trimmed
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 2)
      .slice(0, 4);

    if (keywords.length > 0) {
      const searchQuery = `query ($query: DatasetSearchInput!, $first: Int!) {
        advancedSearch(query: $query, first: $first) {
          edges {
            node { ${OPENNEURO_NODE_FIELDS} }
          }
        }
      }`;

      const resp = await fetchJson<OpenNeuroListResp>('https://openneuro.org/crn/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          variables: {
            query: { keywords, publicOnly: true },
            first: limit,
          },
        }),
        timeoutMs: 7500,
      });

      return (resp.data?.advancedSearch?.edges ?? [])
        .map((e) => e.node)
        .filter((n) => Boolean(n?.id))
        .map(normalizeOpenNeuroDataset);
    }
  }

  const orderBy =
    params.sort === 'latest'
      ? '{ created: descending }'
      : params.sort === 'downloads'
        ? '{ downloads: descending }'
        : '{ views: descending }';

  const query = `query ($first: Int!) {
    datasets(first: $first, orderBy: ${orderBy}) {
      edges {
        node { ${OPENNEURO_NODE_FIELDS} }
      }
    }
  }`;

  const resp = await fetchJson<OpenNeuroListResp>('https://openneuro.org/crn/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      variables: { first: limit },
    }),
    timeoutMs: 7500,
  });

  return (resp.data?.datasets?.edges ?? [])
    .map((e) => e.node)
    .filter((n) => Boolean(n?.id))
    .map(normalizeOpenNeuroDataset);
}

export async function fetchOpenNeuroDetail(sourceId: string): Promise<Dataset> {
  const query = `query ($id: ID!) {
    dataset(id: $id) {
      id
      created
      name
      analytics { views downloads }
      latestSnapshot {
        tag
        created
        readme
        description { Name Authors License DatasetDOI }
        summary { totalFiles size modalities tasks subjects }
      }
    }
  }`;

  const resp = await fetchJson<OpenNeuroDetailResp>('https://openneuro.org/crn/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { id: sourceId } }),
    timeoutMs: 7500,
  });

  if (!resp.data?.dataset) throw new Error(`OpenNeuro dataset not found: ${sourceId}`);
  return normalizeOpenNeuroDataset(resp.data.dataset);
}

export async function fetchOpenNeuroPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchOpenNeuroDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'openneuro',
    available: false,
    previewType: 'none',
    splits: [],
    columns: [],
    rows: [],
    files: [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: detail.numRows,
    note: 'OpenNeuro BIDS neuroimaging archives can be downloaded directly via OpenNeuro or AWS S3 open-data bucket.',
  };
}
