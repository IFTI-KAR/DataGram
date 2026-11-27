import { useQuery } from '@tanstack/react-query';
import { Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DatasetCard, type CardActionType } from '../components/DatasetCard';
import { ToolkitModalHost } from '../components/ToolkitModals';
import type {
  Dataset,
  DatasetModality,
  DatasetSource,
  DomainSlug,
  SizeBracket,
  SortOption,
} from '../types/dataset';
import { fetchFeed } from '../utils/api';
import { DOMAINS, DOMAIN_MAP, SOURCE_META } from '../utils/domains';

const MODALITIES: Array<{ value: DatasetModality | 'all'; label: string }> = [
  { value: 'all', label: 'All modalities' },
  { value: 'text', label: 'Text' },
  { value: 'image', label: 'Image' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'tabular', label: 'Tabular' },
  { value: 'multimodal', label: 'Multimodal' },
  { value: 'graph', label: 'Graph' },
];

const TASKS = [
  'all',
  'Classification',
  'QA',
  'Generation',
  'Detection',
  'Translation',
  'Forecasting',
  'Segmentation',
  'Regression',
  'Retrieval',
  'ASR',
  'Code Generation',
];

const SIZE_BRACKETS: Array<{ value: SizeBracket | 'all'; label: string }> = [
  { value: 'all', label: 'Any size' },
  { value: 'under-10mb', label: '< 10 MB' },
  { value: '10mb-1gb', label: '10 MB – 1 GB' },
  { value: '1gb-100gb', label: '1 GB – 100 GB' },
  { value: 'over-100gb', label: '100 GB+' },
];

const LICENSES = [
  { value: 'all', label: 'Any license' },
  { value: 'commercial', label: 'Commercial-friendly (MIT/Apache/CC-BY/CC0)' },
  { value: 'mit', label: 'MIT' },
  { value: 'apache', label: 'Apache-2.0' },
  { value: 'cc-by', label: 'CC-BY' },
  { value: 'cc0', label: 'CC0 / Public Domain' },
] as const;

