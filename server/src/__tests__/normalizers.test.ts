import { describe, expect, it } from 'vitest';
import { normalizeCkanPackage, normalizeDataGovV4Item } from '../sources/datagov.js';
import { normalizeDataverseItem } from '../sources/dataverse.js';
import { normalizeDryadDataset } from '../sources/dryad.js';
import { normalizeFigshareItem } from '../sources/figshare.js';
import { normalizeHuggingFaceDataset } from '../sources/huggingface.js';
import { normalizeKaggleDataset } from '../sources/kaggle.js';
import { normalizeOpenAlexWork } from '../sources/openalex.js';
import { normalizeOpenMlListItem } from '../sources/openml.js';
import { normalizeZenodoRecord } from '../sources/zenodo.js';
import {
  decodeDatasetId,
  dedupeDatasets,
  encodeDatasetId,
  normalizeLicense,
  reconstructOpenAlexAbstract,
} from '../utils/normalize.js';

describe('Dataset ID encoding and license normalization', () => {
  it('round-trips composite dataset IDs safely without slashes', () => {
    const encoded = encodeDatasetId('huggingface', 'rajpurkar/squad');
    expect(encoded).toBe('hf--rajpurkar~squad');
    expect(encoded).not.toContain('/');
    expect(decodeDatasetId(encoded)).toEqual({
      source: 'huggingface',
      sourceId: 'rajpurkar/squad',
    });

    const dvEncoded = encodeDatasetId('dataverse', 'doi:10.7910/DVN/27221');
    expect(dvEncoded).not.toContain('/');
    expect(decodeDatasetId(dvEncoded)).toEqual({
      source: 'dataverse',
      sourceId: 'doi:10.7910/DVN/27221',
    });
  });

  it('classifies commercial-friendly vs restrictive licenses accurately', () => {
    expect(normalizeLicense('mit')).toMatchObject({ license: 'MIT', commercialFriendly: true });
    expect(normalizeLicense('apache-2.0')).toMatchObject({
      license: 'Apache-2.0',
      commercialFriendly: true,
    });
    expect(normalizeLicense('cc-by-4.0')).toMatchObject({
      license: 'CC-BY-4.0',
      commercialFriendly: true,
    });
    expect(normalizeLicense('cc0-1.0')).toMatchObject({
      license: 'CC0-1.0',
      commercialFriendly: true,
    });
    expect(normalizeLicense('cc-by-nc-sa-4.0')).toMatchObject({
      license: 'CC-BY-NC-SA-4.0',
      commercialFriendly: false,
    });
  });

  it('reconstructs OpenAlex inverted index abstracts in word order', () => {
    const abstract = reconstructOpenAlexAbstract({
      Clinical: [0],
      benchmark: [1, 4],
      for: [2],
      QA: [3],
    });
    expect(abstract).toBe('Clinical benchmark for QA benchmark');
  });
});

