import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { buildFallbackDiscoveryPlan } from '../services/discover.js';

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

  it('rejects empty discovery questions with HTTP 400', async () => {
    const app = createApp();
    const res = await request(app).post('/api/discover').send({
      question: '   ',
      history: [],
    });
    expect(res.status).toBe(400);
  });
});
