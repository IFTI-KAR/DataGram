import type { Dataset } from '../types/dataset';

export type CitationFormat =
  'apa' | 'ieee' | 'mla' | 'chicago' | 'harvard' | 'vancouver' | 'bibtex' | 'ris' | 'csl-json';

export const CITATION_FORMATS: Array<{
  id: CitationFormat;
  label: string;
  ext: string;
  mime: string;
}> = [
  { id: 'apa', label: 'APA 7th', ext: 'txt', mime: 'text/plain' },
  { id: 'ieee', label: 'IEEE', ext: 'txt', mime: 'text/plain' },
  { id: 'mla', label: 'MLA 9th', ext: 'txt', mime: 'text/plain' },
  { id: 'chicago', label: 'Chicago', ext: 'txt', mime: 'text/plain' },
  { id: 'harvard', label: 'Harvard', ext: 'txt', mime: 'text/plain' },
  { id: 'vancouver', label: 'Vancouver', ext: 'txt', mime: 'text/plain' },
  { id: 'bibtex', label: 'BibTeX', ext: 'bib', mime: 'application/x-bibtex' },
  { id: 'ris', label: 'RIS', ext: 'ris', mime: 'application/x-research-info-systems' },
  { id: 'csl-json', label: 'CSL-JSON', ext: 'json', mime: 'application/json' },
];

function getAuthors(ds: Dataset): string[] {
  return ds.authors.length > 0 ? ds.authors : [ds.publisher || 'Unknown Contributor'];
}

function getYear(ds: Dataset): string {
  return ds.year ? String(ds.year) : 'n.d.';
}

function getCanonicalRefUrl(ds: Dataset): string {
  if (ds.doi) {
    return ds.doi.startsWith('http') ? ds.doi : `https://doi.org/${ds.doi}`;
  }
  return ds.url;
}

function formatAuthorApa(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name.trim();
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(' ');
  return `${last}, ${initials}`;
}

function formatAuthorListApa(authors: string[]): string {
  const formatted = authors.slice(0, 6).map(formatAuthorApa);
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  return `${formatted.slice(0, -1).join(', ')}, & ${formatted[formatted.length - 1]}`;
}

function makeCiteKey(ds: Dataset): string {
  const firstAuthor = (getAuthors(ds)[0] || 'dataset')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 14);
  const titleSlug = ds.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 14);
  return `${firstAuthor || 'data'}${ds.year ?? 'nd'}${titleSlug || 'ref'}`;
}

function escapeBibtex(value: string): string {
  return value.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

export function formatInTextCitation(ds: Dataset, format: CitationFormat, index = 1): string {
  const authors = getAuthors(ds);
  const year = getYear(ds);
  const firstLast = authors[0].trim().split(/\s+/).slice(-1)[0] || authors[0];
  const authorShort =
    authors.length === 1
      ? firstLast
      : authors.length === 2
        ? `${firstLast} & ${authors[1].trim().split(/\s+/).slice(-1)[0]}`
        : `${firstLast} et al.`;

  switch (format) {
    case 'ieee':
    case 'vancouver':
      return `[${index}]`;
    case 'mla':
      return `(${authorShort.replace('&', 'and')})`;
    case 'bibtex':
      return `\\cite{${makeCiteKey(ds)}}`;
    case 'chicago':
    case 'harvard':
      return `(${authorShort.replace('&', 'and')} ${year})`;
    case 'apa':
    case 'ris':
    case 'csl-json':
    default:
      return `(${authorShort}, ${year})`;
  }
}

export function formatCitation(ds: Dataset, format: CitationFormat, index = 1): string {
  const authors = getAuthors(ds);
  const year = getYear(ds);
  const refUrl = getCanonicalRefUrl(ds);
  const publisher = ds.publisher || 'Public Repository';
  const title = ds.title.trim();

  switch (format) {
    case 'apa':
      return `${formatAuthorListApa(authors)} (${year}). ${title} [Dataset]. ${publisher}. ${refUrl}`;

    case 'ieee': {
      const auth = authors.slice(0, 4).join(', ');
      return `[${index}] ${auth}, "${title}," ${publisher}, ${year}. [Online]. Available: ${refUrl}`;
    }

    case 'mla': {
      const auth = authors.length > 2 ? `${authors[0]}, et al.` : authors.join(', and ');
      return `${auth}. "${title}." ${publisher}, ${year}, ${refUrl}.`;
    }

    case 'chicago': {
      const auth = authors.slice(0, 4).join(', ');
      return `${auth}. ${year}. "${title}." ${publisher}. ${refUrl}.`;
    }

    case 'harvard': {
      const auth = formatAuthorListApa(authors).replace(', & ', ' and ');
      return `${auth} (${year}) '${title}' [Dataset]. ${publisher}. Available at: ${refUrl}.`;
    }

    case 'vancouver': {
      const auth = authors
        .slice(0, 6)
        .map((a) => a.replace(/,/g, ''))
        .join(', ');
      return `${index}. ${auth}. ${title} [Dataset]. ${publisher}; ${year}. Available from: ${refUrl}`;
    }

    case 'bibtex': {
      const key = makeCiteKey(ds);
      const entryType = ds.doi ? 'dataset' : 'misc';
      const lines = [
        `@${entryType}{${key},`,
        `  author       = {${escapeBibtex(authors.join(' and '))}},`,
        `  title        = {{${escapeBibtex(title)}}},`,
        `  year         = {${year === 'n.d.' ? '' : year}},`,
        `  publisher    = {${escapeBibtex(publisher)}},`,
        ...(ds.doi ? [`  doi          = {${escapeBibtex(ds.doi)}},`] : []),
        `  url          = {${refUrl}},`,
        `  note         = {License: ${escapeBibtex(ds.license)}; Source: ${ds.source}}`,
        `}`,
      ];
      return lines.join('\n');
    }

    case 'ris': {
      const lines = [
        'TY  - DATA',
        ...authors.map((a) => `AU  - ${a}`),
        `TI  - ${title}`,
        `PB  - ${publisher}`,
        ...(ds.year ? [`PY  - ${ds.year}`] : []),
        ...(ds.doi ? [`DO  - ${ds.doi}`] : []),
        `UR  - ${refUrl}`,
        `N1  - License: ${ds.license}; Source: ${ds.source}`,
        'ER  - ',
      ];
      return lines.join('\n');
    }

    case 'csl-json': {
      const csl = {
        id: makeCiteKey(ds),
        type: 'dataset',
        title,
        author: authors.map((literal) => ({ literal })),
        publisher,
        ...(ds.year ? { issued: { 'date-parts': [[ds.year]] } } : {}),
        ...(ds.doi ? { DOI: ds.doi } : {}),
        URL: refUrl,
        note: `License: ${ds.license}`,
      };
      return JSON.stringify(csl, null, 2);
    }
  }
}

export function formatBulkCitations(datasets: Dataset[], format: CitationFormat): string {
  if (format === 'csl-json') {
    const arr = datasets.map((ds, i) => JSON.parse(formatCitation(ds, 'csl-json', i + 1)));
    return JSON.stringify(arr, null, 2);
  }
  const sep = format === 'bibtex' || format === 'ris' ? '\n\n' : '\n';
  return datasets.map((ds, idx) => formatCitation(ds, format, idx + 1)).join(sep);
}
