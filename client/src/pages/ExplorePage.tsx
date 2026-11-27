import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Compass, Loader2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DatasetCard, type CardActionType } from '../components/DatasetCard';
import { DomainIcon } from '../components/DomainIcon';
import { ToolkitModalHost } from '../components/ToolkitModals';
import type { Dataset, DatasetSource } from '../types/dataset';
import { fetchFeed } from '../utils/api';
import { DOMAINS, SOURCE_META } from '../utils/domains';

const EXPLORE_SOURCES: DatasetSource[] = [
  'huggingface',
  'openml',
  'zenodo',
  'dataverse',
  'figshare',
  'dryad',
  'datagov',
  'openalex',
  'kaggle',
];

export function ExplorePage() {
  const [selectedSource, setSelectedSource] = useState<DatasetSource | 'all'>('all');
  const [commercialOnly, setCommercialOnly] = useState(false);
  const [activeModal, setActiveModal] = useState<{
    type: CardActionType;
    dataset: Dataset;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['explore-grid', selectedSource, commercialOnly],
    queryFn: () =>
      fetchFeed({
        tab: 'trending',
        source: selectedSource,
        license: commercialOnly ? 'commercial' : 'all',
        limit: 30,
      }),
    staleTime: 180_000,
  });

  return (
    <AppShell wide>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-zinc-500 text-[13px] mb-1">
              <Compass className="w-4 h-4" />
              <span>Live cross-repository showcase</span>
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Explore public datasets
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setCommercialOnly((c) => !c)}
            className={[
              'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors cursor-pointer',
              commercialOnly
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] text-zinc-700 dark:text-zinc-300',
            ].join(' ')}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Commercial-friendly only</span>
          </button>
        </div>

        {/* Repository Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedSource('all')}
            className={[
              'px-3 py-1.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer',
              selectedSource === 'all'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'bg-white dark:bg-[#14171d] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300',
            ].join(' ')}
          >
            All repositories
          </button>
          {EXPLORE_SOURCES.map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSelectedSource(src)}
              className={[
                'px-3 py-1.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer',
                selectedSource === src
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-white dark:bg-[#14171d] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300',
              ].join(' ')}
            >
              {SOURCE_META[src].shortName}
            </button>
          ))}
        </div>

        {/* Quick Domain Highlights Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {DOMAINS.slice(0, 7).map((d) => (
            <Link
              key={d.slug}
              to={`/domain/${d.slug}`}
              className="group rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-3 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors"
            >
              <div className="flex items-center justify-between mb-2">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                  style={{ background: `linear-gradient(135deg, ${d.ringFrom}, ${d.ringTo})` }}
                >
                  <DomainIcon slug={d.slug} className="w-3.5 h-3.5" />
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100" />
              </div>
              <p className="text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {d.shortName}
              </p>
            </Link>
          ))}
        </div>

        {/* Multi-column Dataset Cards Grid */}
        {isLoading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-zinc-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-[13px]">Loading live repository spotlight...</span>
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
