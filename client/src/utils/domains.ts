import type { DatasetSource, DomainInfo, DomainSlug } from '../types/dataset';

export const DOMAINS: DomainInfo[] = [
  {
    slug: 'llm-nlp',
    name: 'LLM & NLP',
    shortName: 'LLM & NLP',
    tagline: 'Instruction tuning, corpora, reasoning, QA, and dialogue datasets',
    ringFrom: '#f97316',
    ringTo: '#ec4899',
    coverAccent: '#ea580c',
    coverSecondary: '#9a3412',
    defaultModality: 'text',
    searchQuery: 'language model nlp text instruction',
  },
  {
    slug: 'computer-vision',
    name: 'Computer Vision',
    shortName: 'Vision',
    tagline: 'Image classification, object detection, segmentation, and OCR',
    ringFrom: '#0ea5e9',
    ringTo: '#6366f1',
    coverAccent: '#0284c7',
    coverSecondary: '#1e3a8a',
    defaultModality: 'image',
    searchQuery: 'image classification detection computer vision',
  },
  {
    slug: 'video-3d',
    name: 'Video & 3D',
    shortName: 'Video & 3D',
    tagline: 'Video understanding, motion capture, point clouds, and 3D meshes',
    ringFrom: '#d946ef',
    ringTo: '#f43f5e',
    coverAccent: '#c026d3',
    coverSecondary: '#701a75',
    defaultModality: 'video',
    searchQuery: 'video 3d point cloud mesh motion',
  },
  {
    slug: 'audio-speech',
    name: 'Audio & Speech',
    shortName: 'Audio',
    tagline: 'ASR, speech synthesis, music retrieval, and acoustics',
    ringFrom: '#10b981',
    ringTo: '#06b6d4',
    coverAccent: '#059669',
    coverSecondary: '#115e59',
    defaultModality: 'audio',
    searchQuery: 'speech audio asr voice acoustic music',
  },
  {
    slug: 'tabular-ml',
    name: 'Tabular ML',
    shortName: 'Tabular',
    tagline: 'Structured benchmarks, feature matrices, classification, and regression',
    ringFrom: '#f59e0b',
    ringTo: '#ef4444',
    coverAccent: '#d97706',
    coverSecondary: '#78350f',
    defaultModality: 'tabular',
    searchQuery: 'tabular classification regression benchmark',
  },
  {
    slug: 'medical-bio',
    name: 'Medical & Bio',
    shortName: 'Med & Bio',
    tagline: 'Clinical trials, genomics, biomedical imaging, and proteomics',
    ringFrom: '#f43f5e',
    ringTo: '#fb7185',
    coverAccent: '#e11d48',
    coverSecondary: '#881337',
    defaultModality: 'tabular',
    searchQuery: 'medical clinical genomics biology health',
  },
  {
    slug: 'multimodal',
    name: 'Multimodal',
    shortName: 'Multimodal',
    tagline: 'Vision-language pairs, audio-visual grounding, and VQA benchmarks',
    ringFrom: '#ec4899',
    ringTo: '#8b5cf6',
    coverAccent: '#db2777',
    coverSecondary: '#581c87',
    defaultModality: 'multimodal',
    searchQuery: 'multimodal vision language vqa caption',
  },
  {
    slug: 'code',
    name: 'Code',
    shortName: 'Code',
    tagline: 'Source code corpora, bug fixes, SWE benchmarks, and SQL generation',
    ringFrom: '#3b82f6',
    ringTo: '#14b8a6',
    coverAccent: '#2563eb',
    coverSecondary: '#1e3a8a',
    defaultModality: 'text',
    searchQuery: 'code programming software github python sql',
  },
  {
    slug: 'robotics',
    name: 'Robotics',
    shortName: 'Robotics',
    tagline: 'Manipulation trajectories, autonomous driving, and embodied control',
    ringFrom: '#64748b',
    ringTo: '#0ea5e9',
    coverAccent: '#334155',
    coverSecondary: '#0f172a',
    defaultModality: 'video',
    searchQuery: 'robotics embodied manipulation autonomous driving',
  },
  {
    slug: 'time-series',
    name: 'Time Series',
    shortName: 'Time Series',
    tagline: 'Forecasting, anomaly detection, IoT telemetry, and energy loads',
    ringFrom: '#14b8a6',
    ringTo: '#84cc16',
    coverAccent: '#0d9488',
    coverSecondary: '#134e4a',
    defaultModality: 'tabular',
    searchQuery: 'time series forecasting telemetry sensor anomaly',
  },
  {
    slug: 'finance',
    name: 'Finance',
    shortName: 'Finance',
    tagline: 'Market microstructure, SEC filings, credit risk, and macroeconomics',
    ringFrom: '#22c55e',
    ringTo: '#eab308',
    coverAccent: '#16a34a',
    coverSecondary: '#14532d',
    defaultModality: 'tabular',
    searchQuery: 'finance financial economics market stock credit',
  },
  {
    slug: 'climate-geo',
    name: 'Climate & Geo',
    shortName: 'Climate',
    tagline: 'Earth observation, satellite imagery, weather reanalysis, and GIS',
    ringFrom: '#06b6d4',
    ringTo: '#22c55e',
    coverAccent: '#0891b2',
    coverSecondary: '#164e63',
    defaultModality: 'image',
    searchQuery: 'climate weather satellite geospatial earth ocean',
  },
  {
    slug: 'rl',
    name: 'RL',
    shortName: 'RL',
    tagline: 'Offline reinforcement learning, reward models, and decision environments',
    ringFrom: '#f97316',
    ringTo: '#eab308',
    coverAccent: '#c2410c',
    coverSecondary: '#7c2d12',
    defaultModality: 'tabular',
    searchQuery: 'reinforcement learning offline rl reward policy',
  },
  {
    slug: 'social-policy',
    name: 'Social & Policy',
    shortName: 'Social',
    tagline: 'Demographics, census, public policy, elections, and social science',
    ringFrom: '#6366f1',
    ringTo: '#ec4899',
    coverAccent: '#4f46e5',
    coverSecondary: '#312e81',
    defaultModality: 'tabular',
    searchQuery: 'social science policy census government survey democracy',
  },
];

