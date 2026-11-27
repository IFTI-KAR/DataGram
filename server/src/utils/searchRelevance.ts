import type { Dataset } from '../types.js';

const STOP_AND_MODIFIER_WORDS = new Set([
  // Stopwords
  'a',
  'an',
  'the',
  'of',
  'for',
  'in',
  'on',
  'at',
  'to',
  'from',
  'by',
  'with',
  'and',
  'or',
  'as',
  'is',
  'are',
  'be',
  'vs',
  // Generic dataset/version modifiers
  'dataset',
  'datasets',
  'data',
  'corpus',
  'corpora',
  'benchmark',
  'benchmarks',
  'version',
  'ver',
  'edition',
  'release',
  'pack',
  'packs',
  'collection',
  'set',
  'open',
  'public',
  'free',
  'latest',
  'new',
  'full',
  'large',
  'small',
  'mini',
  'sample',
  'official',
  // Language & modality modifiers (kept for boosting, not sole match when anchors exist)
  'english',
  'bangla',
  'bengali',
  'hindi',
  'arabic',
  'chinese',
  'french',
  'spanish',
  'german',
  'japanese',
  'korean',
  'russian',
  'multilingual',
  'en',
  'bn',
  'text',
  'image',
  'images',
  'audio',
  'video',
  'tabular',
  'multimodal',
  'json',
  'csv',
  'parquet',
  'ai',
  'ml',
  'nlp',
  'llm',
]);

const LANGUAGE_ALIASES: Record<string, string[]> = {
  english: ['en', 'eng', 'english'],
  bangla: ['bn', 'ben', 'bangla', 'bengali'],
  bengali: ['bn', 'ben', 'bangla', 'bengali'],
  hindi: ['hi', 'hin', 'hindi'],
  arabic: ['ar', 'ara', 'arabic'],
  chinese: ['zh', 'zho', 'chinese', 'mandarin'],
  french: ['fr', 'fra', 'french'],
  spanish: ['es', 'spa', 'spanish'],
  german: ['de', 'deu', 'german'],
  japanese: ['ja', 'jpn', 'japanese'],
  korean: ['ko', 'kor', 'korean'],
  russian: ['ru', 'rus', 'russian'],
};

export interface ParsedSearchQuery {
  raw: string;
  normalized: string;
  allTokens: string[];
  anchorTokens: string[];
  modifierTokens: string[];
  /** Best compact query string for strict upstream APIs (e.g. Hugging Face, OpenAlex) */
  anchorQuery: string;
}

