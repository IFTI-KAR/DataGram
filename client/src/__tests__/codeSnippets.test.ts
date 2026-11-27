import { describe, expect, it } from 'vitest';
import type { Dataset } from '../types/dataset';
import { generateCodeSnippets } from '../utils/codeSnippets';

const hfDataset: Dataset = {
  id: 'hf--rajpurkar~squad',
  source: 'huggingface',
  sourceId: 'rajpurkar/squad',
  title: 'SQuAD',
  description: 'QA dataset',
  authors: ['rajpurkar'],
  publisher: 'Hugging Face Hub',
  publishedAt: '2020-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  year: 2025,
  url: 'https://huggingface.co/datasets/rajpurkar/squad',
  license: 'CC-BY-SA-4.0',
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
  numRows: 87_599,
  numFeatures: null,
  numClasses: null,
  downloads: 1000,
  likes: 10,
  citations: 0,
  popularityScore: 50,
  hasLivePreview: true,
};

const openmlDataset: Dataset = {
  ...hfDataset,
  id: 'openml--61',
  source: 'openml',
  sourceId: '61',
  title: 'iris',
  publisher: 'OpenML',
  url: 'https://www.openml.org/d/61',
  downloadUrl: 'https://www.openml.org/data/v1/download/61/iris.parquet',
  formats: ['parquet'],
};

describe('Code loader snippet generator', () => {
  it('generates all 6 loaders tailored for Hugging Face datasets', () => {
    const snippets = generateCodeSnippets(hfDataset, {
      datasetId: hfDataset.id,
      source: 'huggingface',
      available: true,
      previewType: 'rows',
      splits: [{ config: 'plain_text', name: 'train', numRows: 87599 }],
      activeConfig: 'plain_text',
      activeSplit: 'train',
      columns: [
        { name: 'context', type: 'string' },
        { name: 'question', type: 'string' },
      ],
      rows: [],
      files: [],
      totalSizeBytes: null,
      totalRows: 87599,
    });

    expect(snippets.map((s) => s.id)).toEqual([
      'hf',
      'pandas',
      'polars',
      'pytorch',
      'duckdb',
      'cli',
    ]);
    expect(snippets.find((s) => s.id === 'hf')?.code).toContain(
      'load_dataset("rajpurkar/squad", "plain_text", split="train")'
    );
    expect(snippets.find((s) => s.id === 'polars')?.code).toContain(
      'hf://datasets/rajpurkar/squad/**/*.parquet'
    );
    expect(snippets.find((s) => s.id === 'pytorch')?.code).toContain('DataLoader');
    expect(snippets.find((s) => s.id === 'duckdb')?.code).toContain('read_parquet');
    expect(snippets.find((s) => s.id === 'cli')?.code).toContain(
      'huggingface-cli download rajpurkar/squad'
    );
  });

  it('tailors Pandas and CLI loaders for OpenML benchmarks', () => {
    const snippets = generateCodeSnippets(openmlDataset);
    expect(snippets.find((s) => s.id === 'pandas')?.code).toContain('fetch_openml(data_id=61');
    expect(snippets.find((s) => s.id === 'cli')?.code).toContain('curl -L');
  });
});