describe('Source normalizers across all 9 repositories', () => {
  it('normalizes Hugging Face datasets with size categories, formats, and commercial flags', () => {
    const ds = normalizeHuggingFaceDataset({
      id: 'rajpurkar/squad',
      author: 'rajpurkar',
      downloads: 420_000,
      likes: 1_200,
      lastModified: '2026-01-10T10:00:00Z',
      description: 'Stanford Question Answering Dataset for reading comprehension.',
      tags: [
        'license:cc-by-sa-4.0',
        'size_categories:100K<n<1M',
        'modality:text',
        'format:parquet',
      ],
    });
    expect(ds.id).toBe('hf--rajpurkar~squad');
    expect(ds.source).toBe('huggingface');
    expect(ds.commercialFriendly).toBe(true);
    expect(ds.modality).toBe('text');
    expect(ds.numRows).toBe(500_000);
    expect(ds.hasLivePreview).toBe(true);
  });

  it('normalizes OpenML tabular datasets with exact row, feature, and class counts', () => {
    const ds = normalizeOpenMlListItem({
      did: 61,
      name: 'iris',
      version: 1,
      format: 'ARFF',
      quality: [
        { name: 'NumberOfInstances', value: '150.0' },
        { name: 'NumberOfFeatures', value: '5.0' },
        { name: 'NumberOfClasses', value: '3.0' },
      ],
    });
    expect(ds.id).toBe('openml--61');
    expect(ds.numRows).toBe(150);
    expect(ds.numFeatures).toBe(5);
    expect(ds.numClasses).toBe(3);
    expect(ds.modality).toBe('tabular');
    expect(ds.domains).toContain('tabular-ml');
  });

  it('normalizes Zenodo records with DOI, HTML-stripped description, and file byte totals', () => {
    const ds = normalizeZenodoRecord({
      id: 123456,
      doi: '10.5281/zenodo.123456',
      metadata: {
        title: 'Satellite Climate Reanalysis Grid',
        description: '<p>Global <b>temperature</b> observations.</p>',
        publication_date: '2025-05-01',
        creators: [{ name: 'Jane Doe' }],
        license: { id: 'cc-by-4.0' },
        keywords: ['climate', 'satellite'],
      },
      files: [
        {
          key: 'grid.parquet',
          size: 15_000_000,
          links: { self: 'https://zenodo.org/files/grid.parquet' },
        },
      ],
      stats: { downloads: 850, views: 2100 },
    });
    expect(ds.doi).toBe('10.5281/zenodo.123456');
    expect(ds.description).not.toContain('<p>');
    expect(ds.sizeBytes).toBe(15_000_000);
    expect(ds.sizeBracket).toBe('10mb-1gb');
    expect(ds.domains).toContain('climate-geo');
  });

  it('normalizes Harvard Dataverse search items', () => {
    const ds = normalizeDataverseItem({
      name: 'Trade Policy Longitudinal Survey',
      global_id: 'doi:10.7910/DVN/27221',
      description: 'Public policy dataset covering trade agreements.',
      published_at: '2024-02-01T00:00:00Z',
      publisher: 'Harvard Dataverse',
      fileCount: 4,
    });
    expect(ds.source).toBe('dataverse');
    expect(ds.doi).toBe('10.7910/DVN/27221');
    expect(ds.hasLivePreview).toBe(true);
  });

  it('normalizes Figshare, Dryad, Data.gov (v4 + CKAN), OpenAlex, and Kaggle', () => {
    const fig = normalizeFigshareItem({
      id: 991,
      title: 'Electrocardiogram Audio & Signal Dataset',
      doi: '10.6084/m9.figshare.991.v1',
      description: '<p>Clinical cardiac monitoring signals.</p>',
      license: { name: 'CC BY 4.0' },
      size: 2_500_000,
    });
    expect(fig.source).toBe('figshare');
    expect(fig.sizeBracket).toBe('under-10mb');

    const dryad = normalizeDryadDataset({
      identifier: 'doi:10.5061/dryad.abc123',
      title: 'Single-cell RNA Sequencing Atlas',
      abstract: 'Genomic expression profiles across cell types.',
      storageSize: 520_000_000,
      publicationDate: '2025-03-10',
      authors: [{ firstName: 'Ada', lastName: 'Lovelace' }],
    });
    expect(dryad.source).toBe('dryad');
    expect(dryad.authors).toEqual(['Ada Lovelace']);
    expect(dryad.domains).toContain('medical-bio');

    const dgV4 = normalizeDataGovV4Item({
      id: 'dg-1',
      slug: 'nyc-climate-budget',
      dcat: {
        title: 'NYC Climate Budget Investments',
        description: 'Annual climate investments in municipal infrastructure.',
        distribution: [
          {
            title: 'CSV Download',
            mediaType: 'text/csv',
            downloadURL: 'https://data.cityofnewyork.us/climate.csv',
          },
        ],
      },
    });
    expect(dgV4.source).toBe('datagov');
    expect(dgV4.formats).toContain('csv');

    const ckan = normalizeCkanPackage({
      id: 'ckan-1',
      title: 'National Air Quality Observations',
      notes: 'EPA hourly monitoring stations.',
      license_id: 'cc0-1.0',
      resources: [{ name: 'aqi.csv', format: 'CSV', url: 'https://example.gov/aqi.csv' }],
    });
    expect(ckan.commercialFriendly).toBe(true);

    const oa = normalizeOpenAlexWork({
      id: 'https://openalex.org/W99999',
      doi: 'https://doi.org/10.1234/oa.999',
      display_name: 'Global Financial Risk Panel Dataset',
      publication_year: 2023,
      cited_by_count: 420,
      abstract_inverted_index: { Financial: [0], panel: [1], dataset: [2] },
    });
    expect(oa.source).toBe('openalex');
    expect(oa.citations).toBe(420);
    expect(oa.description).toContain('Financial panel dataset');

    const kg = normalizeKaggleDataset({
      ref: 'owner/credit-fraud',
      title: 'Credit Card Fraud Detection',
      subtitle: 'Anonymized tabular finance transactions.',
      totalBytes: 68_000_000,
      downloadCount: 250_000,
      voteCount: 9_800,
      licenseName: 'CC0-1.0',
    });
    expect(kg.source).toBe('kaggle');
    expect(kg.commercialFriendly).toBe(true);
  });

  it('deduplicates datasets sharing identical DOI or canonical ID', () => {
    const a = normalizeZenodoRecord({
      id: 10,
      doi: '10.5281/zenodo.10',
      metadata: { title: 'Dataset One' },
    });
    const b = normalizeOpenAlexWork({
      id: 'https://openalex.org/W10',
      doi: 'https://doi.org/10.5281/zenodo.10',
      display_name: 'Dataset One',
    });
    const deduped = dedupeDatasets([a, b, a]);
    expect(deduped).toHaveLength(1);
  });
});
