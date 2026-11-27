import {
  Bookmark,
  Check,
  Code2,
  Database,
  Download,
  ExternalLink,
  GitCompareArrows,
  Heart,
  Quote,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLibraryStore } from '../store/useLibraryStore';
import type { Dataset } from '../types/dataset';
import { DOMAIN_MAP, SOURCE_META, formatCompactNumber, formatRelativeDate } from '../utils/domains';
import { DomainIcon } from './DomainIcon';

export type CardActionType = 'ai-summary' | 'preview' | 'code' | 'cite';

interface DatasetCardProps {
  dataset: Dataset;
  onAction: (action: CardActionType, dataset: Dataset) => void;
}

export function DatasetCard({ dataset, onAction }: DatasetCardProps) {
  const liked = useLibraryStore((s) => s.likedIds.includes(dataset.id));
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const savedItem = useLibraryStore((s) => s.savedItems[dataset.id]);
  const folders = useLibraryStore((s) => s.folders);
  const saveDataset = useLibraryStore((s) => s.saveDataset);
  const unsaveDataset = useLibraryStore((s) => s.unsaveDataset);
  const inCompare = useLibraryStore((s) => s.compareQueue.some((d) => d.id === dataset.id));
  const toggleCompare = useLibraryStore((s) => s.toggleCompareDataset);
  const recordExplored = useLibraryStore((s) => s.recordExplored);

  const [folderMenuOpen, setFolderMenuOpen] = useState(false);

  const domainInfo = DOMAIN_MAP.get(dataset.domain);
  const sourceInfo = SOURCE_META[dataset.source];
  const primaryAuthor = dataset.authors[0] || dataset.publisher;
  const authorInitial = primaryAuthor.charAt(0).toUpperCase() || 'D';

  const scaleBadge =
    dataset.sizeLabel ||
    (dataset.numRows ? `${formatCompactNumber(dataset.numRows)} rows` : null) ||
    (dataset.numFeatures ? `${dataset.numFeatures} cols` : null) ||
    dataset.formats[0]?.toUpperCase();

  const popularityDisplay =
    dataset.downloads > 0
      ? `${formatCompactNumber(dataset.downloads)} downloads`
      : dataset.citations > 0
        ? `${formatCompactNumber(dataset.citations)} citations`
        : dataset.likes > 0
          ? `${formatCompactNumber(dataset.likes)} likes`
          : null;

  return (
    <article className="rounded-2xl border border-zinc-200/85 dark:border-zinc-800/85 bg-white dark:bg-[#14171d] overflow-hidden transition-colors">
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-semibold text-white shrink-0"
            style={{ backgroundColor: sourceInfo.color }}
          >
            {authorInitial}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                {primaryAuthor}
              </span>
              <span className="text-zinc-400 text-[12px]">·</span>
              <span className="text-[12px] text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                {formatRelativeDate(dataset.updatedAt || dataset.publishedAt)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
              <Link
                to={`/source/${dataset.source}`}
                className="hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                {sourceInfo.shortName}
              </Link>
              <span>/</span>
              <Link
                to={`/domain/${dataset.domain}`}
                className="hover:text-zinc-900 dark:hover:text-zinc-100 truncate"
              >
                {domainInfo?.shortName ?? dataset.domain}
              </Link>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleCompare(dataset)}
            title={inCompare ? 'Remove from comparison' : 'Add to comparison builder'}
            className={[
              'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer',
              inCompare
                ? 'bg-orange-500 text-white'
                : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700',
            ].join(' ')}
          >
            {inCompare ? <Check className="w-3 h-3" /> : <GitCompareArrows className="w-3 h-3" />}
            <span>{inCompare ? 'Queued' : 'Compare'}</span>
          </button>
          <a
            href={dataset.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open upstream repository"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Domain-Themed Visual Dataset Cover */}
      <Link
        to={`/dataset/${encodeURIComponent(dataset.id)}`}
        onClick={() => recordExplored(dataset)}
        className="block relative mx-3 rounded-xl overflow-hidden border border-zinc-900/10 dark:border-white/10 group"
        style={{
          background: `linear-gradient(150deg, ${domainInfo?.coverAccent ?? '#334155'} 0%, ${domainInfo?.coverSecondary ?? '#0f172a'} 100%)`,
        }}
      >
        {/* Subtle technical specimen grid */}
        <div
          className="absolute inset-0 opacity-[0.14] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative p-4 sm:p-5 text-white flex flex-col justify-between min-h-[212px]">
          {/* Top live status badges */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/35 backdrop-blur-xs text-[11px] font-mono">
                <DomainIcon slug={dataset.domain} className="w-3 h-3" />
                {dataset.modality}
              </span>
              {scaleBadge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/35 backdrop-blur-xs text-[11px] font-mono tabular-nums">
                  <Database className="w-3 h-3 opacity-80" />
                  {scaleBadge}
                </span>
              )}
              {dataset.hasLivePreview && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-300/35 text-emerald-100 text-[11px] font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                  Live preview
                </span>
              )}
            </div>

            {dataset.commercialFriendly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-medium">
                <ShieldCheck className="w-3 h-3" />
                Commercial OK
              </span>
            )}
          </div>

          {/* Center Headline & Description */}
          <div className="my-4">
            <h3 className="text-[18px] leading-snug font-semibold tracking-tight text-white line-clamp-2 group-hover:underline decoration-white/60 underline-offset-2">
              {dataset.title}
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-white/85 line-clamp-3">
              {dataset.description}
            </p>
          </div>

          {/* Bottom Metadata Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/15 text-[11px] font-mono text-white/85 tabular-nums">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-black/30 truncate max-w-[140px]">
                {dataset.license}
              </span>
              {dataset.formats.slice(0, 2).map((fmt) => (
                <span key={fmt} className="uppercase opacity-80">
                  {fmt}
                </span>
              ))}
            </div>
            {popularityDisplay && (
              <span className="inline-flex items-center gap-1 shrink-0">
                <Download className="w-3 h-3 opacity-75" />
                {popularityDisplay}
              </span>
            )}
          </div>
        </div>
      </Link>

      {/* Instagram-style 1-Tap Toolkit Action Bar */}
      <div className="px-3.5 pt-2.5 pb-3">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => toggleLike(dataset.id)}
              aria-label="Like dataset"
              className={[
                'inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
                liked
                  ? 'text-rose-500 bg-rose-500/10'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 hover:text-zinc-950 dark:hover:text-zinc-100',
              ].join(' ')}
            >
              <Heart
                className="w-4 h-4"
                fill={liked ? 'currentColor' : 'none'}
                strokeWidth={1.75}
              />
              <span className="tabular-nums text-[12px]">
                {formatCompactNumber(dataset.likes + (liked ? 1 : 0))}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                recordExplored(dataset);
                onAction('ai-summary', dataset);
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-orange-500" strokeWidth={1.75} />
              <span>AI Summary</span>
            </button>

            <button
              type="button"
              onClick={() => {
                recordExplored(dataset);
                onAction('preview', dataset);
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Preview</span>
            </button>

            <button
              type="button"
              onClick={() => {
                recordExplored(dataset);
                onAction('code', dataset);
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Code</span>
            </button>

            <button
              type="button"
              onClick={() => onAction('cite', dataset)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
            >
              <Quote className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Cite</span>
            </button>
          </div>

          {/* Save / Folder Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (savedItem) {
                  setFolderMenuOpen((o) => !o);
                } else {
                  saveDataset(dataset, 'default');
                }
              }}
              aria-label={savedItem ? 'Manage saved dataset' : 'Save dataset'}
              className={[
                'p-1.5 rounded-lg transition-colors cursor-pointer',
                savedItem
                  ? 'text-zinc-950 dark:text-zinc-50 bg-zinc-100 dark:bg-zinc-800'
                  : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800',
              ].join(' ')}
            >
              <Bookmark
                className="w-4 h-4"
                fill={savedItem ? 'currentColor' : 'none'}
                strokeWidth={1.75}
              />
            </button>

            {folderMenuOpen && savedItem && (
              <div className="absolute right-0 bottom-10 z-20 w-44 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#191d24] shadow-lg p-1.5 text-[12px]">
                <p className="px-2 py-1 text-[11px] font-medium text-zinc-400">Save to folder</p>
                {folders.map((folder) => (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => {
                      saveDataset(dataset, folder.id);
                      setFolderMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left cursor-pointer"
                  >
                    <span className="truncate">{folder.name}</span>
                    {savedItem.folderId === folder.id && (
                      <Check className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    )}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    unsaveDataset(dataset.id);
                    setFolderMenuOpen(false);
                  }}
                  className="w-full mt-1 pt-1 border-t border-zinc-100 dark:border-zinc-800 px-2 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-left cursor-pointer"
                >
                  Remove from saved
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tasks & Tags Strip */}
        {dataset.tasks.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2 px-1">
            {dataset.tasks.slice(0, 3).map((task) => (
              <Link
                key={task}
                to={`/search?task=${encodeURIComponent(task)}`}
                className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                #{task.toLowerCase().replace(/\s+/g, '-')}
              </Link>
            ))}
            {dataset.doi && (
              <span className="ml-auto text-[10px] font-mono text-zinc-400 truncate max-w-[165px]">
                DOI: {dataset.doi}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
