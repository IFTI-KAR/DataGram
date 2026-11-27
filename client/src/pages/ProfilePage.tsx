import { useQuery } from '@tanstack/react-query';
import { Check, Copy, FileDown, History, Newspaper, User } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useLibraryStore } from '../store/useLibraryStore';
import { fetchFeed } from '../utils/api';
import { DOMAIN_MAP, SOURCE_META } from '../utils/domains';
import { triggerFileDownload } from '../utils/exportComparison';

export function ProfilePage() {
  const likedIds = useLibraryStore((s) => s.likedIds);
  const savedItems = useLibraryStore((s) => s.savedItems);
  const followedDomains = useLibraryStore((s) => s.followedDomains);
  const exploredHistory = useLibraryStore((s) => s.exploredHistory);
  const digestFrequency = useLibraryStore((s) => s.digestFrequency);
  const setDigestFrequency = useLibraryStore((s) => s.setDigestFrequency);

  const [copiedDigest, setCopiedDigest] = useState(false);

  const { data: digestFeed } = useQuery({
    queryKey: ['profile-digest', followedDomains.join(',')],
    queryFn: () =>
      fetchFeed({
        tab: 'latest',
        domains: followedDomains.length > 0 ? followedDomains : undefined,
        limit: 8,
      }),
    staleTime: 300_000,
  });

  const savedArray = Object.values(savedItems);
  const digestTitle =
    digestFrequency === 'daily'
      ? 'Datagram Daily Dataset Digest'
      : 'Datagram Weekly Dataset Digest';

  const digestMarkdown = [
    `# ${digestTitle}`,
    `Generated: ${new Date().toUTCString()}`,
    `Followed Domains: ${followedDomains.map((d) => DOMAIN_MAP.get(d)?.name ?? d).join(', ') || 'All'}`,
    '',
    '## Fresh Releases in Your Followed Domains',
    ...(digestFeed?.items ?? [])
      .slice(0, 6)
      .map(
        (ds) =>
          `- **${ds.title}** (${SOURCE_META[ds.source].shortName} · ${ds.modality} · ${ds.license}) — ${ds.url}`
      ),
    '',
    `## Recently Explored (${exploredHistory.length})`,
    ...exploredHistory
      .slice(0, 8)
      .map(
        (e) =>
          `- **${e.dataset.title}** (${SOURCE_META[e.dataset.source].shortName}) — ${e.dataset.url}`
      ),
    '',
    `## Saved Library (${savedArray.length})`,
    ...savedArray
      .slice(0, 10)
      .map(
        (s) => `- **${s.dataset.title}**${s.note ? ` — Note: ${s.note}` : ''} (${s.dataset.url})`
      ),
    '',
  ].join('\n');

  return (
    <AppShell wide>
      <div className="space-y-6">
        <div>
          <div className="flex items-center gap-2 text-[13px] text-zinc-500 mb-1">
            <User className="w-4 h-4" />
            <span>Research workspace &amp; digests</span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            Profile
          </h1>
        </div>

        {/* Workspace Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Datasets explored', value: exploredHistory.length },
            { label: 'Saved in library', value: savedArray.length },
            { label: 'Liked datasets', value: likedIds.length },
            { label: 'Followed domains', value: followedDomains.length },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4"
            >
              <p className="text-[12px] text-zinc-500">{stat.label}</p>
              <p className="text-[24px] font-semibold font-mono tabular-nums mt-1 text-zinc-950 dark:text-zinc-50">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Daily / Weekly Digest Builder */}
        <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-orange-500" />
              <h2 className="text-[15px] font-semibold">Daily &amp; Weekly Digest</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
                {(['daily', 'weekly'] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setDigestFrequency(freq)}
                    className={[
                      'px-3 py-1 rounded-lg text-[12px] font-medium capitalize cursor-pointer',
                      digestFrequency === freq
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50'
                        : 'text-zinc-500',
                    ].join(' ')}
                  >
                    {freq}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(digestMarkdown);
                  setCopiedDigest(true);
                  setTimeout(() => setCopiedDigest(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[12px] font-medium cursor-pointer"
              >
                {copiedDigest ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedDigest ? 'Copied' : 'Copy Markdown'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    digestMarkdown,
                    `datagram-${digestFrequency}-digest.md`,
                    'text/markdown;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[12px] font-medium cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Download .md</span>
              </button>
            </div>
          </div>

          <pre className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-4 text-[12px] font-mono whitespace-pre-wrap max-h-72 overflow-y-auto text-zinc-700 dark:text-zinc-300">
            {digestMarkdown}
          </pre>
        </section>

        {/* Recently Explored Datasets */}
        <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-zinc-500" />
            <h2 className="text-[15px] font-semibold">Recently explored datasets</h2>
          </div>

          {exploredHistory.length === 0 ? (
            <p className="text-[13px] text-zinc-500">
              Open any dataset card, live preview, or code loader to track your exploration history
              here.
            </p>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {exploredHistory.slice(0, 15).map((entry) => (
                <Link
                  key={entry.dataset.id}
                  to={`/dataset/${encodeURIComponent(entry.dataset.id)}`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium truncate text-zinc-900 dark:text-zinc-100">
                      {entry.dataset.title}
                    </p>
                    <p className="text-[11.5px] font-mono text-zinc-500">
                      {SOURCE_META[entry.dataset.source].shortName} · {entry.dataset.modality} ·{' '}
                      {entry.dataset.license}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400 shrink-0 tabular-nums">
                    {new Date(entry.exploredAt).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
