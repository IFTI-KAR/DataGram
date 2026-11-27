import {
  Bookmark,
  FileDown,
  Folder,
  FolderPlus,
  GitCompareArrows,
  Tag,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { useLibraryStore } from '../store/useLibraryStore';
import { CITATION_FORMATS, type CitationFormat, formatBulkCitations } from '../utils/citations';
import { SOURCE_META } from '../utils/domains';
import { triggerFileDownload } from '../utils/exportComparison';

export function SavedPage() {
  const navigate = useNavigate();
  const folders = useLibraryStore((s) => s.folders);
  const savedItems = useLibraryStore((s) => s.savedItems);
  const createFolder = useLibraryStore((s) => s.createFolder);
  const deleteFolder = useLibraryStore((s) => s.deleteFolder);
  const unsaveDataset = useLibraryStore((s) => s.unsaveDataset);
  const moveDatasetToFolder = useLibraryStore((s) => s.moveDatasetToFolder);
  const updateDatasetNote = useLibraryStore((s) => s.updateDatasetNote);
  const addToCompare = useLibraryStore((s) => s.addToCompare);

  const [activeFolderId, setActiveFolderId] = useState('default');
  const [newFolderName, setNewFolderName] = useState('');
  const [bulkFormat, setBulkFormat] = useState<CitationFormat>('bibtex');

  const allItems = Object.values(savedItems).sort(
    (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  );
  const visibleItems =
    activeFolderId === 'default'
      ? allItems
      : allItems.filter((item) => item.folderId === activeFolderId);

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const created = createFolder(newFolderName.trim());
    setNewFolderName('');
    setActiveFolderId(created.id);
  };

  const handleCompareFolder = () => {
    for (const item of visibleItems.slice(0, 15)) {
      addToCompare(item.dataset);
    }
    navigate('/compare');
  };

  const handleExportCitations = () => {
    if (visibleItems.length === 0) return;
    const meta = CITATION_FORMATS.find((f) => f.id === bulkFormat) ?? CITATION_FORMATS[0];
    const content = formatBulkCitations(
      visibleItems.map((i) => i.dataset),
      bulkFormat
    );
    triggerFileDownload(content, `datagram-saved.${meta.ext}`, `${meta.mime};charset=utf-8`);
  };

  return (
    <AppShell wide>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[13px] text-zinc-500 mb-1">
              <Bookmark className="w-4 h-4" />
              <span>Library, folders &amp; research notes</span>
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Saved datasets
            </h1>
          </div>

          {visibleItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkFormat}
                onChange={(e) => setBulkFormat(e.target.value as CitationFormat)}
                aria-label="Bulk export format"
                className="px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] text-[12.5px]"
              >
                {CITATION_FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    Cite: {f.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportCitations}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#14171d] text-[12.5px] font-medium cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                Export citations
              </button>
              {visibleItems.length >= 2 && (
                <button
                  type="button"
                  onClick={handleCompareFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[12.5px] font-medium cursor-pointer"
                >
                  <GitCompareArrows className="w-4 h-4" />
                  Compare folder
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
          {/* Folders Column */}
          <aside className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 space-y-3">
            <h2 className="text-[13px] font-semibold">Folders</h2>
            <div className="space-y-1">
              {folders.map((folder) => {
                const count =
                  folder.id === 'default'
                    ? allItems.length
                    : allItems.filter((i) => i.folderId === folder.id).length;
                const active = activeFolderId === folder.id;
                return (
                  <div key={folder.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className={[
                        'flex-1 flex items-center justify-between px-3 py-2 rounded-xl text-[13px] transition-colors cursor-pointer',
                        active
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                      ].join(' ')}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Folder className="w-4 h-4 shrink-0" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span className="font-mono text-[11px] tabular-nums opacity-75">{count}</span>
                    </button>
                    {folder.id !== 'default' && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteFolder(folder.id);
                          if (activeFolderId === folder.id) setActiveFolderId('default');
                        }}
                        aria-label={`Delete folder ${folder.name}`}
                        className="p-2 rounded-lg text-zinc-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateFolder}
              className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex gap-1.5"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[13px]"
              />
              <button
                type="submit"
                aria-label="Create folder"
                className="p-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
              </button>
            </form>
          </aside>

          {/* Saved Dataset Items with Notes & Custom Tags */}
          <div className="lg:col-span-3 space-y-3">
            {visibleItems.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-10 text-center space-y-2">
                <p className="text-[14px] font-medium">No saved datasets in this folder yet</p>
                <p className="text-[13px] text-zinc-500">
                  Bookmark any dataset from the feed or search results to keep notes, tags, and
                  compare benchmarks.
                </p>
                <Link
                  to="/"
                  className="inline-block mt-2 px-4 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13px] font-medium"
                >
                  Discover live datasets
                </Link>
              </div>
            ) : (
              visibleItems.map((entry) => (
                <article
                  key={entry.dataset.id}
                  className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/dataset/${encodeURIComponent(entry.dataset.id)}`}
                        className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50 hover:underline"
                      >
                        {entry.dataset.title}
                      </Link>
                      <p className="text-[12px] font-mono text-zinc-500 mt-0.5">
                        {SOURCE_META[entry.dataset.source].shortName} · {entry.dataset.modality} ·{' '}
                        {entry.dataset.license}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={entry.folderId}
                        onChange={(e) => moveDatasetToFolder(entry.dataset.id, e.target.value)}
                        aria-label="Move dataset to folder"
                        className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[12px]"
                      >
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => unsaveDataset(entry.dataset.id)}
                        aria-label="Remove saved dataset"
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Notes & Custom Tags */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <textarea
                      rows={2}
                      value={entry.note}
                      onChange={(e) => updateDatasetNote(entry.dataset.id, e.target.value)}
                      placeholder="Add personal notes (e.g. preprocessing quirks, license audit, train split size)..."
                      className="md:col-span-2 w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[13px] resize-none"
                    />
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                        <Tag className="w-3 h-3" />
                        <span>Custom tags (comma-separated)</span>
                      </label>
                      <input
                        type="text"
                        value={entry.customTags.join(', ')}
                        onChange={(e) =>
                          updateDatasetNote(
                            entry.dataset.id,
                            entry.note,
                            e.target.value
                              .split(',')
                              .map((t) => t.trim())
                              .filter(Boolean)
                          )
                        }
                        placeholder="eval, clinical, v2"
                        className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-[13px]"
                      />
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
