import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { DOMAINS, isDomainSlug } from '../domains.js';
import { getDatasetById, getDatasetPreview, getUnifiedFeed } from '../services/aggregator.js';
import { streamDatasetDiscovery } from '../services/discover.js';
import { isKaggleConfigured } from '../sources/kaggle.js';
import {
  generateDatasetBreakdown,
  generateDatasetComparison,
  getAiProviderSummary,
  streamDatasetChat,
} from '../services/llm.js';
import { buildDatasetJsonLd } from '../services/seo.js';
import type {
  Dataset,
  DatasetModality,
  DatasetSource,
  DomainSlug,
  FeedQuery,
  FeedTab,
  SizeBracket,
  SortOption,
} from '../types.js';
import { cachedFetch } from '../utils/cache.js';

const VALID_SOURCES = new Set<string>([
  'huggingface',
  'kaggle',
  'openml',
  'uci',
  'zenodo',
  'dataverse',
  'figshare',
  'dryad',
  'datacite',
  'openalex',
  'osf',
  'openneuro',
  'nasa',
  'datagov',
  'eudata',
  'hdx',
  'opencanada',
]);

const VALID_MODALITIES = new Set<string>([
  'text',
  'image',
  'video',
  'audio',
  'tabular',
  'multimodal',
  'graph',
]);

const VALID_TABS = new Set<string>([
  'for-you',
  'trending',
  'most-downloaded',
  'latest',
  'following',
]);

const VALID_SORTS = new Set<string>(['top', 'downloads', 'cited', 'latest']);

const VALID_SIZE_BRACKETS = new Set<string>(['under-10mb', '10mb-1gb', '1gb-100gb', 'over-100gb']);

const simplifySchema = z.object({
  datasetId: z.string().min(3),
  level: z.enum(['eli5', 'practitioner', 'researcher']).default('practitioner'),
});

const chatSchema = z.object({
  datasetId: z.string().min(3),
  question: z.string().trim().min(1).max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().transform((v) => v.slice(0, 12_000)),
      })
    )
    .transform((arr) => arr.filter((m) => m.content.trim().length > 0).slice(-16))
    .default([]),
});

const compareSchema = z.object({
  datasetIds: z.array(z.string().min(3)).min(2).max(15),
  focusPrompt: z.string().max(1000).optional(),
});

const discoverSchema = z.object({
  question: z.string().trim().min(1).max(3000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().transform((v) => v.slice(0, 8_000)),
      })
    )
    .transform((arr) => arr.filter((m) => m.content.trim().length > 0).slice(-12))
    .default([]),
});

function getSiteUrl(reqHost?: string, proto?: string): string {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  if (reqHost) return `${proto || 'https'}://${reqHost}`;
  return 'https://datagram.app';
}

