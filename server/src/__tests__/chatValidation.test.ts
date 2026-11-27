import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';

describe('POST /api/chat validation', () => {
  it('rejects empty questions with HTTP 400', async () => {
    const app = createApp();
    const res = await request(app).post('/api/chat').send({
      datasetId: 'hf--rajpurkar~squad',
      question: '   ',
      history: [],
    });
    expect(res.status).toBe(400);
  });

  it('accepts long multi-turn history (>4000 chars) without returning Invalid chat request', async () => {
    const app = createApp();
    const longReply = 'Detailed markdown table row\n'.repeat(300); // > 8000 chars
    const res = await request(app)
      .post('/api/chat')
      .send({
        datasetId: 'invalid-id-format',
        question: 'subjects in 11-12?',
        history: [
          { role: 'user', content: 'what is used for class 11-12?' },
          { role: 'assistant', content: longReply },
        ],
      });
    // Must pass schema validation (not 400 Invalid chat request); fails later on invalid dataset id lookup (500)
    expect(res.status).not.toBe(400);
  });
});
