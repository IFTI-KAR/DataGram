export type DatasetSource =
  | 'huggingface'
  | 'kaggle'
  | 'openml'
  | 'uci'
  | 'zenodo'
  | 'dataverse'
  | 'figshare'
  | 'dryad'
  | 'datacite'
  | 'openalex'
  | 'osf'
  | 'openneuro'
  | 'nasa'
  | 'datagov'
  | 'eudata'
  | 'hdx'
  | 'opencanada';

export type DatasetModality =
  'text' | 'image' | 'video' | 'audio' | 'tabular' | 'multimodal' | 'graph';

export type DomainSlug =
  | 'llm-nlp'
  | 'computer-vision'
  | 'video-3d'
  | 'audio-speech'
  | 'tabular-ml'
  | 'medical-bio'
  | 'multimodal'
  | 'code'
  | 'robotics'
  | 'time-series'
  | 'finance'
  | 'climate-geo'
  | 'rl'
  | 'social-policy';

export type SizeBracket = 'under-10mb' | '10mb-1gb' | '1gb-100gb' | 'over-100gb';

export type FeedTab = 'for-you' | 'trending' | 'most-downloaded' | 'latest' | 'following';

export type SortOption = 'top' | 'downloads' | 'cited' | 'latest';

export interface DatasetSplit {
  config?: string;
  name: string;
  numRows?: number | null;
  numBytes?: number | null;
}

export interface DatasetColumn {
  name: string;
  type: string;
  nullable?: boolean;
  missingCount?: number | null;
  isTarget?: boolean;
}

export interface DatasetFile {
  name: string;
  sizeBytes?: number | null;
  format?: string;
  downloadUrl?: string;
  mediaType?: string;
}

export interface Dataset {
  id: string;
  source: DatasetSource;
  sourceId: string;
  title: string;
  description: string;
  authors: string[];
  publisher: string;
  publishedAt: string;
  updatedAt: string;
  year: number | null;
  url: string;
  downloadUrl?: string;
  doi?: string;
  license: string;
  licenseUrl?: string;
  commercialFriendly: boolean;
  modality: DatasetModality;
  modalities: DatasetModality[];
  domain: DomainSlug;
  domains: DomainSlug[];
  tasks: string[];
  languages: string[];
  tags: string[];
  formats: string[];
  sizeBytes: number | null;
  sizeLabel: string | null;
  sizeBracket: SizeBracket | null;
  numRows: number | null;
  numFeatures: number | null;
  numClasses: number | null;
  downloads: number;
  likes: number;
  citations: number;
  popularityScore: number;
  hasLivePreview: boolean;
  splits?: DatasetSplit[];
  columns?: DatasetColumn[];
  files?: DatasetFile[];
  readme?: string;
  thumbnailUrl?: string;
}

export interface DatasetPreview {
  datasetId: string;
  source: DatasetSource;
  available: boolean;
  previewType: 'rows' | 'schema' | 'files' | 'none';
  splits: DatasetSplit[];
  activeConfig?: string;
  activeSplit?: string;
  columns: DatasetColumn[];
  rows: Record<string, unknown>[];
  files: DatasetFile[];
  totalSizeBytes: number | null;
  totalRows: number | null;
  note?: string;
}

export interface FeedQuery {
  tab?: FeedTab;
  q?: string;
  source?: DatasetSource | 'all';
  domain?: DomainSlug | 'all';
  domains?: DomainSlug[];
  modality?: DatasetModality | 'all';
  task?: string;
  license?: 'commercial' | 'mit' | 'apache' | 'cc-by' | 'cc0' | 'all';
  sizeBracket?: SizeBracket | 'all';
  minRows?: number;
  maxRows?: number;
  language?: string;
  hasLivePreview?: boolean;
  yearFrom?: number;
  yearTo?: number;
  sort?: SortOption;
  cursor?: string;
  limit?: number;
}

export interface SourceStatus {
  source: DatasetSource;
  ok: boolean;
  count: number;
  latencyMs: number;
  skipped?: boolean;
  error?: string;
}

export interface FeedResponse {
  items: Dataset[];
  nextCursor: string | null;
  totalEstimate: number;
  sources: SourceStatus[];
  generatedAt: string;
}

export interface SimplifyResponse {
  configured: boolean;
  provider?: string;
  level: 'eli5' | 'practitioner' | 'researcher';
  summary: string;
  schemaAndSplits: string;
  bestUseCases: string[];
  licenseAndCommercialSafety: string;
  biasesAndLimitations: string[];
  quickStats: string;
}

export interface CompareRow {
  datasetId: string;
  title: string;
  source: string;
  modalityAndTask: string;
  sizeAndSplits: string;
  schemaFormat: string;
  license: string;
  strengthsAndLimitations: string;
}

export interface CompareResponse {
  configured: boolean;
  provider?: string;
  focusPrompt?: string;
  matrix: CompareRow[];
  recommendationSummary: string;
  gapsAndConsiderations: string[];
  generatedAt: string;
}