export function createApiRouter(): Router {
  const router = Router();

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: Math.max(5, Number(process.env.LLM_RATE_LIMIT_PER_MINUTE) || 24),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many AI toolkit requests. Please wait a moment and try again.' },
  });

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'datagram-api',
      timestamp: new Date().toISOString(),
      ai: getAiProviderSummary(),
      hfAuthenticated: Boolean(process.env.HF_TOKEN?.trim()),
      kaggleEnabled: isKaggleConfigured(),
    });
  });

  router.get('/domains', (_req, res) => {
    res.json({ domains: DOMAINS });
  });

  router.get('/feed', async (req, res) => {
    try {
      const q = req.query;
      const str = (key: string): string | undefined =>
        typeof q[key] === 'string' && q[key].trim() ? q[key].trim() : undefined;
      const num = (key: string): number | undefined => {
        const v = str(key);
        if (!v) return undefined;
        const parsed = Number(v);
        return Number.isFinite(parsed) ? parsed : undefined;
      };

      const rawDomains = str('domains');
      const parsedDomains = rawDomains
        ? (rawDomains.split(',').filter(isDomainSlug) as DomainSlug[])
        : undefined;

      const tabRaw = str('tab');
      const sourceRaw = str('source');
      const domainRaw = str('domain');
      const modalityRaw = str('modality');
      const sortRaw = str('sort');
      const sizeRaw = str('sizeBracket');
      const licenseRaw = str('license');

      const query: FeedQuery = {
        tab: tabRaw && VALID_TABS.has(tabRaw) ? (tabRaw as FeedTab) : 'for-you',
        q: str('q'),
        source: sourceRaw && VALID_SOURCES.has(sourceRaw) ? (sourceRaw as DatasetSource) : 'all',
        domain: domainRaw && isDomainSlug(domainRaw) ? domainRaw : 'all',
        domains: parsedDomains && parsedDomains.length > 0 ? parsedDomains : undefined,
        modality:
          modalityRaw && VALID_MODALITIES.has(modalityRaw)
            ? (modalityRaw as DatasetModality)
            : 'all',
        task: str('task'),
        license:
          licenseRaw && ['commercial', 'mit', 'apache', 'cc-by', 'cc0'].includes(licenseRaw)
            ? (licenseRaw as FeedQuery['license'])
            : 'all',
        sizeBracket: sizeRaw && VALID_SIZE_BRACKETS.has(sizeRaw) ? (sizeRaw as SizeBracket) : 'all',
        minRows: num('minRows'),
        maxRows: num('maxRows'),
        language: str('language'),
        hasLivePreview: str('hasLivePreview') === 'true',
        yearFrom: num('yearFrom'),
        yearTo: num('yearTo'),
        sort: sortRaw && VALID_SORTS.has(sortRaw) ? (sortRaw as SortOption) : undefined,
        cursor: str('cursor'),
        limit: num('limit') ?? 20,
      };

      const feed = await getUnifiedFeed(query);
      res.json(feed);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load dataset feed',
      });
    }
  });

  router.get('/trending', async (_req, res) => {
    try {
      const feed = await getUnifiedFeed({ tab: 'trending', limit: 12 });
      res.json({
        items: feed.items,
        sources: feed.sources,
        generatedAt: feed.generatedAt,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load trending datasets',
      });
    }
  });

  router.get('/datasets/:id', async (req, res) => {
    try {
      const id = decodeURIComponent(req.params.id);
      const dataset = await getDatasetById(id);
      const siteUrl = getSiteUrl(req.get('host'), req.protocol);
      res.json({
        dataset,
        jsonLd: buildDatasetJsonLd(dataset, siteUrl),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Dataset not found';
      res.status(message.includes('Invalid') ? 400 : 404).json({ error: message });
    }
  });

  router.get('/datasets/:id/preview', async (req, res) => {
    try {
      const id = decodeURIComponent(req.params.id);
      const config = typeof req.query.config === 'string' ? req.query.config : undefined;
      const split = typeof req.query.split === 'string' ? req.query.split : undefined;
      const preview = await getDatasetPreview(id, config, split);
      res.json(preview);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to load live dataset preview',
      });
    }
  });

  router.post('/simplify', aiLimiter, async (req, res) => {
    try {
      const parsed = simplifySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid request body', details: parsed.error.flatten() });
        return;
      }

      const { datasetId, level } = parsed.data;
      const result = await cachedFetch(`ai:simplify:${datasetId}:${level}`, 1800, async () => {
        const [dataset, preview] = await Promise.all([
          getDatasetById(datasetId),
          getDatasetPreview(datasetId).catch(() => null),
        ]);
        return generateDatasetBreakdown(dataset, preview, level);
      });

      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate AI breakdown',
      });
    }
  });

  router.post('/chat', aiLimiter, async (req, res) => {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request', details: parsed.error.flatten() });
      return;
    }

    try {
      const { datasetId, question, history } = parsed.data;
      const safeHistory: Array<{ role: 'user' | 'assistant'; content: string }> = history.map(
        (m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content ?? ''),
        })
      );
      const [dataset, preview] = await Promise.all([
        getDatasetById(datasetId),
        getDatasetPreview(datasetId).catch(() => null),
      ]);
      await streamDatasetChat({ res, dataset, preview, history: safeHistory, question });
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Chat stream failed',
        });
      } else {
        res.end();
      }
    }
  });

  router.post('/discover', aiLimiter, async (req, res) => {
    const parsed = discoverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid discovery request', details: parsed.error.flatten() });
      return;
    }

    try {
      const { question, history } = parsed.data;
      const safeHistory: Array<{ role: 'user' | 'assistant'; content: string }> = history.map(
        (m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content ?? ''),
        })
      );
      await streamDatasetDiscovery({ res, question, history: safeHistory });
    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Discovery chat failed',
        });
      } else {
        res.end();
      }
    }
  });

  router.post('/compare', aiLimiter, async (req, res) => {
    const parsed = compareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Provide between 2 and 15 valid datasetIds to compare.',
        details: parsed.error.flatten(),
      });
      return;
    }

    try {
      const { datasetIds, focusPrompt } = parsed.data;
      const settled = await Promise.allSettled(datasetIds.map((id) => getDatasetById(id)));
      const datasets = settled
        .filter((r): r is PromiseFulfilledResult<Dataset> => r.status === 'fulfilled')
        .map((r) => r.value);

      if (datasets.length < 2) {
        res.status(400).json({
          error: 'Could not resolve at least 2 datasets from upstream sources for comparison.',
        });
        return;
      }

      const comparison = await generateDatasetComparison(datasets, focusPrompt);
      res.json(comparison);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Comparison generation failed',
      });
    }
  });

  return router;
}
