import type { Dataset, DatasetFile, DatasetPreview } from '../types.js';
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

export interface DryadRawDataset {
  identifier: string;
  id?: number;
  title: string;
  abstract?: string;
  usageNotes?: string;
  storageSize?: number;
  publicationDate?: string;
  lastModificationDate?: string;
  license?: string;
  keywords?: string[];
  fieldOfScience?: string;
  authors?: Array<{ firstName?: string; lastName?: string; affiliation?: string }>;
  _links?: {
    'stash:version'?: { href?: string };
    'stash:download'?: { href?: string };
  };
}

interface DryadListResponse {
  _embedded?: {
    'stash:datasets'?: DryadRawDataset[];
  };
}

interface DryadFilesResponse {
  _embedded?: {
    'stash:files'?: Array<{
      path?: string;
      size?: number;
      mimeType?: string;
      _links?: { 'stash:download'?: { href?: string } };
    }>;
  };
}

export function normalizeDryadDataset(raw: DryadRawDataset): Dataset {
  const doi = raw.identifier.replace(/^doi:/i, '');
  const cleanAbstract = stripHtml(raw.abstract);
  const cleanUsage = stripHtml(raw.usageNotes);
  const fullReadme = [cleanAbstract, cleanUsage ? `## Usage Notes\n${cleanUsage}` : '']
    .filter(Boolean)
    .join('\n\n');

  const keywords = Array.from(
    new Set([...(raw.keywords ?? []), ...(raw.fieldOfScience ? [raw.fieldOfScience] : [])])
  ).filter(Boolean);

  const classification = classifyDataset({
    title: raw.title,
    description: cleanAbstract,
    tags: [...keywords, 'dryad', 'biology', 'open-science'],
    formats: ['csv', 'zip'],
    source: 'dryad',
  });

  const { license, commercialFriendly, licenseUrl } = normalizeLicense(raw.license ?? 'CC0-1.0');
  const publishedAt = raw.publicationDate
    ? new Date(raw.publicationDate).toISOString()
    : new Date().toISOString();
  const updatedAt = raw.lastModificationDate ?? publishedAt;
  const year = extractYear(publishedAt);

  const authors = (raw.authors ?? [])
    .map((a) => `${a.firstName ?? ''} ${a.lastName ?? ''}`.trim())
    .filter(Boolean);

  const sizeBytes = raw.storageSize ?? null;
  const downloadHref = raw._links?.['stash:download']?.href;

  return {
    id: encodeDatasetId('dryad', raw.identifier),
    source: 'dryad',
    sourceId: raw.identifier,
    title: raw.title.trim(),
    description:
      truncateText(cleanAbstract, 460) ||
      `Open-science dataset archived on Dryad (${raw.identifier}).`,
    readme: fullReadme,
    authors: authors.length > 0 ? authors.slice(0, 8) : ['Dryad Contributor'],
    publisher: 'Dryad Digital Repository',
    publishedAt,
    updatedAt,
    year,
    url: `https://datadryad.org/stash/dataset/${encodeURIComponent(raw.identifier)}`,
    downloadUrl: downloadHref ? `https://datadryad.org${downloadHref}` : undefined,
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
    tags: keywords.slice(0, 10),
    formats: ['csv', 'zip'],
    sizeBytes,
    sizeLabel: formatBytes(sizeBytes),
    sizeBracket: computeSizeBracket(sizeBytes),
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 0,
    likes: 0,
    citations: 0,
    popularityScore: computePopularityScore({
      downloads: 60,
      likes: 0,
      citations: 2,
      year,
      hasLivePreview: true,
    }),
    hasLivePreview: true,
  };
}

export async function fetchDryadDatasets(params: {
  q?: string;
  limit?: number;
}): Promise<Dataset[]> {
  const limit = Math.min(Math.max(params.limit ?? 16, 1), 35);
  const url =
    params.q && params.q.trim()
      ? `https://datadryad.org/api/v2/search?q=${encodeURIComponent(params.q.trim())}&per_page=${limit}`
      : `https://datadryad.org/api/v2/datasets?per_page=${limit}`;

  const resp = await fetchJson<DryadListResponse>(url);
  return (resp._embedded?.['stash:datasets'] ?? []).map(normalizeDryadDataset);
}

export async function fetchDryadDetail(sourceId: string): Promise<Dataset> {
  const raw = await fetchJson<DryadRawDataset>(
    `https://datadryad.org/api/v2/datasets/${encodeURIComponent(sourceId)}`
  );
  const dataset = normalizeDryadDataset(raw);

  const versionHref = raw._links?.['stash:version']?.href;
  if (versionHref) {
    try {
      const filesResp = await fetchJson<DryadFilesResponse>(
        `https://datadryad.org${versionHref}/files?per_page=30`,
        { timeoutMs: 6500 }
      );
      const files: DatasetFile[] = (filesResp._embedded?.['stash:files'] ?? []).map((f) => {
        const name = f.path ?? 'file';
        return {
          name,
          sizeBytes: f.size ?? null,
          mediaType: f.mimeType,
          format: name.includes('.') ? name.split('.').pop()?.toLowerCase() : undefined,
          downloadUrl: f._links?.['stash:download']?.href
            ? `https://datadryad.org${f._links['stash:download'].href}`
            : undefined,
        };
      });
      if (files.length > 0) {
        dataset.files = files;
        const formats = Array.from(
          new Set(files.map((f) => f.format).filter((x): x is string => Boolean(x)))
        ).slice(0, 6);
        if (formats.length > 0) dataset.formats = formats;
      }
    } catch {
      // Optional file list fallback
    }
  }

  return dataset;
}

export async function fetchDryadPreview(sourceId: string): Promise<DatasetPreview> {
  const detail = await fetchDryadDetail(sourceId);
  return {
    datasetId: detail.id,
    source: 'dryad',
    available: (detail.files?.length ?? 0) > 0,
    previewType: (detail.files?.length ?? 0) > 0 ? 'files' : 'none',
    splits: [],
    columns: [],
    rows: [],
    files: detail.files ?? [],
    totalSizeBytes: detail.sizeBytes,
    totalRows: null,
    note: 'Live Dryad dataset manifest with open-science file sizes and CC0 download links.',
  };
}
