import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { buildFallbackDiscoveryPlan, rankDiscoveryCandidates } from '../services/discover.js';
import type { Dataset } from '../types.js';

function mockDs(id: string, title: string, description: string): Dataset {
  return {
    id,
    source: 'huggingface',
    sourceId: id,
    title,
    description,
    authors: ['Team'],
    publisher: 'Hugging Face Hub',
    publishedAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    year: 2025,
    url: 'https://example.com',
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
    sizeBytes: null,
    sizeLabel: null,
    sizeBracket: null,
    numRows: null,
    numFeatures: null,
    numClasses: null,
    downloads: 100,
    likes: 10,
    citations: 0,
    popularityScore: 40,
    hasLivePreview: true,
  };
}

describe('AI Dataset Finder discovery planner & route validation', () => {
  it('extracts focused search queries, modality, repo, and commercial intent from natural language', () => {
    const plan = buildFallbackDiscoveryPlan(
      'Find commercial-safe satellite imagery datasets on Hugging Face for flood detection'
    );
    expect(plan.queries.length).toBeGreaterThanOrEqual(1);
    expect(plan.modality).toBe('image');
    expect(plan.source).toBe('huggingface');
    expect(plan.commercialOnly).toBe(true);

    const nctbPlan = buildFallbackDiscoveryPlan('Bangladesh NCTB english version books');
    expect(nctbPlan.queries.some((q) => q.toLowerCase().includes('nctb'))).toBe(true);
  });

  it('preserves high-recall union results across multiple synonym queries', () => {
    const candidates = [
      mockDs('hf--medquad', 'MedQuAD', 'Medical question answering dataset from NIH.'),
      mockDs('hf--pubmedqa', 'PubMedQA', 'Biomedical research question answering corpus.'),
      mockDs('hf--bioasq', 'BioASQ', 'Biomedical semantic indexing and QA benchmark.'),
    ];
    const ranked = rankDiscoveryCandidates(
      candidates,
      ['MedQuAD', 'PubMedQA', 'BioASQ'],
      'Find clinical QA datasets for RAG',
      true
    );
    expect(ranked).toHaveLength(3);
  });

  it('rejects empty discovery questions with HTTP 400', async () => {
    const app = createApp();
    const res = await request(app).post('/api/discover').send({
      question: '   ',
      history: [],
    });
    expect(res.status).toBe(400);
  });
});
