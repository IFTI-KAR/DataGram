import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronLeft, ChevronRight, Filter, Pause, Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { DomainInfo, DomainSlug } from '../types/dataset';
import { fetchFeed } from '../utils/api';
import { DOMAINS, SOURCE_META, formatCompactNumber } from '../utils/domains';
import { DomainIcon } from './DomainIcon';

interface StoriesBarProps {
  activeDomain: DomainSlug | 'all';
  onFilterDomain: (slug: DomainSlug | 'all') => void;
}

const SLIDE_DURATION_MS = 5500;

export function StoriesBar({ activeDomain, onFilterDomain }: StoriesBarProps) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const activeStory: DomainInfo | null = viewerIndex != null ? DOMAINS[viewerIndex] : null;

  const { data: storyFeed, isLoading: storyLoading } = useQuery({
    queryKey: ['story-preview', activeStory?.slug],
    queryFn: () =>
      fetchFeed({
        domain: activeStory?.slug,
        limit: 4,
        tab: 'trending',
      }),
    enabled: Boolean(activeStory),
    staleTime: 300_000,
  });

  useEffect(() => {
    if (viewerIndex == null || paused) return;
    setProgress(0);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / SLIDE_DURATION_MS) * 100);
      setProgress(pct);
      if (elapsed >= SLIDE_DURATION_MS) {
        setViewerIndex((prev) => {
          if (prev == null) return null;
          return prev + 1 < DOMAINS.length ? prev + 1 : null;
        });
      }
    }, 60);

    return () => window.clearInterval(timer);
  }, [viewerIndex, paused]);

  useEffect(() => {
    if (viewerIndex == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerIndex(null);
      if (e.key === 'ArrowRight') {
        setViewerIndex((prev) => (prev != null && prev + 1 < DOMAINS.length ? prev + 1 : null));
      }
      if (e.key === 'ArrowLeft') {
        setViewerIndex((prev) => (prev != null && prev > 0 ? prev - 1 : prev));
      }
      if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerIndex]);

  return (
    <>
      <div className="relative">
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-2 pt-1 px-0.5">
          {DOMAINS.map((domain, idx) => {
            const isSelected = activeDomain === domain.slug;
            return (
              <div key={domain.slug} className="flex flex-col items-center w-[68px] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPaused(false);
                    setViewerIndex(idx);
                  }}
                  title={`Open ${domain.name} story`}
                  className="group relative p-[2.5px] rounded-full transition-transform active:scale-95 cursor-pointer"
                  style={{
                    background: isSelected
                      ? `linear-gradient(135deg, ${domain.ringFrom}, ${domain.ringTo})`
                      : `linear-gradient(135deg, ${domain.ringFrom}, ${domain.ringTo})`,
                    boxShadow: isSelected
                      ? `0 0 0 2px var(--tw-ring-offset-color, #ffffff)`
                      : undefined,
                  }}
                >
                  <div className="w-[56px] h-[56px] rounded-full bg-zinc-50 dark:bg-[#0d0f12] p-[2.5px]">
                    <div
                      className="w-full h-full rounded-full flex items-center justify-center text-white"
                      style={{
                        background: `linear-gradient(145deg, ${domain.coverAccent}, ${domain.coverSecondary})`,
                      }}
                    >
                      <DomainIcon slug={domain.slug} className="w-5 h-5" />
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onFilterDomain(isSelected ? 'all' : domain.slug)}
                  className={[
                    'mt-1.5 text-[11px] leading-tight text-center truncate w-full px-0.5 rounded cursor-pointer',
                    isSelected
                      ? 'font-semibold text-orange-600 dark:text-orange-400'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100',
                  ].join(' ')}
                >
                  {domain.shortName}
                </button>
              </div>
            );
          })}
        </div>

        {activeDomain !== 'all' && (
          <div className="mt-1 flex items-center justify-between px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-[12px]">
            <span className="text-zinc-600 dark:text-zinc-300">
              Filtered by{' '}
              <strong className="font-medium text-zinc-950 dark:text-zinc-50">
                {DOMAINS.find((d) => d.slug === activeDomain)?.name}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onFilterDomain('all')}
              className="text-orange-600 dark:text-orange-400 font-medium hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        )}
      </div>

      {/* Auto-Advancing Story Viewer Modal */}
      {activeStory &&
        viewerIndex != null &&
        createPortal(
          <div
            className="fixed inset-0 z-50 h-dvh w-screen bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`${activeStory.name} Story`}
          >
            <div className="relative w-full max-w-[430px] rounded-3xl overflow-hidden bg-[#12151c] text-zinc-100 border border-white/10 shadow-2xl">
              {/* Progress Segments */}
              <div className="grid grid-cols-14 gap-1 px-3.5 pt-3">
                {DOMAINS.map((d, i) => (
                  <div key={d.slug} className="h-[2.5px] rounded-full bg-white/20 overflow-hidden">
                    <div
                      className="h-full bg-white transition-[width] duration-75"
                      style={{
                        width: i < viewerIndex ? '100%' : i === viewerIndex ? `${progress}%` : '0%',
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Story Header */}
              <div className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${activeStory.ringFrom}, ${activeStory.ringTo})`,
                    }}
                  >
                    <DomainIcon slug={activeStory.slug} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold truncate">{activeStory.name}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{activeStory.tagline}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    aria-label={paused ? 'Resume story' : 'Pause story'}
                    className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                  >
                    {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewerIndex(null)}
                    aria-label="Close story"
                    className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Domain Banner + Live Datasets in Story */}
              <div
                className="mx-4 rounded-2xl p-4 border border-white/10"
                style={{
                  background: `linear-gradient(145deg, ${activeStory.coverAccent}33, ${activeStory.coverSecondary}66)`,
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-300 mb-3">
                  <span>LIVE PUBLIC DATASETS</span>
                  <span>
                    {viewerIndex + 1} / {DOMAINS.length}
                  </span>
                </div>

                {storyLoading ? (
                  <div className="space-y-2.5">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-16 rounded-xl bg-white/10" />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {(storyFeed?.items ?? []).slice(0, 3).map((ds) => (
                      <Link
                        key={ds.id}
                        to={`/dataset/${encodeURIComponent(ds.id)}`}
                        onClick={() => setViewerIndex(null)}
                        className="block rounded-xl bg-black/35 hover:bg-black/50 border border-white/10 p-3 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] font-medium text-white truncate">{ds.title}</p>
                          <ArrowRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        </div>
                        <p className="text-[11px] text-zinc-300 line-clamp-1 mt-0.5">
                          {ds.description}
                        </p>
                        <div className="flex items-center gap-2 mt-2 text-[10px] font-mono text-zinc-400 tabular-nums">
                          <span>{SOURCE_META[ds.source].shortName}</span>
                          <span>·</span>
                          <span>{ds.license}</span>
                          {ds.downloads > 0 && (
                            <>
                              <span>·</span>
                              <span>{formatCompactNumber(ds.downloads)} downloads</span>
                            </>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="p-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={viewerIndex === 0}
                    onClick={() => setViewerIndex((i) => (i != null && i > 0 ? i - 1 : i))}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-35 cursor-pointer"
                    aria-label="Previous story"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewerIndex((i) => (i != null && i + 1 < DOMAINS.length ? i + 1 : null))
                    }
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/15 cursor-pointer"
                    aria-label="Next story"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onFilterDomain(activeStory.slug);
                    setViewerIndex(null);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-zinc-950 font-medium text-[13px] hover:bg-zinc-200 transition-colors cursor-pointer"
                >
                  <Filter className="w-4 h-4" />
                  Filter feed to {activeStory.shortName}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
