import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, Check, Flame, Plus, Radio } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLibraryStore } from '../store/useLibraryStore';
import type { DomainSlug } from '../types/dataset';
import { fetchTrending } from '../utils/api';
import { DOMAINS, SOURCE_META, formatCompactNumber } from '../utils/domains';
import { DomainIcon } from './DomainIcon';

interface RightRailProps {
  onSelectDomain?: (slug: DomainSlug) => void;
}

export function RightRail({ onSelectDomain }: RightRailProps) {
  const followedDomains = useLibraryStore((s) => s.followedDomains);
  const toggleFollowDomain = useLibraryStore((s) => s.toggleFollowDomain);

  const { data: trendingData, isLoading } = useQuery({
    queryKey: ['trending-rail'],
    queryFn: fetchTrending,
    staleTime: 180_000,
  });

  const suggestedDomains = DOMAINS.slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Trending Datasets */}
      <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-500" strokeWidth={1.75} />
            <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
              Trending datasets
            </h2>
          </div>
          <Link
            to="/explore"
            className="text-[12px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            See all
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-11 rounded-lg bg-zinc-100 dark:bg-zinc-800/70" />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {(trendingData?.items ?? []).slice(0, 6).map((ds, idx) => (
              <Link
                key={ds.id}
                to={`/dataset/${encodeURIComponent(ds.id)}`}
                className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0 group"
              >
                <span className="w-5 text-[12px] font-mono tabular-nums text-zinc-400 pt-0.5 shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate group-hover:text-orange-600 dark:group-hover:text-orange-400 transition-colors">
                    {ds.title}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <span>{SOURCE_META[ds.source].shortName}</span>
                    <span>·</span>
                    <span>{ds.modality}</span>
                    {ds.downloads > 0 && (
                      <>
                        <span>·</span>
                        <span>{formatCompactNumber(ds.downloads)} dl</span>
                      </>
                    )}
                    {ds.downloads === 0 && ds.citations > 0 && (
                      <>
                        <span>·</span>
                        <span>{formatCompactNumber(ds.citations)} cit</span>
                      </>
                    )}
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-1" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Suggested Domains */}
      <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
            Suggested domains
          </h2>
          <Link
            to="/domains"
            className="text-[12px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            All 14
          </Link>
        </div>

        <div className="space-y-2.5">
          {suggestedDomains.map((domain) => {
            const following = followedDomains.includes(domain.slug);
            return (
              <div key={domain.slug} className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectDomain?.(domain.slug)}
                  className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${domain.ringFrom}, ${domain.ringTo})`,
                    }}
                  >
                    <DomainIcon slug={domain.slug} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100 truncate group-hover:underline">
                      {domain.name}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {domain.defaultModality}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFollowDomain(domain.slug)}
                  className={[
                    'px-2.5 py-1 rounded-lg text-[12px] font-medium inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer',
                    following
                      ? 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                      : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:opacity-90',
                  ].join(' ')}
                >
                  {following ? (
                    <>
                      <Check className="w-3 h-3" />
                      Following
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      Follow
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Repositories Footer */}
      <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white/70 dark:bg-[#14171d]/70 p-4">
        <div className="flex items-center gap-1.5 text-[12px] font-medium text-zinc-700 dark:text-zinc-300 mb-2">
          <Radio className="w-3.5 h-3.5 text-emerald-500" />
          <span>Live indexed repositories</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              'huggingface',
              'openml',
              'zenodo',
              'dataverse',
              'figshare',
              'dryad',
              'datagov',
              'openalex',
              'kaggle',
            ] as const
          ).map((src) => (
            <Link
              key={src}
              to={`/source/${src}`}
              className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-zinc-100 dark:bg-zinc-800/90 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              {SOURCE_META[src].shortName}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
