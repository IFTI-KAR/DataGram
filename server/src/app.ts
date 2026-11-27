import compression from 'compression';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { createApiRouter } from './routes/api.js';
import { getRecentDatasetsForSeo } from './services/aggregator.js';
import {
  buildLlmsTxt,
  buildOpenSearchXml,
  buildRobotsTxt,
  buildRssFeedXml,
  buildSitemapXml,
} from './services/seo.js';

dotenv.config();

function resolveSiteUrl(req: express.Request): string {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  const host = req.get('host');
  if (host) return `${req.protocol}://${host}`;
  return 'https://datagram.app';
}

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  const corsOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.use(cors(corsOrigins.length > 0 ? { origin: corsOrigins } : undefined));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));

  const globalApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: Math.max(20, Number(process.env.RATE_LIMIT_PER_MINUTE) || 140),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });

  app.use('/api', globalApiLimiter, createApiRouter());

  // SEO & Discovery endpoints
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send(buildRobotsTxt(resolveSiteUrl(req)));
  });

  app.get('/llms.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send(buildLlmsTxt(resolveSiteUrl(req)));
  });

  app.get('/opensearch.xml', (req, res) => {
    res
      .type('application/opensearchdescription+xml; charset=utf-8')
      .send(buildOpenSearchXml(resolveSiteUrl(req)));
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const datasets = await getRecentDatasetsForSeo();
      res
        .type('application/xml; charset=utf-8')
        .send(buildSitemapXml(datasets, resolveSiteUrl(req)));
    } catch {
      res.type('application/xml; charset=utf-8').send(buildSitemapXml([], resolveSiteUrl(req)));
    }
  });

  app.get('/feed.xml', async (req, res) => {
    try {
      const datasets = await getRecentDatasetsForSeo();
      res
        .type('application/rss+xml; charset=utf-8')
        .send(buildRssFeedXml(datasets, resolveSiteUrl(req)));
    } catch {
      res.type('application/rss+xml; charset=utf-8').send(buildRssFeedXml([], resolveSiteUrl(req)));
    }
  });

  // Serve built client static files when running standalone Node production server (not Vercel)
  const clientDist = path.resolve(process.cwd(), 'client/dist');
  if (!process.env.VERCEL && existsSync(clientDist) && process.env.NODE_ENV === 'production') {
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