export const DOMAIN_MAP = new Map<DomainSlug, DomainInfo>(DOMAINS.map((d) => [d.slug, d]));

export const SOURCE_META: Record<
  DatasetSource,
  { name: string; shortName: string; description: string; color: string; website: string }
> = {
  huggingface: {
    name: 'Hugging Face Hub',
    shortName: 'Hugging Face',
    description: 'ML corpora, LLM datasets, multimodal benchmarks, and live parquet previews',
    color: '#f59e0b',
    website: 'https://huggingface.co/datasets',
  },
  kaggle: {
    name: 'Kaggle',
    shortName: 'Kaggle',
    description: 'Community ML competitions, tabular benchmarks, NLP corpora, and vision packs',
    color: '#06b6d4',
    website: 'https://www.kaggle.com/datasets',
  },
  openml: {
    name: 'OpenML',
    shortName: 'OpenML',
    description: 'Curated tabular machine learning benchmarks with exact row and feature schemas',
    color: '#0ea5e9',
    website: 'https://www.openml.org',
  },
  uci: {
    name: 'UCI ML Repository',
    shortName: 'UCI ML',
    description: 'Classic and modern academic machine learning benchmarks with feature metadata',
    color: '#2563eb',
    website: 'https://archive.ics.uci.edu',
  },
  zenodo: {
    name: 'Zenodo',
    shortName: 'Zenodo',
    description: 'CERN-hosted open scientific datasets with mintable DOIs and verified archives',
    color: '#3b82f6',
    website: 'https://zenodo.org',
  },
  dataverse: {
    name: 'Harvard Dataverse',
    shortName: 'Dataverse',
    description: 'Academic, medical, policy, and economics replication datasets with DOIs',
    color: '#e11d48',
    website: 'https://dataverse.harvard.edu',
  },
  figshare: {
    name: 'Figshare',
    shortName: 'Figshare',
    description:
      'Multidisciplinary open research datasets across life, physical, and social sciences',
    color: '#ec4899',
    website: 'https://figshare.com',
  },
  dryad: {
    name: 'Dryad',
    shortName: 'Dryad',
    description: 'Curated CC0 open-science biology, ecology, and clinical research datasets',
    color: '#10b981',
    website: 'https://datadryad.org',
  },
  datacite: {
    name: 'DataCite Commons',
    shortName: 'DataCite',
    description:
      'Global DOI registry spanning university, laboratory, and national research repositories',
    color: '#8b5cf6',
    website: 'https://commons.datacite.org',
  },
  openalex: {
    name: 'OpenAlex Datasets',
    shortName: 'OpenAlex',
    description: 'Citation-indexed scholarly datasets across the global research graph',
    color: '#6366f1',
    website: 'https://openalex.org',
  },
  osf: {
    name: 'OSF (Open Science)',
    shortName: 'OSF',
    description: 'Open Science Framework behavioral, neuroscience, psychology, and lab datasets',
    color: '#0284c7',
    website: 'https://osf.io',
  },
  openneuro: {
    name: 'OpenNeuro',
    shortName: 'OpenNeuro',
    description: 'Open BIDS MRI, fMRI, EEG, MEG, and intracranial neuroimaging datasets',
    color: '#d946ef',
    website: 'https://openneuro.org',
  },
  nasa: {
    name: 'NASA Earthdata',
    shortName: 'NASA Earthdata',
    description: 'Satellite imagery, climate reanalysis, oceanography, and Earth observation data',
    color: '#ef4444',
    website: 'https://search.earthdata.nasa.gov',
  },
  datagov: {
    name: 'Data.gov (US)',
    shortName: 'Data.gov',
    description:
      'US federal, state, and municipal open government, health, climate, and finance data',
    color: '#14b8a6',
    website: 'https://catalog.data.gov',
  },
  eudata: {
    name: 'European Data Portal',
    shortName: 'EU Data',
    description:
      'Official European Union & member-state public sector, energy, and census datasets',
    color: '#38bdf8',
    website: 'https://data.europa.eu',
  },
  hdx: {
    name: 'UN HDX (Humanitarian)',
    shortName: 'UN HDX',
    description:
      'UN OCHA global crisis, health, population, food security, and geospatial datasets',
    color: '#22c55e',
    website: 'https://data.humdata.org',
  },
  opencanada: {
    name: 'Open Canada',
    shortName: 'Open Canada',
    description: 'Government of Canada open statistics, environment, health, and civic datasets',
    color: '#f43f5e',
    website: 'https://open.canada.ca',
  },
};

export function formatCompactNumber(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '0';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function formatRelativeDate(iso: string | undefined): string {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000);
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return '1d';
  if (diffDays < 30) return `${diffDays}d`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo`;
  return `${new Date(ts).getFullYear()}`;
}
