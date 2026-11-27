import { describe, expect, it } from 'vitest';
import {
  buildDatasetJsonLd,
  buildLlmsTxt,
  buildOpenSearchXml,
  buildRobotsTxt,
  buildRssFeedXml,
  buildSitemapXml,
} from '../services/seo.js';
import type { Dataset } from '../types.js';

const sampleDataset: Dataset = {
  id: 'hf--rajpurkar~squad',
  source: 'huggingface',
  sourceId: 'rajpurkar/squad',
  title: 'SQuAD v1.1',
  description: 'Stanford Question Answering Dataset containing 100k+ QA pairs.',
  authors: ['Pranav Rajpurkar'],
  publisher: 'Hugging Face Hub',
  publishedAt: '2020-01-01T00:00:00.000Z',
  updatedAt: '2026-01-15T00:00:00.000Z',
  year: 2026,
  url: 'https://huggingface.co/datasets/rajpurkar/squad',
  downloadUrl: 'https://huggingface.co/datasets/rajpurkar/squad/tree/main',
  doi: '10.48550/arXiv.1606.05250',
  license: 'CC-BY-SA-4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  commercialFriendly: true,
  modality: 'text',
  modalities: ['text'],
  domain: 'llm-nlp',
  domains: ['llm-nlp'],
  tasks: ['QA'],
  languages: ['en'],
  tags: ['qa', 'nlp'],
  formats: ['parquet'],
  sizeBytes: 35_000_000,
  sizeLabel: '33.4 MB',
  sizeBracket: '10mb-1gb',
  numRows: 98_169,
  numFeatures: 5,
  numClasses: null,
  downloads: 500_000,
  likes: 900,
  citations: 12_000,
  popularityScore: 95,
  hasLivePreview: true,
  columns: [
    { name: 'context', type: 'string' },
    { name: 'question', type: 'string' },
  ],
  files: [
    {
      name: 'train.parquet',
      sizeBytes: 14_000_000,
      format: 'parquet',
      downloadUrl: 'https://huggingface.co/datasets/rajpurkar/squad/resolve/main/train.parquet',
    },
  ],
};

describe('SEO & Google Dataset Search generators', () => {
  it('builds valid schema.org/Dataset JSON-LD with creator, license, variableMeasured, and distribution', () => {
    const jsonLd = buildDatasetJsonLd(sampleDataset, 'https://datagram.app');
    expect(jsonLd['@context']).toBe('https://schema.org/');
    expect(jsonLd['@type']).toBe('Dataset');
    expect(jsonLd.name).toBe('SQuAD v1.1');
    expect(jsonLd.url).toBe('https://datagram.app/dataset/hf--rajpurkar~squad');
    expect(jsonLd.identifier).toBe('https://doi.org/10.48550/arXiv.1606.05250');
    expect(jsonLd.isAccessibleForFree).toBe(true);
    expect(Array.isArray(jsonLd.distribution)).toBe(true);
    expect(Array.isArray(jsonLd.variableMeasured)).toBe(true);
  });

  it('builds valid sitemap.xml, feed.xml, robots.txt, llms.txt, and opensearch.xml', () => {
    const sitemap = buildSitemapXml([sampleDataset], 'https://datagram.app');
    expect(sitemap).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(sitemap).toContain('https://datagram.app/dataset/hf--rajpurkar~squad');
    expect(sitemap).toContain('https://datagram.app/domain/llm-nlp');

    const rss = buildRssFeedXml([sampleDataset], 'https://datagram.app');
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain('<title>SQuAD v1.1</title>');

    const robots = buildRobotsTxt('https://datagram.app');
    expect(robots).toContain('Sitemap: https://datagram.app/sitemap.xml');

    const llms = buildLlmsTxt('https://datagram.app');
    expect(llms).toContain('# Datagram');
    expect(llms).toContain('https://datagram.app/api/feed');

    const opensearch = buildOpenSearchXml('https://datagram.app');
    expect(opensearch).toContain('<OpenSearchDescription');
    expect(opensearch).toContain('https://datagram.app/search?q={searchTerms}');
  });
});