export function SearchPage() {
  const params = useParams<{ source?: string; slug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const fixedSource = params.source as DatasetSource | undefined;
  const fixedDomain = params.slug as DomainSlug | undefined;

  const [queryInput, setQueryInput] = useState(searchParams.get('q') ?? '');
  const [submittedQuery, setSubmittedQuery] = useState(searchParams.get('q') ?? '');
  const [source, setSource] = useState<DatasetSource | 'all'>(
    fixedSource ?? (searchParams.get('source') as DatasetSource | null) ?? 'all'
  );
  const [domain, setDomain] = useState<DomainSlug | 'all'>(
    fixedDomain ?? (searchParams.get('domain') as DomainSlug | null) ?? 'all'
  );
  const [modality, setModality] = useState<DatasetModality | 'all'>(
    (searchParams.get('modality') as DatasetModality | null) ?? 'all'
  );
  const [task, setTask] = useState(searchParams.get('task') ?? 'all');
  const [license, setLicense] = useState<'commercial' | 'mit' | 'apache' | 'cc-by' | 'cc0' | 'all'>(
    (searchParams.get('license') as 'commercial' | null) ?? 'all'
  );
  const [sizeBracket, setSizeBracket] = useState<SizeBracket | 'all'>('all');
  const [minRows, setMinRows] = useState('');
  const [maxRows, setMaxRows] = useState('');
  const [language, setLanguage] = useState('all');
  const [hasLivePreview, setHasLivePreview] = useState(false);
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [sort, setSort] = useState<SortOption>(
    (searchParams.get('sort') as SortOption | null) ?? 'top'
  );
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [activeModal, setActiveModal] = useState<{
    type: CardActionType;
    dataset: Dataset;
  } | null>(null);

  useEffect(() => {
    if (fixedSource) setSource(fixedSource);
  }, [fixedSource]);

  useEffect(() => {
    if (fixedDomain) setDomain(fixedDomain);
  }, [fixedDomain]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: [
      'search-datasets',
      submittedQuery,
      source,
      domain,
      modality,
      task,
      license,
      sizeBracket,
      minRows,
      maxRows,
      language,
      hasLivePreview,
      yearFrom,
      yearTo,
      sort,
    ],
    queryFn: () =>
      fetchFeed({
        q: submittedQuery || undefined,
        source,
        domain,
        modality,
        task: task !== 'all' ? task : undefined,
        license,
        sizeBracket,
        minRows: minRows ? Number(minRows) : undefined,
        maxRows: maxRows ? Number(maxRows) : undefined,
        language: language !== 'all' ? language : undefined,
        hasLivePreview,
        yearFrom: yearFrom ? Number(yearFrom) : undefined,
        yearTo: yearTo ? Number(yearTo) : undefined,
        sort,
        limit: 40,
      }),
    staleTime: 120_000,
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(queryInput);
    const next = new URLSearchParams(searchParams);
    if (queryInput.trim()) next.set('q', queryInput.trim());
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setQueryInput('');
    setSubmittedQuery('');
    if (!fixedSource) setSource('all');
    if (!fixedDomain) setDomain('all');
    setModality('all');
    setTask('all');
    setLicense('all');
    setSizeBracket('all');
    setMinRows('');
    setMaxRows('');
    setLanguage('all');
    setHasLivePreview(false);
    setYearFrom('');
    setYearTo('');
    setSort('top');
  };

  const heading = fixedSource
    ? (SOURCE_META[fixedSource]?.name ?? fixedSource)
    : fixedDomain
      ? (DOMAIN_MAP.get(fixedDomain)?.name ?? fixedDomain)
      : 'Search live datasets';

  const subtitle = fixedSource
    ? SOURCE_META[fixedSource]?.description
    : fixedDomain
      ? DOMAIN_MAP.get(fixedDomain)?.tagline
      : 'Query across 17 live public repositories — Hugging Face, Kaggle, OpenML, UCI ML, Zenodo, Dataverse, Figshare, Dryad, DataCite, OpenAlex, OSF, OpenNeuro, NASA, Data.gov, EU Data, HDX, and Open Canada';

  return (
    <AppShell wide>
      <div className="space-y-5">
        {/* Heading */}
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {heading}
          </h1>
          {subtitle && (
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-0.5">{subtitle}</p>
          )}
        </div>

        {/* Search Bar + Sort + Filter Toggle */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="dataset-search-input"
              name="q"
              type="search"
              aria-label="Search datasets"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search datasets (e.g. clinical QA, satellite imagery, benchmark, finance)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-zinc-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              id="dataset-sort-select"
              name="sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              aria-label="Sort results"
              className="px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] text-zinc-900 dark:text-zinc-100"
            >
              <option value="top">Sort: Top</option>
              <option value="downloads">Sort: Most Downloaded</option>
              <option value="cited">Sort: Most Cited / Liked</option>
              <option value="latest">Sort: Latest</option>
            </select>

            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] text-zinc-700 dark:text-zinc-300 text-[13px] font-medium cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">Filters</span>
            </button>

            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13px] font-medium hover:opacity-90 cursor-pointer"
            >
              Search
            </button>
          </div>
        </form>

        {/* Advanced Filter Grid */}
        {filtersOpen && (
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {!fixedSource && (
                <label className="space-y-1 text-[12px]">
                  <span className="text-zinc-500">Repository</span>
                  <select
                    value={source}
                    onChange={(e) => setSource(e.target.value as DatasetSource | 'all')}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="all">All sources</option>
                    {Object.entries(SOURCE_META).map(([key, info]) => (
                      <option key={key} value={key}>
                        {info.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {!fixedDomain && (
                <label className="space-y-1 text-[12px]">
                  <span className="text-zinc-500">Domain</span>
                  <select
                    value={domain}
                    onChange={(e) => setDomain(e.target.value as DomainSlug | 'all')}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="all">All domains</option>
                    {DOMAINS.map((d) => (
                      <option key={d.slug} value={d.slug}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="space-y-1 text-[12px]">
                <span className="text-zinc-500">Modality</span>
                <select
                  value={modality}
                  onChange={(e) => setModality(e.target.value as DatasetModality | 'all')}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                >
                  {MODALITIES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[12px]">
                <span className="text-zinc-500">Task</span>
                <select
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                >
                  {TASKS.map((t) => (
                    <option key={t} value={t}>
                      {t === 'all' ? 'All tasks' : t}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[12px]">
                <span className="text-zinc-500">License</span>
                <select
                  value={license}
                  onChange={(e) =>
                    setLicense(
                      e.target.value as 'commercial' | 'mit' | 'apache' | 'cc-by' | 'cc0' | 'all'
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                >
                  {LICENSES.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[12px]">
                <span className="text-zinc-500">Size bracket</span>
                <select
                  value={sizeBracket}
                  onChange={(e) => setSizeBracket(e.target.value as SizeBracket | 'all')}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                >
                  {SIZE_BRACKETS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-[12px]">
                <span className="text-zinc-500">Language</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                >
                  <option value="all">Any language</option>
                  <option value="en">English (en)</option>
                  <option value="zh">Chinese (zh)</option>
                  <option value="es">Spanish (es)</option>
                  <option value="fr">French (fr)</option>
                  <option value="de">German (de)</option>
                  <option value="ja">Japanese (ja)</option>
                  <option value="ar">Arabic (ar)</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[12px]">
                  <span className="text-zinc-500">Year from</span>
                  <input
                    type="number"
                    placeholder="2018"
                    value={yearFrom}
                    onChange={(e) => setYearFrom(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <label className="space-y-1 text-[12px]">
                  <span className="text-zinc-500">Year to</span>
                  <input
                    type="number"
                    placeholder="2026"
                    value={yearTo}
                    onChange={(e) => setYearTo(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-[13px] text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasLivePreview}
                    onChange={(e) => setHasLivePreview(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  <span>Has live preview / manifest</span>
                </label>

                <div className="flex items-center gap-2 text-[12px]">
                  <span className="text-zinc-500">Rows:</span>
                  <input
                    type="number"
                    placeholder="Min"
                    value={minRows}
                    onChange={(e) => setMinRows(e.target.value)}
                    className="w-24 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900"
                  />
                  <span className="text-zinc-400">–</span>
                  <input
                    type="number"
                    placeholder="Max"
                    value={maxRows}
                    onChange={(e) => setMaxRows(e.target.value)}
                    className="w-24 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[12px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Reset filters
              </button>
            </div>
          </div>
        )}

        {/* Result Stats */}
        <div className="flex items-center justify-between text-[12px] font-mono text-zinc-500 tabular-nums">
          <span>
            {isFetching
              ? 'Querying live repositories...'
              : `${data?.items.length ?? 0} matching datasets`}
          </span>
          {data?.sources && (
            <span>{data.sources.filter((s) => s.ok && !s.skipped).length} sources responded</span>
          )}
        </div>

        {/* Results Grid */}
        {isLoading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-zinc-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-[13px]">Searching live public dataset APIs...</span>
          </div>
        ) : (data?.items.length ?? 0) === 0 ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] p-10 text-center space-y-2">
            <p className="text-[14px] font-medium text-zinc-900 dark:text-zinc-100">
              No live datasets matched all active filters
            </p>
            <p className="text-[13px] text-zinc-500">
              Try relaxing the size bracket, row count, or license filter.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 px-4 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13px] font-medium cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {(data?.items ?? []).map((ds) => (
              <DatasetCard
                key={ds.id}
                dataset={ds}
                onAction={(type, item) => setActiveModal({ type, dataset: item })}
              />
            ))}
          </div>
        )}
      </div>

      <ToolkitModalHost activeModal={activeModal} onClose={() => setActiveModal(null)} />
    </AppShell>
  );
}
