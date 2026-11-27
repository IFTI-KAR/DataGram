import { describe, expect, it } from 'vitest';
import type { Dataset } from '../types/dataset';
import {
  CITATION_FORMATS,
  formatBulkCitations,
  formatCitation,
  formatInTextCitation,
} from '../utils/citations';

const mockDataset: Dataset = {
  id: 'zenodo--24597496',
  source: 'zenodo',
  sourceId: '24597496',
  title: 'Clinical QA Evaluation Benchmark',
  description: 'Curated medical QA benchmark.',
  authors: ['Alice Smith', 'Bob Chen'],
  publisher: 'Zenodo (CERN)',
  publishedAt: '2025-06-01T00:00:00.000Z',
  updatedAt: '2025-06-01T00:00:00.000Z',
  year: 2025,
  url: 'https://zenodo.org/records/24597496',
  doi: '10.5281/zenodo.24597496',
  license: 'CC-BY-4.0',
  commercialFriendly: true,
  modality: 'text',
  modalities: ['text'],
  domain: 'medical-bio',
  domains: ['medical-bio'],
  tasks: ['QA'],
  languages: ['en'],
  tags: ['clinical'],
  formats: ['parquet'],
  sizeBytes: 5_000_000,
  sizeLabel: '4.8 MB',
  sizeBracket: 'under-10mb',
  numRows: 12_000,
  numFeatures: 6,
  numClasses: null,
  downloads: 320,
  likes: 12,
  citations: 4,
  popularityScore: 52,
  hasLivePreview: true,
};

describe('9-format dataset citation formatter', () => {
  it('supports all 9 required bibliography formats', () => {
    expect(CITATION_FORMATS).toHaveLength(9);
    for (const fmt of CITATION_FORMATS) {
      const output = formatCitation(mockDataset, fmt.id, 1);
      expect(output.length).toBeGreaterThan(20);
      expect(output).toContain('Clinical QA Evaluation Benchmark');
    }
  });

  it('produces valid BibTeX (@dataset when DOI exists, @misc otherwise), RIS, and CSL-JSON', () => {
    const bibDoi = formatCitation(mockDataset, 'bibtex');
    expect(bibDoi).toMatch(/^@dataset\{/);
    expect(bibDoi).toContain('doi          = {10.5281/zenodo.24597496}');

    const bibNoDoi = formatCitation({ ...mockDataset, doi: undefined }, 'bibtex');
    expect(bibNoDoi).toMatch(/^@misc\{/);

    const ris = formatCitation(mockDataset, 'ris');
    expect(ris).toContain('TY  - DATA');
    expect(ris).toContain('DO  - 10.5281/zenodo.24597496');
    expect(ris).toContain('ER  - ');

    const csl = JSON.parse(formatCitation(mockDataset, 'csl-json'));
    expect(csl.type).toBe('dataset');
    expect(csl.DOI).toBe('10.5281/zenodo.24597496');
  });

  it('formats in-text citations and bulk CSL-JSON arrays cleanly', () => {
    expect(formatInTextCitation(mockDataset, 'apa')).toBe('(Smith & Chen, 2025)');
    expect(formatInTextCitation(mockDataset, 'ieee', 3)).toBe('[3]');
    expect(formatInTextCitation(mockDataset, 'bibtex')).toMatch(/^\\cite\{/);

    const bulkJson = JSON.parse(formatBulkCitations([mockDataset, mockDataset], 'csl-json'));
    expect(Array.isArray(bulkJson)).toBe(true);
    expect(bulkJson).toHaveLength(2);
  });
});