export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const raw = rawQuery.trim();
  const normalized = raw.toLowerCase().replace(/\s+/g, ' ');
  const tokens = Array.from(
    new Set(
      normalized
        .split(/[^a-z0-9_+.-]+/i)
        .map((t) => t.replace(/^[._-]+|[._-]+$/g, ''))
        .filter((t) => t.length >= 2)
    )
  );

  const anchorTokens = tokens.filter((t) => !STOP_AND_MODIFIER_WORDS.has(t));
  const modifierTokens = tokens.filter((t) => STOP_AND_MODIFIER_WORDS.has(t));

  // If every word was a modifier (e.g. user literally searched "english audio"), treat all tokens as anchors
  const effectiveAnchors = anchorTokens.length > 0 ? anchorTokens : tokens;
  const anchorQuery = effectiveAnchors.slice(0, 3).join(' ') || normalized;

  return {
    raw,
    normalized,
    allTokens: tokens,
    anchorTokens: effectiveAnchors,
    modifierTokens: anchorTokens.length > 0 ? modifierTokens : [],
    anchorQuery,
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWordMatch(haystack: string, token: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(token)}([^a-z0-9]|$)`, 'i');
  return re.test(haystack);
}

export interface RelevanceResult {
  score: number;
  anchorHits: number;
  modifierHits: number;
}

export function scoreDatasetRelevance(
  dataset: Dataset,
  parsed: ParsedSearchQuery
): RelevanceResult {
  if (parsed.allTokens.length === 0) {
    return { score: 0, anchorHits: 0, modifierHits: 0 };
  }

  const title = dataset.title.toLowerCase();
  const sourceId = dataset.sourceId.toLowerCase();
  const titleAndId = `${title} ${sourceId}`;
  const desc = `${dataset.description} ${dataset.readme ?? ''}`.toLowerCase();
  const tagsAndTasks = `${dataset.tags.join(' ')} ${dataset.tasks.join(' ')}`.toLowerCase();
  const langs = dataset.languages.map((l) => l.toLowerCase());

  let score = 0;
  let anchorHits = 0;
  let modifierHits = 0;

  // Full phrase bonus
  if (parsed.normalized.length >= 3) {
    if (titleAndId.includes(parsed.normalized)) score += 120;
    else if (desc.includes(parsed.normalized)) score += 55;
  }

  // Distinctive anchor terms (highest weight)
  for (const tok of parsed.anchorTokens) {
    let matched = false;
    if (hasWordMatch(titleAndId, tok)) {
      score += 65;
      matched = true;
    } else if (titleAndId.includes(tok)) {
      score += 48;
      matched = true;
    }

    if (hasWordMatch(tagsAndTasks, tok)) {
      score += 24;
      matched = true;
    } else if (tagsAndTasks.includes(tok)) {
      score += 14;
      matched = true;
    }

    if (hasWordMatch(desc, tok)) {
      score += 22;
      matched = true;
    } else if (desc.includes(tok)) {
      score += 12;
      matched = true;
    }

    if (matched) anchorHits += 1;
  }

  // Modifier terms (boost relevant matches like "english", "version", "tabular", etc.)
  for (const tok of parsed.modifierTokens) {
    let matched = false;
    const langCodes = LANGUAGE_ALIASES[tok];
    if (langCodes && langs.some((l) => langCodes.some((c) => l === c || l.startsWith(`${c}-`)))) {
      score += 14;
      matched = true;
    }
    if (hasWordMatch(titleAndId, tok)) {
      score += 18;
      matched = true;
    } else if (hasWordMatch(desc, tok) || hasWordMatch(tagsAndTasks, tok)) {
      score += 10;
      matched = true;
    }
    if (matched) modifierHits += 1;
  }

  // Bonus when ALL anchor tokens match
  if (parsed.anchorTokens.length > 0 && anchorHits === parsed.anchorTokens.length) {
    score += 40;
  }

  // Extra bonus when both anchor(s) and modifier(s) match (e.g. NCTB + English)
  if (anchorHits > 0 && modifierHits > 0) {
    score += modifierHits * 16;
  }

  return { score, anchorHits, modifierHits };
}

export function filterAndRankByRelevance(
  items: Dataset[],
  rawQuery: string,
  preserveCustomSort = false
): Dataset[] {
  const parsed = parseSearchQuery(rawQuery);
  if (parsed.allTokens.length === 0) return items;

  const scored = items.map((dataset) => ({
    dataset,
    rel: scoreDatasetRelevance(dataset, parsed),
  }));

  const anyAnchorMatches = scored.some((s) => s.rel.anchorHits > 0);
  const minRequiredAnchors =
    parsed.anchorTokens.length >= 3 ? Math.ceil(parsed.anchorTokens.length * 0.5) : 1;

  let filtered: typeof scored;
  if (anyAnchorMatches) {
    // Prefer items meeting the anchor threshold; fall back to any anchor hit if strict threshold yields 0
    const strict = scored.filter((s) => s.rel.anchorHits >= minRequiredAnchors);
    filtered = strict.length > 0 ? strict : scored.filter((s) => s.rel.anchorHits >= 1);
  } else {
    // No anchor matches in metadata (rare): keep only items with non-trivial content match
    filtered = scored.filter((s) => s.rel.score >= 20);
  }

  if (preserveCustomSort) {
    return filtered.map((s) => s.dataset);
  }

  filtered.sort((a, b) => {
    const scoreA = a.rel.score + Math.min(25, a.dataset.popularityScore * 0.18);
    const scoreB = b.rel.score + Math.min(25, b.dataset.popularityScore * 0.18);
    return scoreB - scoreA;
  });

  return filtered.map((s) => s.dataset);
}
