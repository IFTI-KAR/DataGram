import { DOMAINS } from '../domains.js';
import type { Dataset, DatasetModality, DatasetSource, DomainSlug, SizeBracket } from '../types.js';

const SOURCE_PREFIX: Record<DatasetSource, string> = {
  huggingface: 'hf',
  kaggle: 'kaggle',
  openml: 'openml',
  uci: 'uci',
  zenodo: 'zenodo',
  dataverse: 'dataverse',
  figshare: 'figshare',
  dryad: 'dryad',
  datacite: 'datacite',
  openalex: 'openalex',
  osf: 'osf',
  openneuro: 'openneuro',
  nasa: 'nasa',
  datagov: 'datagov',
  eudata: 'eudata',
  hdx: 'hdx',
  opencanada: 'opencanada',
};

const PREFIX_TO_SOURCE: Record<string, DatasetSource> = Object.fromEntries(
  Object.entries(SOURCE_PREFIX).map(([src, prefix]) => [prefix, src as DatasetSource])
);

export function encodeDatasetId(source: DatasetSource, sourceId: string): string {
  const prefix = SOURCE_PREFIX[source];
  const safe = sourceId.replace(/~/g, '%7E').replace(/\//g, '~');
  return `${prefix}--${safe}`;
}

export function decodeDatasetId(id: string): { source: DatasetSource; sourceId: string } | null {
  const sepIndex = id.indexOf('--');
  if (sepIndex === -1) return null;
  const prefix = id.slice(0, sepIndex);
  const source = PREFIX_TO_SOURCE[prefix];
  if (!source) return null;
  const raw = id.slice(sepIndex + 2);
  if (!raw) return null;
  const sourceId = raw.replace(/~/g, '/').replace(/%7E/gi, '~');
  return { source, sourceId };
}

export function stripHtml(input: string | null | undefined): string {
  if (!input) return '';
  return input
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&hellip;/gi, '…')
    .replace(/&ge;/gi, '≥')
    .replace(/&le;/gi, '≤')
    .replace(/&times;/gi, '×')
    .replace(/&plusmn;/gi, '±')
    .replace(/&deg;/gi, '°')
    .replace(/&mu;/gi, 'μ')
    .replace(/&lsquo;|&rsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function truncateText(text: string, maxLen = 420): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export interface NormalizedLicense {
  license: string;
  commercialFriendly: boolean;
  licenseUrl?: string;
}

export function normalizeLicense(raw: string | null | undefined, url?: string): NormalizedLicense {
  const val = (raw ?? '').trim();
  if (!val) {
    return { license: 'Unknown', commercialFriendly: false, licenseUrl: url };
  }

  const lower = val.toLowerCase().replace(/\s+/g, '-');

  if (
    lower.includes('cc0') ||
    lower.includes('cc-zero') ||
    lower.includes('public-domain') ||
    lower === 'public' ||
    lower === 'pddl' ||
    lower === 'unlicense'
  ) {
    return {
      license: lower.includes('cc0') || lower.includes('cc-zero') ? 'CC0-1.0' : 'Public Domain',
      commercialFriendly: true,
      licenseUrl: url ?? 'https://creativecommons.org/publicdomain/zero/1.0/',
    };
  }
  if (lower === 'mit' || lower.includes('mit-license')) {
    return {
      license: 'MIT',
      commercialFriendly: true,
      licenseUrl: url ?? 'https://opensource.org/licenses/MIT',
    };
  }
  if (lower.includes('apache-2') || lower === 'apache-2.0' || lower === 'apache') {
    return {
      license: 'Apache-2.0',
      commercialFriendly: true,
      licenseUrl: url ?? 'https://www.apache.org/licenses/LICENSE-2.0',
    };
  }
  if (lower.includes('bsd-3') || lower.includes('bsd-2') || lower === 'bsd') {
    return {
      license: lower.includes('bsd-2') ? 'BSD-2-Clause' : 'BSD-3-Clause',
      commercialFriendly: true,
      licenseUrl: url,
    };
  }
  if (lower.includes('cdla-permissive') || lower.includes('odc-by') || lower.includes('odbl')) {
    return {
      license: val.toUpperCase(),
      commercialFriendly: true,
      licenseUrl: url,
    };
  }
  if (lower.includes('cc-by') && !lower.includes('nc')) {
    const isSa = lower.includes('sa');
    const isNd = lower.includes('nd');
    const label = isSa ? 'CC-BY-SA-4.0' : isNd ? 'CC-BY-ND-4.0' : 'CC-BY-4.0';
    return {
      license: label,
      commercialFriendly: !isNd,
      licenseUrl: url ?? 'https://creativecommons.org/licenses/by/4.0/',
    };
  }
  if (
    lower.includes('cc-by-nc') ||
    lower.includes('non-commercial') ||
    lower.includes('noncommercial')
  ) {
    return {
      license: lower.includes('sa') ? 'CC-BY-NC-SA-4.0' : 'CC-BY-NC-4.0',
      commercialFriendly: false,
      licenseUrl: url,
    };
  }
  if (lower.includes('gpl') || lower.includes('lgpl') || lower.includes('agpl')) {
    return {
      license: val.toUpperCase().replace(/_/g, '-'),
      commercialFriendly: false,
      licenseUrl: url,
    };
  }
  if (
    lower === 'us-pd' ||
    lower.includes('us-gov') ||
    lower.includes('usa-public') ||
    lower.includes('open-government-licence') ||
    lower.includes('open-government-license') ||
    lower.includes('ca-ogl') ||
    lower.includes('uk-ogl')
  ) {
    return {
      license:
        lower.includes('canada') || lower.includes('ca-ogl') ? 'OGL-Canada' : 'Public Domain',
      commercialFriendly: true,
      licenseUrl: url,
    };
  }

  return {
    license: val.length > 36 ? `${val.slice(0, 33)}…` : val,
    commercialFriendly: false,
    licenseUrl: url,
  };
}

export function formatBytes(bytes: number | null | undefined): string | null {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return null;
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 100 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

export function computeSizeBracket(bytes: number | null | undefined): SizeBracket | null {
  if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return null;
  const MB = 1024 * 1024;
  const GB = 1024 * MB;
  if (bytes < 10 * MB) return 'under-10mb';
  if (bytes < GB) return '10mb-1gb';
  if (bytes < 100 * GB) return '1gb-100gb';
  return 'over-100gb';
}

export function parseHfSizeCategory(tags: string[]): { rows: number | null; label: string | null } {
  const tag = tags.find((t) => t.startsWith('size_categories:'));
  if (!tag) return { rows: null, label: null };
  const val = tag.replace('size_categories:', '');
  const mapping: Record<string, { rows: number; label: string }> = {
    'n<1K': { rows: 500, label: '<1K rows' },
    '1K<n<10K': { rows: 5_000, label: '1K–10K rows' },
    '10K<n<100K': { rows: 50_000, label: '10K–100K rows' },
    '100K<n<1M': { rows: 500_000, label: '100K–1M rows' },
    '1M<n<10M': { rows: 5_000_000, label: '1M–10M rows' },
    '10M<n<100M': { rows: 50_000_000, label: '10M–100M rows' },
    '100M<n<1B': { rows: 500_000_000, label: '100M–1B rows' },
    '1B<n<10B': { rows: 5_000_000_000, label: '1B–10B rows' },
    'n>1T': { rows: 1_000_000_000_000, label: '>1T rows' },
  };
  return mapping[val] ?? { rows: null, label: val };
}

export function reconstructOpenAlexAbstract(
  invertedIndex: Record<string, number[]> | null | undefined
): string {
  if (!invertedIndex || typeof invertedIndex !== 'object') return '';
  const pairs: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      pairs.push([pos, word]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  return pairs
    .map(([, word]) => word)
    .join(' ')
    .trim();
}

const TASK_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Classification', regex: /\b(classif|categoriz|sentiment|topic label)/i },
  { label: 'QA', regex: /\b(question[- ]answering|\bqa\b|squad|trivia|reading comprehension)/i },
  {
    label: 'Generation',
    regex: /\b(generation|instruct|dialogue|chat|synthesis|text-to-|summariz)/i,
  },
  {
    label: 'Detection',
    regex: /\b(object detection|anomaly detection|fraud detection|bounding box)/i,
  },
  { label: 'Translation', regex: /\b(translation|parallel corpus|bilingual|multilingual align)/i },
  { label: 'Forecasting', regex: /\b(forecast|time[- ]series|prediction|prognos)/i },
  { label: 'Segmentation', regex: /\b(segmentation|mask|pixel[- ]level)/i },
  { label: 'Regression', regex: /\b(regression|continuous target|price estimation)/i },
  { label: 'Retrieval', regex: /\b(retrieval|ranking|search|rerank|\brag\b|embedding)/i },
  { label: 'ASR', regex: /\b(speech recognition|\basr\b|transcrip)/i },
  {
    label: 'Code Generation',
    regex: /\b(code generation|program synthesis|bug fix|swe-bench|humaneval)/i,
  },
  {
    label: 'Control & RL',
    regex: /\b(reinforcement learning|offline rl|trajectory|manipulation|control)/i,
  },
];

export function classifyDataset(params: {
  title: string;
  description: string;
  tags?: string[];
  formats?: string[];
  source: DatasetSource;
}): {
  modality: DatasetModality;
  modalities: DatasetModality[];
  domain: DomainSlug;
  domains: DomainSlug[];
  tasks: string[];
} {
  const tags = params.tags ?? [];
  const formats = (params.formats ?? []).map((f) => f.toLowerCase());
  const haystack =
    `${params.title} ${params.description} ${tags.join(' ')} ${formats.join(' ')}`.toLowerCase();

  // Modalities
  const modalities = new Set<DatasetModality>();
  for (const tag of tags) {
    const t = tag.toLowerCase();
    if (t === 'modality:text') modalities.add('text');
    if (t === 'modality:image') modalities.add('image');
    if (t === 'modality:video' || t === 'modality:3d') modalities.add('video');
    if (t === 'modality:audio') modalities.add('audio');
    if (t === 'modality:tabular' || t === 'modality:timeseries') modalities.add('tabular');
    if (t === 'modality:geospatial') modalities.add('image');
  }

  if (/\b(multimodal|vision-language|image-text|vqa|audio-visual|captioning)\b/i.test(haystack)) {
    modalities.add('multimodal');
  }
  if (/\b(video|3d|point cloud|mesh|lidar|mp4|motion capture)\b/i.test(haystack)) {
    modalities.add('video');
  }
  if (/\b(audio|speech|voice|asr|tts|music|acoustic|wav|flac|mp3)\b/i.test(haystack)) {
    modalities.add('audio');
  }
  if (
    /\b(image|vision|photo|mri|xray|x-ray|radiology|microscopy|satellite|png|jpg|jpeg|imagefolder|coco)\b/i.test(
      haystack
    )
  ) {
    modalities.add('image');
  }
  if (
    /\b(graph|knowledge graph|network topology|citation network|molecular graph|gnn|nodes and edges)\b/i.test(
      haystack
    )
  ) {
    modalities.add('graph');
  }
  if (
    /\b(nlp|llm|text|corpus|dialogue|instruction|question answering|code|programming|translation|sentiment|markdown|jsonl)\b/i.test(
      haystack
    )
  ) {
    modalities.add('text');
  }
  if (
    params.source === 'openml' ||
    formats.some((f) =>
      ['csv', 'tsv', 'arff', 'xlsx', 'xls', 'parquet', 'stata', 'spss'].includes(f)
    ) ||
    /\b(tabular|spreadsheet|census|survey|regression|time series|clinical trial|financial|budget)\b/i.test(
      haystack
    )
  ) {
    modalities.add('tabular');
  }

  if (
    modalities.size >= 2 &&
    (modalities.has('image') || modalities.has('audio') || modalities.has('video')) &&
    modalities.has('text')
  ) {
    modalities.add('multimodal');
  }

  if (modalities.size === 0) {
    modalities.add(params.source === 'huggingface' ? 'text' : 'tabular');
  }

  const modalityList = Array.from(modalities);
  const primaryModality: DatasetModality = modalities.has('multimodal')
    ? 'multimodal'
    : modalityList[0];

  // Domains scoring
  const domainScores: Array<{ slug: DomainSlug; score: number }> = [];
  for (const domain of DOMAINS) {
    let score = 0;
    for (const kw of domain.keywords) {
      if (haystack.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (domain.defaultModality === primaryModality) {
      score += 1;
    }
    if (score > 0) {
      domainScores.push({ slug: domain.slug, score });
    }
  }
  domainScores.sort((a, b) => b.score - a.score);

  let domains = domainScores.slice(0, 3).map((d) => d.slug);
  if (domains.length === 0) {
    if (params.source === 'openml') domains = ['tabular-ml'];
    else if (params.source === 'dryad') domains = ['medical-bio'];
    else if (params.source === 'datagov' || params.source === 'dataverse')
      domains = ['social-policy'];
    else domains = ['llm-nlp'];
  }

  // Tasks
  const tasks = new Set<string>();
  for (const tag of tags) {
    if (tag.startsWith('task_categories:')) {
      const clean = tag
        .replace('task_categories:', '')
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      if (clean) tasks.add(clean);
    }
  }
  for (const { label, regex } of TASK_PATTERNS) {
    if (regex.test(haystack)) {
      tasks.add(label);
    }
  }
  if (tasks.size === 0) {
    tasks.add(params.source === 'openml' ? 'Classification' : 'Research');
  }

  return {
    modality: primaryModality,
    modalities: modalityList,
    domain: domains[0],
    domains,
    tasks: Array.from(tasks).slice(0, 5),
  };
}

export function extractYear(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const match = dateStr.match(/\b(19\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

export function computePopularityScore(
  d: Pick<Dataset, 'downloads' | 'likes' | 'citations' | 'year' | 'hasLivePreview'>
): number {
  const dlScore = Math.log10(Math.max(1, d.downloads) + 1) * 18;
  const likeScore = Math.log10(Math.max(1, d.likes) + 1) * 22;
  const citeScore = Math.log10(Math.max(1, d.citations) + 1) * 26;
  const recencyBoost = d.year && d.year >= 2024 ? 12 : d.year && d.year >= 2021 ? 6 : 0;
  const previewBoost = d.hasLivePreview ? 8 : 0;
  return Math.round((dlScore + likeScore + citeScore + recencyBoost + previewBoost) * 10) / 10;
}

export function dedupeDatasets(datasets: Dataset[]): Dataset[] {
  const seenIds = new Set<string>();
  const seenDois = new Set<string>();
  const seenTitles = new Set<string>();
  const result: Dataset[] = [];

  for (const ds of datasets) {
    const normTitle = ds.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    const normDoi = ds.doi
      ? ds.doi
          .toLowerCase()
          .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
          .trim()
      : null;

    if (seenIds.has(ds.id)) continue;
    if (normDoi && seenDois.has(normDoi)) continue;
    if (normTitle.length > 10 && seenTitles.has(`${ds.source}:${normTitle}`)) continue;

    seenIds.add(ds.id);
    if (normDoi) seenDois.add(normDoi);
    if (normTitle.length > 10) seenTitles.add(`${ds.source}:${normTitle}`);
    result.push(ds);
  }

  return result;
}
