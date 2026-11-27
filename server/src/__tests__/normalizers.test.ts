import { describe, expect, it } from 'vitest';
import { normalizeDataCiteItem } from '../sources/datacite.js';
import { normalizeCkanPackage, normalizeDataGovV4Item } from '../sources/datagov.js';
import { normalizeDataverseItem } from '../sources/dataverse.js';
import { normalizeDryadDataset } from '../sources/dryad.js';
import { normalizeEuDataset } from '../sources/eudata.js';
import { normalizeFigshareItem } from '../sources/figshare.js';
import { normalizeHdxPackage } from '../sources/hdx.js';
import { normalizeHuggingFaceDataset } from '../sources/huggingface.js';
import { normalizeKaggleDataset } from '../sources/kaggle.js';
import { normalizeNasaCollection } from '../sources/nasa.js';
import { normalizeOpenAlexWork } from '../sources/openalex.js';
import { normalizeOpenCanadaPackage } from '../sources/opencanada.js';
import { normalizeOpenMlListItem } from '../sources/openml.js';
import { normalizeOpenNeuroDataset } from '../sources/openneuro.js';
import { normalizeOsfNode } from '../sources/osf.js';
import { normalizeUciDataset } from '../sources/uci.js';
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

  it('normalizes all 8 additional global repositories (UCI, NASA, HDX, EU Data, OpenNeuro, DataCite, OSF, Open Canada)', () => {
    const uci = normalizeUciDataset({
      uci_id: 2,
      name: 'Adult',
      num_instances: 48842,
      num_features: 14,
      data_url: 'https://archive.ics.uci.edu/static/public/2/data.csv',
      tasks: ['Classification'],
      variables: [{ name: 'age', type: 'Integer', role: 'Feature' }],
    });
    expect(uci.id).toBe('uci--2');
    expect(uci.numRows).toBe(48842);
    expect(uci.columns).toHaveLength(1);

    const nasa = normalizeNasaCollection({
      id: 'C123-GES_DISC',
      dataset_id: 'MERRA-2 Climate Reanalysis',
      summary: 'Global atmospheric dataset.',
      cloud_hosted: true,
    });
    expect(nasa.source).toBe('nasa');
    expect(nasa.domain).toBe('climate-geo');
    expect(nasa.commercialFriendly).toBe(true);

    const hdx = normalizeHdxPackage({
      id: 'hdx-1',
      title: 'Bangladesh Flood Extent',
      notes: 'OCHA flood monitoring shapefile.',
      license_title: 'CC-BY-4.0',
      resources: [{ name: 'flood.csv', format: 'CSV', url: 'https://data.humdata.org/flood.csv' }],
    });
    expect(hdx.source).toBe('hdx');
    expect(hdx.hasLivePreview).toBe(true);

    const eu = normalizeEuDataset({
      id: 'eu-1',
      title: { en: 'European Energy Grid Load' },
      description: { en: 'Hourly electricity demand.' },
      distributions: [{ format: { id: 'CSV' }, download_url: ['https://data.europa.eu/a.csv'] }],
    });
    expect(eu.source).toBe('eudata');
    expect(eu.title).toBe('European Energy Grid Load');

    const on = normalizeOpenNeuroDataset({
      id: 'ds000030',
      analytics: { views: 10000, downloads: 6500 },
      latestSnapshot: {
        description: {
          Name: 'LA5c Study',
          License: 'CC0',
          DatasetDOI: '10.18112/openneuro.ds000030',
        },
        summary: { totalFiles: 900, size: 85_000_000_000, modalities: ['mri'] },
      },
    });
    expect(on.source).toBe('openneuro');
    expect(on.domain).toBe('medical-bio');
    expect(on.commercialFriendly).toBe(true);

    const dc = normalizeDataCiteItem({
      id: '10.1234/dc.1',
      attributes: {
        doi: '10.1234/dc.1',
        titles: [{ title: 'Global Ocean Buoy Telemetry' }],
        publisher: 'PANGAEA',
        publicationYear: 2025,
        citationCount: 42,
      },
    });
    expect(dc.source).toBe('datacite');
    expect(dc.citations).toBe(42);

    const osf = normalizeOsfNode({
      id: 'ma3vt',
      attributes: { title: 'Cognitive Attention Open Data', description: 'CSV experiment data.' },
    });
    expect(osf.source).toBe('osf');

    const ca = normalizeOpenCanadaPackage({
      id: 'ca-1',
      title_translated: { en: 'Canadian Air Quality Stations' },
      license_title: 'Open Government Licence - Canada',
      resources: [{ name: 'air.csv', format: 'CSV', url: 'https://open.canada.ca/air.csv' }],
    });
    expect(ca.source).toBe('opencanada');
    expect(ca.commercialFriendly).toBe(true);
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
