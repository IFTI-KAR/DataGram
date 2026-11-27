import { describe, expect, it } from 'vitest';
import type { CompareResponse, Dataset } from '../types/dataset';
import {
  exportComparisonCsv,
  exportComparisonDocxBlob,
  exportComparisonLatex,
  exportComparisonMarkdown,
} from '../utils/exportComparison';

const sampleCompare: CompareResponse = {
  configured: true,
  provider: 'test-llm',
  focusPrompt: 'Fine-tuning a clinical QA model under 5 GB',
  matrix: [
    {
      datasetId: 'hf--medqa',
      title: 'MedQA_Clinical',
      source: 'Hugging Face Hub',
      modalityAndTask: 'text · QA',
      sizeAndSplits: '45 MB · 3 splits',
      schemaFormat: 'PARQUET · 4 cols',
      license: 'MIT (Commercial OK)',
      strengthsAndLimitations: 'Clean splits & permissive license; US exam bias.',
    },
    {
      datasetId: 'zenodo--900',
      title: 'BioClinical, Notes "V2"',
      source: 'Zenodo (CERN)',
      modalityAndTask: 'text · Classification',
      sizeAndSplits: '1.2 GB · 2 splits',
      schemaFormat: 'CSV · 8 cols',
      license: 'CC-BY-4.0 (Commercial OK)',
      strengthsAndLimitations: 'Rich clinical notes; requires de-identification audit.',
    },
  ],
  recommendationSummary: 'Start with MedQA_Clinical for rapid iteration under 5 GB.',
  gapsAndConsiderations: ['Verify patient consent provenance.', 'Check multilingual coverage.'],
  generatedAt: '2026-05-01T12:00:00.000Z',
};

const sampleDatasets: Dataset[] = [
  {
    id: 'hf--medqa',
    source: 'huggingface',
    sourceId: 'medqa',
    title: 'MedQA_Clinical',
    description: 'Medical QA corpus',
    authors: ['Med Team'],
    publisher: 'Hugging Face Hub',
    publishedAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    year: 2025,
    url: 'https://huggingface.co/datasets/medqa',
    license: 'MIT',
    commercialFriendly: true,
    modality: 'text',
    modalities: ['text'],
    domain: 'medical-bio',
    domains: ['medical-bio'],
    tasks: ['QA'],
    languages: ['en'],
    tags: [],
    formats: ['parquet'],
    sizeBytes: 45_000_000,
    sizeLabel: '45 MB',
    sizeBracket: '10mb-1gb',
    numRows: 12_000,
    numFeatures: 4,
    numClasses: null,
    downloads: 10_000,
    likes: 120,
    citations: 50,
    popularityScore: 80,
    hasLivePreview: true,
  },
];

describe('Comparison exporters (.md, .csv, .tex, .docx)', () => {
  it('exports Markdown table with recommendation and citations', () => {
    const md = exportComparisonMarkdown(sampleCompare, sampleDatasets);
    expect(md).toContain('# Datagram Dataset Comparison Report');
    expect(md).toContain('| MedQA_Clinical |');
    expect(md).toContain('## Recommendation Summary');
    expect(md).toContain('## Citations (APA)');
  });

  it('escapes commas and double quotes properly in CSV export', () => {
    const csv = exportComparisonCsv(sampleCompare);
    expect(csv).toContain('Dataset,Source,Modality & Task');
    expect(csv).toContain('"BioClinical, Notes ""V2"""');
  });

  it('escapes LaTeX special characters (&, _) in .tex export', () => {
    const tex = exportComparisonLatex(sampleCompare);
    expect(tex).toContain('\\begin{table*}');
    expect(tex).toContain('MedQA\\_Clinical');
    expect(tex).toContain('Clean splits \\& permissive license');
  });

  it('generates a non-empty binary .docx Blob for Word export', async () => {
    const blob = await exportComparisonDocxBlob(sampleCompare, sampleDatasets);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBeGreaterThan(1000);
  });
});
