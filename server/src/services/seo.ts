import { DOMAINS } from '../domains.js';
import type { Dataset } from '../types.js';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildDatasetJsonLd(dataset: Dataset, siteUrl: string): Record<string, unknown> {
  const base = siteUrl.replace(/\/$/, '');
  const canonicalUrl = `${base}/dataset/${encodeURIComponent(dataset.id)}`;

  const distributions =
    dataset.files && dataset.files.length > 0
      ? dataset.files.slice(0, 10).map((file) => ({
          '@type': 'DataDownload',
          name: file.name,
          encodingFormat: file.mediaType ?? file.format ?? 'application/octet-stream',
          ...(file.downloadUrl ? { contentUrl: file.downloadUrl } : {}),
          ...(file.sizeBytes ? { contentSize: `${file.sizeBytes} B` } : {}),
        }))
      : dataset.downloadUrl
        ? [
            {
              '@type': 'DataDownload',
              encodingFormat: dataset.formats[0] ?? 'application/octet-stream',
              contentUrl: dataset.downloadUrl,
            },
          ]
        : undefined;

  return {
    '@context': 'https://schema.org/',
    '@type': 'Dataset',
    name: dataset.title,
    description: dataset.description,
    url: canonicalUrl,
    sameAs: dataset.url,
    identifier: dataset.doi ? `https://doi.org/${dataset.doi}` : dataset.sourceId,
    isAccessibleForFree: true,
    license: dataset.licenseUrl ?? dataset.license,
    datePublished: dataset.publishedAt,
    dateModified: dataset.updatedAt,
    inLanguage: dataset.languages[0] ?? 'en',
    keywords: Array.from(
      new Set([dataset.modality, dataset.domain, ...dataset.tasks, ...dataset.tags])
    ).slice(0, 15),
    creator: dataset.authors.map((name) => ({
      '@type': 'Organization',
      name,
    })),
    publisher: {
      '@type': 'Organization',
      name: dataset.publisher,
    },
    ...(dataset.columns && dataset.columns.length > 0
      ? {
          variableMeasured: dataset.columns.slice(0, 25).map((col) => ({
            '@type': 'PropertyValue',
            name: col.name,
            description: col.type,
          })),
        }
      : {}),
    ...(distributions ? { distribution: distributions } : {}),
  };
}

