import { useInfiniteQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Loader2, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { AppShell } from '../components/AppShell';
import { DatasetCard, type CardActionType } from '../components/DatasetCard';
import { RightRail } from '../components/RightRail';
import { StoriesBar } from '../components/StoriesBar';
import { ToolkitModalHost } from '../components/ToolkitModals';
import { useLibraryStore } from '../store/useLibraryStore';
import type { Dataset, DomainSlug, FeedTab } from '../types/dataset';
import { fetchFeed } from '../utils/api';

const FEED_TABS: Array<{ id: FeedTab; label: string }> = [
  { id: 'for-you', label: 'For You' },
  { id: 'trending', label: 'Trending' },
  { id: 'most-downloaded', label: 'Most Downloaded' },
  { id: 'latest', label: 'Latest' },
  { id: 'following', label: 'Following' },
];

export function HomePage() {
  const [tab, setTab] = useState<FeedTab>('for-you');
  const [activeDomain, setActiveDomain] = useState<DomainSlug | 'all'>('all');
  const [activeModal, setActiveModal] = useState<{
    type: CardActionType;
    dataset: Dataset;
  } | null>(null);

  // Pull-to-refresh touch state
  const touchStartY = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);

  const followedDomains = useLibraryStore((s) => s.followedDomains);

  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    error,
  } = useInfiniteQuery({
    queryKey: [
      'home-feed',
      tab,
      activeDomain,
      tab === 'following' ? followedDomains.join(',') : '',
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      fetchFeed({
        tab,
        domain: activeDomain,
        domains: tab === 'following' && activeDomain === 'all' ? followedDomains : undefined,
        cursor: pageParam,
        limit: 16,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: 120_000,
  });

  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const sourceStatuses = data?.pages[0]?.sources ?? [];
  const activeSourcesCount = sourceStatuses.filter((s) => s.ok && !s.skipped && s.count > 0).length;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 2) {
      touchStartY.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current == null) return;
    const delta = e.touches[0].clientY - touchStartY.current;
    if (delta > 0 && window.scrollY <= 2) {
      setPullDistance(Math.min(80, delta * 0.45));
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 52) {
      void refetch();
    }
    touchStartY.current = null;
    setPullDistance(0);
  };

  return (
    <AppShell
      rightRail={
        <RightRail
          onSelectDomain={(slug) => {
            setActiveDomain(slug);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      }
    >
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="space-y-4"
      >
        {/* Pull-to-refresh indicator */}
        {pullDistance > 8 && (
          <div
            className="flex items-center justify-center text-[12px] text-zinc-500 overflow-hidden transition-[height]"
            style={{ height: `${Math.round(pullDistance)}px` }}
          >
            <RefreshCw
              className={`w-4 h-4 mr-1.5 ${pullDistance >= 52 ? 'text-orange-500 rotate-180' : ''} transition-transform`}
            />
            <span>{pullDistance >= 52 ? 'Release to refresh live feed' : 'Pull to refresh'}</span>
          </div>
        )}

        {/* 14 Domain / Modality Gradient-Ring Stories */}
        <StoriesBar activeDomain={activeDomain} onFilterDomain={setActiveDomain} />

        {/* Feed Tabs + Live Refresh */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-2">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {FEED_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={[
                    'relative px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer',
                    active
                      ? 'text-zinc-950 dark:text-zinc-50 font-medium'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200',
                  ].join(' ')}
                >
                  {active && (
                    <motion.span
                      layoutId="active-feed-tab"
                      transition={{ duration: 0.18 }}
                      className="absolute inset-0 rounded-lg bg-zinc-200/75 dark:bg-zinc-800/90 -z-10"
                    />
                  )}
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh live datasets"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Live Source Pulse Bar */}
        {sourceStatuses.length > 0 && (
          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400 px-0.5 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {activeSourcesCount} live sources · {data?.pages[0]?.totalEstimate ?? items.length}{' '}
              datasets indexed
            </span>
            <span>Real-time APIs</span>
          </div>
        )}

        {/* Loading Skeleton */}
        {isLoading && (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 space-y-3"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-2.5 w-20 rounded bg-zinc-100 dark:bg-zinc-800/70" />
                  </div>
                </div>
                <div className="h-48 rounded-xl bg-zinc-100 dark:bg-zinc-800/70" />
                <div className="h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800/60" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {error && !isLoading && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-[13px] text-rose-700 dark:text-rose-300 space-y-2">
            <p className="font-medium">Unable to reach upstream dataset repositories.</p>
            <p className="text-[12px] opacity-85">
              {error instanceof Error ? error.message : 'Network error'}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-[12px] font-medium cursor-pointer"
            >
              Retry live fetch
            </button>
          </div>
        )}

        {/* Empty Following State */}
        {!isLoading && !error && items.length === 0 && (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] p-8 text-center space-y-2">
            <p className="text-[14px] font-medium text-zinc-900 dark:text-zinc-100">
              No live datasets matched this filter
            </p>
            <p className="text-[13px] text-zinc-500">
              Try clearing the domain filter or switching tabs.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveDomain('all');
                setTab('for-you');
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13px] font-medium cursor-pointer"
            >
              Reset feed
            </button>
          </div>
        )}

        {/* Virtualized Infinite Dataset Feed */}
        {!isLoading && items.length > 0 && (
          <Virtuoso
            useWindowScroll
            data={items}
            overscan={400}
            endReached={() => {
              if (hasNextPage && !isFetchingNextPage) {
                void fetchNextPage();
              }
            }}
            itemContent={(_index, dataset) => (
              <div className="pb-4">
                <DatasetCard
                  dataset={dataset}
                  onAction={(type, ds) => setActiveModal({ type, dataset: ds })}
                />
              </div>
            )}
            components={{
              Footer: () => (
                <div className="py-5 text-center text-[12px] text-zinc-500">
                  {isFetchingNextPage ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Loading more datasets...
                    </span>
                  ) : hasNextPage ? (
                    <button
                      type="button"
                      onClick={() => fetchNextPage()}
                      className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Load more
                    </button>
                  ) : (
                    <span>End of current live window</span>
                  )}
                </div>
              ),
            }}
          />
        )}
      </div>

      <ToolkitModalHost activeModal={activeModal} onClose={() => setActiveModal(null)} />
    </AppShell>
  );
}
