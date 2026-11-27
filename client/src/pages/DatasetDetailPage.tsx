import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Code2,
  ExternalLink,
  FileText,
  GitCompareArrows,
  Heart,
  Loader2,
  MessageSquare,
  Quote,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DomainIcon } from '../components/DomainIcon';
import { MarkdownMessage } from '../components/MarkdownMessage';
import {
  AiBreakdownPanel,
  AskDatasetChat,
  CitationPanel,
  CodeLoaderPanel,
  LivePreviewPanel,
} from '../components/ToolkitModals';
import { useLibraryStore } from '../store/useLibraryStore';
import { fetchDatasetDetail } from '../utils/api';
import { DOMAIN_MAP, SOURCE_META, formatCompactNumber } from '../utils/domains';

type DetailTab = 'preview' | 'ai-summary' | 'code' | 'chat' | 'cite' | 'readme';

export function DatasetDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState<DetailTab>('preview');

  const liked = useLibraryStore((s) => s.likedIds.includes(id));
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const saved = useLibraryStore((s) => Boolean(s.savedItems[id]));
  const saveDataset = useLibraryStore((s) => s.saveDataset);
  const unsaveDataset = useLibraryStore((s) => s.unsaveDataset);
  const inCompare = useLibraryStore((s) => s.compareQueue.some((d) => d.id === id));
  const toggleCompare = useLibraryStore((s) => s.toggleCompareDataset);
  const recordExplored = useLibraryStore((s) => s.recordExplored);

  const { data, isLoading, error } = useQuery({
    queryKey: ['dataset-detail', id],
    queryFn: () => fetchDatasetDetail(id),
    enabled: Boolean(id),
    staleTime: 300_000,
  });

  const dataset = data?.dataset;
  const jsonLd = data?.jsonLd;

  // Record explored history + inject schema.org/Dataset JSON-LD for Google Dataset Search SEO
  useEffect(() => {
    if (!dataset) return;
    recordExplored(dataset);
    document.title = `${dataset.title} — Datagram Dataset Toolkit`;

    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) {
      descMeta.setAttribute('content', dataset.description.slice(0, 160));
    }

    const scriptId = 'datagram-dataset-jsonld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    if (jsonLd) {
      scriptEl.textContent = JSON.stringify(jsonLd);
    }

    return () => {
      document.title = 'Datagram — Live Public AI Datasets & Toolkit';
      const existing = document.getElementById(scriptId);
      if (existing) existing.remove();
    };
  }, [dataset, jsonLd, recordExplored]);

  if (isLoading) {
    return (
      <AppShell wide>
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-zinc-500">
          <Loader2 className="w-6 h-6 animate-spin" />
          <p className="text-[13px]">Loading live dataset metadata, README, and schema...</p>
        </div>
      </AppShell>
    );
  }

  if (error || !dataset) {
    return (
      <AppShell wide>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] p-8 space-y-3">
          <p className="text-[16px] font-semibold">Dataset unavailable</p>
          <p className="text-[13px] text-zinc-500">
            {error instanceof Error ? error.message : 'Unable to load this dataset from upstream.'}
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-orange-600 dark:text-orange-400"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to live feed
          </Link>
        </div>
      </AppShell>
    );
  }

  const domainInfo = DOMAIN_MAP.get(dataset.domain);
  const sourceInfo = SOURCE_META[dataset.source];

  const tabs: Array<{
    id: DetailTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'preview', label: 'Preview', icon: Table2 },
    { id: 'ai-summary', label: 'AI Summary', icon: Sparkles },
    { id: 'code', label: 'Load in Code', icon: Code2 },
    { id: 'chat', label: 'Ask AI', icon: MessageSquare },
    { id: 'cite', label: 'Cite', icon: Quote },
    { id: 'readme', label: 'README', icon: FileText },
  ];

  return (
    <AppShell wide>
      <div className="space-y-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-[13px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to feed
        </Link>

        {/* Dataset Header Specimen Card */}
        <section className="rounded-2xl border border-zinc-200/85 dark:border-zinc-800/85 bg-white dark:bg-[#14171d] overflow-hidden">
          <div
            className="h-2 w-full"
            style={{
              background: `linear-gradient(90deg, ${domainInfo?.ringFrom ?? '#f97316'}, ${domainInfo?.ringTo ?? '#ec4899'})`,
            }}
          />
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-mono">
                  <Link
                    to={`/source/${dataset.source}`}
                    className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:underline"
                  >
                    {sourceInfo.name}
                  </Link>
                  <Link
                    to={`/domain/${dataset.domain}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:underline"
                  >
                    <DomainIcon slug={dataset.domain} className="w-3.5 h-3.5" />
                    {domainInfo?.name ?? dataset.domain}
                  </Link>
                  <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                    {dataset.license}
                  </span>
                  {dataset.commercialFriendly && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Commercial OK
                    </span>
                  )}
                </div>

                <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug">
                  {dataset.title}
                </h1>

                <p className="text-[13.5px] text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-3xl">
                  {dataset.description}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-zinc-500 dark:text-zinc-400 pt-1">
                  <span>By {dataset.authors.slice(0, 4).join(', ')}</span>
                  {dataset.year && <span className="font-mono">{dataset.year}</span>}
                  {dataset.doi && <span className="font-mono">DOI: {dataset.doi}</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleLike(dataset.id)}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer',
                    liked
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                  ].join(' ')}
                >
                  <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
                  <span className="tabular-nums">
                    {formatCompactNumber(dataset.likes + (liked ? 1 : 0))}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => (saved ? unsaveDataset(dataset.id) : saveDataset(dataset))}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer',
                    saved
                      ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                  ].join(' ')}
                >
                  <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                  <span>{saved ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleCompare(dataset)}
                  className={[
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer',
                    inCompare
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                  ].join(' ')}
                >
                  {inCompare ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <GitCompareArrows className="w-4 h-4" />
                  )}
                  <span>{inCompare ? 'In Compare' : 'Compare'}</span>
                </button>

                <a
                  href={dataset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-[13px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700"
                >
                  <span>Upstream</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Key Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
              <div>
                <p className="text-[11px] text-zinc-500">Modality</p>
                <p className="text-[14px] font-medium capitalize text-zinc-900 dark:text-zinc-100">
                  {dataset.modalities.join(', ')}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Scale / Size</p>
                <p className="text-[14px] font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {dataset.sizeLabel ||
                    (dataset.numRows
                      ? `${formatCompactNumber(dataset.numRows)} rows`
                      : 'See Preview')}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Formats</p>
                <p className="text-[14px] font-mono uppercase text-zinc-900 dark:text-zinc-100">
                  {dataset.formats.join(', ')}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Adoption</p>
                <p className="text-[14px] font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {dataset.downloads > 0
                    ? `${formatCompactNumber(dataset.downloads)} downloads`
                    : dataset.citations > 0
                      ? `${formatCompactNumber(dataset.citations)} citations`
                      : `${formatCompactNumber(dataset.likes)} likes`}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* AI Dataset Toolkit Tabs */}
        <section className="rounded-2xl border border-zinc-200/85 dark:border-zinc-800/85 bg-white dark:bg-[#14171d] overflow-hidden">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar px-4 pt-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
            {tabs.map(({ id: tabId, label, icon: Icon }) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={[
                  'inline-flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer',
                  activeTab === tabId
                    ? 'border-zinc-950 dark:border-zinc-50 text-zinc-950 dark:text-zinc-50'
                    : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200',
                ].join(' ')}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="p-5 sm:p-6">
            {activeTab === 'preview' && <LivePreviewPanel dataset={dataset} />}
            {activeTab === 'ai-summary' && <AiBreakdownPanel dataset={dataset} />}
            {activeTab === 'code' && <CodeLoaderPanel dataset={dataset} />}
            {activeTab === 'chat' && <AskDatasetChat dataset={dataset} />}
            {activeTab === 'cite' && <CitationPanel dataset={dataset} />}
            {activeTab === 'readme' && (
              <div className="space-y-3 min-w-0">
                <p className="text-[12px] font-mono text-zinc-500">
                  Dataset documentation fetched live from {sourceInfo.name}
                </p>
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-4 max-h-[600px] overflow-y-auto overflow-x-hidden">
                  <MarkdownMessage content={dataset.readme || dataset.description} />
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