export function buildRobotsTxt(siteUrl: string): string {
  const base = siteUrl.replace(/\/$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/chat',
    'Disallow: /api/discover',
    'Disallow: /api/simplify',
    'Disallow: /api/compare',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(datasets: Dataset[], siteUrl: string): string {
  const base = siteUrl.replace(/\/$/, '');
  const now = new Date().toISOString();

  const staticPaths = [
    { loc: `${base}/`, priority: '1.0', changefreq: 'hourly' },
    { loc: `${base}/explore`, priority: '0.9', changefreq: 'hourly' },
    { loc: `${base}/search`, priority: '0.9', changefreq: 'daily' },
    { loc: `${base}/assistant`, priority: '0.85', changefreq: 'weekly' },
    { loc: `${base}/compare`, priority: '0.8', changefreq: 'weekly' },
    { loc: `${base}/domains`, priority: '0.8', changefreq: 'daily' },
  ];

  const domainUrls = DOMAINS.map((d) => ({
    loc: `${base}/domain/${d.slug}`,
    priority: '0.8',
    changefreq: 'daily',
    lastmod: now,
  }));

  const sources = [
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
  ];
  const sourceUrls = sources.map((s) => ({
    loc: `${base}/source/${s}`,
    priority: '0.75',
    changefreq: 'daily',
    lastmod: now,
  }));

  const datasetUrls = datasets.slice(0, 100).map((ds) => ({
    loc: `${base}/dataset/${encodeURIComponent(ds.id)}`,
    priority: '0.7',
    changefreq: 'weekly',
    lastmod: ds.updatedAt || ds.publishedAt || now,
  }));

  const allUrls = [
    ...staticPaths.map((p) => ({ ...p, lastmod: now })),
    ...domainUrls,
    ...sourceUrls,
    ...datasetUrls,
  ];

  const entries = allUrls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function buildRssFeedXml(datasets: Dataset[], siteUrl: string): string {
  const base = siteUrl.replace(/\/$/, '');
  const items = datasets
    .slice(0, 40)
    .map((ds) => {
      const link = `${base}/dataset/${encodeURIComponent(ds.id)}`;
      const pubDate = new Date(ds.updatedAt || ds.publishedAt || Date.now()).toUTCString();
      return [
        '    <item>',
        `      <title>${escapeXml(ds.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <category>${escapeXml(ds.domain)}</category>`,
        `      <description>${escapeXml(`[${ds.publisher} · ${ds.modality} · ${ds.license}] ${ds.description}`)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Datagram — Live Public AI Datasets Feed</title>',
    `    <link>${escapeXml(base)}</link>`,
    `    <atom:link href="${escapeXml(base)}/feed.xml" rel="self" type="application/rss+xml" />`,
    '    <description>Real-time public AI, ML, and scientific datasets aggregated from 17 live repositories including Hugging Face, Kaggle, OpenML, UCI ML, Zenodo, Harvard Dataverse, Figshare, Dryad, DataCite, OpenAlex, OSF, OpenNeuro, NASA Earthdata, Data.gov, EU Data, UN HDX, and Open Canada.</description>',
    '    <language>en-us</language>',
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function buildOpenSearchXml(siteUrl: string): string {
  const base = siteUrl.replace(/\/$/, '');
  return `<?xml version="1.0" encoding="UTF-8"?>
<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">
  <ShortName>Datagram</ShortName>
  <Description>Search live public AI &amp; scientific datasets across 17 repositories including Hugging Face, Kaggle, OpenML, UCI ML, Zenodo, Dataverse, Figshare, Dryad, DataCite, OpenAlex, OSF, OpenNeuro, NASA Earthdata, Data.gov, EU Data, UN HDX, and Open Canada.</Description>
  <InputEncoding>UTF-8</InputEncoding>
  <Url type="text/html" method="get" template="${escapeXml(base)}/search?q={searchTerms}" />
  <Url type="application/json" method="get" template="${escapeXml(base)}/api/feed?q={searchTerms}" />
</OpenSearchDescription>
`;
}

export function buildLlmsTxt(siteUrl: string): string {
  const base = siteUrl.replace(/\/$/, '');
  return `# Datagram — Live Public AI Dataset Discovery & Toolkit

> Datagram aggregates live public datasets across 17 open repositories — Hugging Face Hub, Kaggle, OpenML, UCI ML Repository, Zenodo, Harvard Dataverse, Figshare, Dryad, DataCite Commons, OpenAlex, OSF, OpenNeuro, NASA Earthdata, Data.gov (US), European Data Portal, UN HDX, and Open Canada — with live row/schema previews, AI Dataset Finder, code loaders, citations, and comparison tools.

## Primary Endpoints
- Web App: ${base}/
- Dataset Search: ${base}/search?q={query}
- Dataset Detail (with schema.org/Dataset JSON-LD): ${base}/dataset/{id}
- Domain Hubs: ${DOMAINS.map((d) => `${base}/domain/${d.slug}`).join(', ')}
- Comparison Builder: ${base}/compare

## Machine-Readable APIs
- Live Unified Feed: ${base}/api/feed
- Trending Datasets: ${base}/api/trending
- Dataset Detail JSON: ${base}/api/datasets/{id}
- Live Row & Schema Preview: ${base}/api/datasets/{id}/preview
- RSS Feed: ${base}/feed.xml
- XML Sitemap: ${base}/sitemap.xml
- OpenSearch: ${base}/opensearch.xml
`;
}
