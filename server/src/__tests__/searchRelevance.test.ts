import { describe, expect, it } from 'vitest';
import type { Dataset } from '../types.js';
import { filterAndRankByRelevance, parseSearchQuery } from '../utils/searchRelevance.js';

function makeDataset(overrides: Partial<Dataset>): Dataset {
  return {
    id: 'test--1',
    source: 'huggingface',
    sourceId: 'org/sample',
    title: 'Sample Dataset',
    description: 'Sample description',
    authors: ['Author'],
    publisher: 'Hugging Face Hub',
    publishedAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    year: 2025,
    url: 'https://example.com',
    license: 'CC-BY-4.0',
    commercialFriendly: true,
    modality: 'text',
    modalities: ['text'],
    domain: 'llm-nlp',
    domains: ['llm-nlp'],
    tasks: ['QA'],
    languages: ['en'],
    tags: [],
    formats: ['parquet'],
    sizeBytes: null,
    sizeLabel: null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 100,
    likes: 5,
    citations: 0,
    popularityScore: 50,
    hasLivePreview: true,
    ...overrides,
  };
}

describe('Multi-word search relevance ranking', () => {
  it('separates distinctive anchor tokens from generic modifiers', () => {
    const parsed = parseSearchQuery('NCTB english version');
    expect(parsed.anchorTokens).toEqual(['nctb']);
    expect(parsed.modifierTokens).toEqual(['english', 'version']);
    expect(parsed.anchorQuery).toBe('nctb');
  });

  it('ranks true NCTB English datasets at the top and filters out unrelated distractors', () => {
    const candidates: Dataset[] = [
      makeDataset({
        id: 'openml--1',
        source: 'openml',
        sourceId: '1',
        title: 'BNG(bridges_version1,nominal,1000000)',
        description: 'OpenML benchmark version 1 with 1,000,000 rows.',
        popularityScore: 95,
      }),
      makeDataset({
        id: 'zenodo--2',
        source: 'zenodo',
        sourceId: '2',
        title: 'Serious board-game "Licenses to kill" (english version)',
        authors: ['Marie Latour'],
        description: 'Board game English version for library courses.',
        popularityScore: 80,
      }),
      makeDataset({
        id: 'zenodo--3',
        source: 'zenodo',
        sourceId: '3',
        title: 'Kanpig Structural Variants Genotyping Benchmark',
        authors: ['English, Adam'],
        description: 'Structural variants >= 50bp on GRCh38.',
        popularityScore: 85,
      }),
      makeDataset({
        id: 'hf--nctb-packs',
        source: 'huggingface',
        sourceId: 'Asifkarim/nctb-curriculum-packs',
        title: 'Asifkarim/nctb-curriculum-packs',
        description:
          'Bangladesh NCTB textbook curriculum packs including English version classes 1-12.',
        languages: ['en', 'bn'],
        popularityScore: 30,
      }),
      makeDataset({
        id: 'openalex--nctb-en',
        source: 'openalex',
        sourceId: 'W123',
        title: 'NCTB-SchoolText-EN: A Curriculum-Aligned English Text Corpus',
        description: 'Official English-Medium School Textbooks of Bangladesh (Classes 1-10).',
        languages: ['en'],
        popularityScore: 25,
      }),
      makeDataset({
        id: 'hf--nctb-mcq',
        source: 'huggingface',
        sourceId: 'nayemislamzr/NCTB_MCQ',
        title: 'nayemislamzr/NCTB_MCQ',
        description: 'Bangla NCTB MCQ dataset.',
        languages: ['bn'],
        popularityScore: 28,
      }),
    ];

    const ranked = filterAndRankByRelevance(candidates, 'NCTB english version');
    const ids = ranked.map((d) => d.id);

    // Zero unrelated distractors survive
    expect(ids).not.toContain('openml--1');
    expect(ids).not.toContain('zenodo--2');
    expect(ids).not.toContain('zenodo--3');

    // All 3 NCTB datasets appear, with English NCTB datasets ranked above Bangla-only NCTB
    expect(ids).toHaveLength(3);
    expect(ids.slice(0, 2)).toEqual(
      expect.arrayContaining(['hf--nctb-packs', 'openalex--nctb-en'])
    );
    expect(ids[2]).toBe('hf--nctb-mcq');
  });
});
