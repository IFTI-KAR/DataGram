import { ArrowUpRight, Check, Grid2x2, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { DomainIcon } from '../components/DomainIcon';
import { useLibraryStore } from '../store/useLibraryStore';
import { DOMAINS } from '../utils/domains';

export function DomainsPage() {
  const followedDomains = useLibraryStore((s) => s.followedDomains);
  const toggleFollowDomain = useLibraryStore((s) => s.toggleFollowDomain);

  return (
    <AppShell wide>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2 text-[13px] text-zinc-500 mb-1">
            <Grid2x2 className="w-4 h-4" />
            <span>14 research domains &amp; modalities</span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Domains
          </h1>
          <p className="text-[13px] text-zinc-500 mt-0.5">
            Follow domains to tailor your Following feed tab and weekly dataset digest.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DOMAINS.map((domain) => {
            const following = followedDomains.includes(domain.slug);
            return (
              <article
                key={domain.slug}
                className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
                      style={{
                        background: `linear-gradient(135deg, ${domain.ringFrom}, ${domain.ringTo})`,
                      }}
                    >
                      <DomainIcon slug={domain.slug} className="w-5 h-5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFollowDomain(domain.slug)}
                      className={[
                        'inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors cursor-pointer',
                        following
                          ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                          : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950',
                      ].join(' ')}
                    >
                      {following ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Following
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Follow
                        </>
                      )}
                    </button>
                  </div>

                  <div>
                    <h2 className="text-[16px] font-semibold text-zinc-950 dark:text-zinc-50">
                      {domain.name}
                    </h2>
                    <p className="text-[13px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      {domain.tagline}
                    </p>
                  </div>
                </div>

                <Link
                  to={`/domain/${domain.slug}`}
                  className="inline-flex items-center justify-between pt-3 border-t border-zinc-100 dark:border-zinc-800/80 text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-50"
                >
                  <span>Browse live {domain.shortName} datasets</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
