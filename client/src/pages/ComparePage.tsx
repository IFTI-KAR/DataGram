import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Bookmark,
  Check,
  Copy,
  FileDown,
  GitCompareArrows,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useLibraryStore } from '../store/useLibraryStore';
import type { CompareResponse } from '../types/dataset';
import { fetchComparison, fetchFeed } from '../utils/api';
import { CITATION_FORMATS, type CitationFormat, formatBulkCitations } from '../utils/citations';
import { SOURCE_META } from '../utils/domains';
import {
  exportComparisonCsv,
  exportComparisonDocxBlob,
  exportComparisonLatex,
  exportComparisonMarkdown,
  triggerFileDownload,
} from '../utils/exportComparison';

const FOCUS_PRESETS = [
  'Fine-tuning a clinical QA model under 5 GB with commercial-safe licensing',
  'Selecting a balanced tabular classification benchmark for AutoML evaluation',
  'Training a multimodal vision-language model with permissive open licenses',
];

export function ComparePage() {
  const compareQueue = useLibraryStore((s) => s.compareQueue);
  const addToCompare = useLibraryStore((s) => s.addToCompare);
  const removeFromCompare = useLibraryStore((s) => s.removeFromCompare);
  const clearCompare = useLibraryStore((s) => s.clearCompare);
  const savedItems = useLibraryStore((s) => s.savedItems);
  const folders = useLibraryStore((s) => s.folders);

  const [searchText, setSearchText] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [focusPrompt, setFocusPrompt] = useState('');
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [citeFormat, setCiteFormat] = useState<CitationFormat>('bibtex');
  const [copiedCite, setCopiedCite] = useState(false);

  const { data: searchResults, isFetching: searching } = useQuery({
    queryKey: ['compare-inline-search', submittedSearch],
    queryFn: () =>
      fetchFeed({
        q: submittedSearch || undefined,
        tab: 'trending',
        limit: 12,
      }),
    staleTime: 120_000,
  });

  const compareMutation = useMutation({
    mutationFn: () =>
      fetchComparison(
        compareQueue.map((d) => d.id),
        focusPrompt.trim() || undefined
      ),
    onSuccess: (data) => setResult(data),
  });

  const savedList = Object.values(savedItems);

  const handleImportFolder = (folderId: string) => {
    const items = savedList
      .filter((s) => folderId === 'default' || s.folderId === folderId)
      .map((s) => s.dataset);
    for (const ds of items) {
      addToCompare(ds);
    }
  };

  const handleExportDocx = async () => {
    if (!result) return;
    const blob = await exportComparisonDocxBlob(result, compareQueue);
    triggerFileDownload(
      blob,
      'datagram-comparison.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
  };

  const bulkCitationText = formatBulkCitations(compareQueue, citeFormat);
  const citeMeta = CITATION_FORMATS.find((f) => f.id === citeFormat) ?? CITATION_FORMATS[0];

  return (
    <AppShell wide>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[13px] text-zinc-500 mb-1">
              <GitCompareArrows className="w-4 h-4" />
              <span>Benchmark &amp; matrix builder</span>
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              Dataset comparison builder
            </h1>
            <p className="text-[13px] text-zinc-500 mt-0.5">
              Select 2 to 15 live datasets from search or your saved folders, specify an optional
              use-case focus, and export to Word, Markdown, LaTeX, CSV, or bulk citations.
            </p>
          </div>
          {compareQueue.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearCompare();
                setResult(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-[12.5px] text-zinc-600 dark:text-zinc-400 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear queue ({compareQueue.length})
            </button>
          )}
        </div>

        {/* Picker Split: Live Inline Search + Saved Collections */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Inline Live Search */}
          <div className="lg:col-span-2 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSubmittedSearch(searchText);
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="compare-search-input"
                  name="compareSearch"
                  aria-label="Search datasets to add to comparison"
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search live public datasets to add to matrix"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13px] font-medium cursor-pointer"
              >
                Find
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {searching && (
                <div className="col-span-2 py-6 flex items-center justify-center gap-2 text-[12.5px] text-zinc-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Searching live repositories...
                </div>
              )}
              {(searchResults?.items ?? []).map((ds) => {
                const selected = compareQueue.some((q) => q.id === ds.id);
                return (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => (selected ? removeFromCompare(ds.id) : addToCompare(ds))}
                    className={[
                      'flex items-center justify-between gap-2 p-2.5 rounded-xl border text-left transition-colors cursor-pointer',
                      selected
                        ? 'border-orange-500/60 bg-orange-500/10'
                        : 'border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50',
                    ].join(' ')}
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {ds.title}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500 truncate">
                        {SOURCE_META[ds.source].shortName} · {ds.modality} · {ds.license}
                      </p>
                    </div>
                    {selected ? (
                      <Check className="w-4 h-4 text-orange-500 shrink-0" />
                    ) : (
                      <Plus className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Saved Collections Picker */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-4 space-y-3">
            <div className="flex items-center gap-2 text-[13px] font-semibold">
              <Bookmark className="w-4 h-4 text-zinc-500" />
              <span>Import from Saved ({savedList.length})</span>
            </div>

            {savedList.length === 0 ? (
              <p className="text-[12.5px] text-zinc-500 leading-relaxed">
                Bookmark datasets from the feed to organize them in folders and pull entire
                collections into a comparison here.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {folders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => handleImportFolder(folder.id)}
                      className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11.5px] font-medium hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      + {folder.name}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {savedList.map(({ dataset }) => {
                    const selected = compareQueue.some((q) => q.id === dataset.id);
                    return (
                      <button
                        key={dataset.id}
                        type="button"
                        onClick={() =>
                          selected ? removeFromCompare(dataset.id) : addToCompare(dataset)
                        }
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-left text-[12px] cursor-pointer"
                      >
                        <span className="truncate">{dataset.title}</span>
                        {selected ? (
                          <Check className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        ) : (
                          <Plus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Selected Queue + Focus Prompt + Run Button */}
        <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold">
              Selected datasets ({compareQueue.length} / 15)
            </h2>
            <span className="text-[12px] text-zinc-500">Minimum 2 required</span>
          </div>

          {compareQueue.length === 0 ? (
            <p className="text-[13px] text-zinc-500">
              Add at least 2 datasets above or tap Compare on any card in the feed.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {compareQueue.map((ds) => (
                <span
                  key={ds.id}
                  className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[12.5px] font-medium"
                >
                  <span className="max-w-[210px] truncate">{ds.title}</span>
                  <button
                    type="button"
                    onClick={() => removeFromCompare(ds.id)}
                    aria-label={`Remove ${ds.title}`}
                    className="p-0.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-[12px] font-medium text-zinc-600 dark:text-zinc-400">
              Optional use-case focus prompt
            </label>
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder='e.g. "Fine-tuning a clinical QA model under 5 GB"'
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
            />
            <div className="flex flex-wrap gap-1.5">
              {FOCUS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFocusPrompt(preset)}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={compareQueue.length < 2 || compareMutation.isPending}
              onClick={() => compareMutation.mutate()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13.5px] font-medium disabled:opacity-40 cursor-pointer"
            >
              {compareMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-orange-500" />
              )}
              <span>
                {compareMutation.isPending ? 'Generating matrix...' : 'Generate comparison matrix'}
              </span>
            </button>

            {compareMutation.error && (
              <p className="text-[12.5px] text-rose-600 dark:text-rose-400">
                {compareMutation.error instanceof Error
                  ? compareMutation.error.message
                  : 'Comparison failed'}
              </p>
            )}
          </div>
        </section>

        {/* Generated Matrix + Exports */}
        {result && (
          <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#14171d] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold">Comparison Matrix</h2>
                <p className="text-[12px] text-zinc-500">
                  {result.configured
                    ? `Synthesized via ${result.provider}`
                    : 'Live metadata comparison matrix (configure an LLM key for deeper trade-offs)'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportDocx}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[12px] font-medium cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Word (.docx)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportComparisonMarkdown(result, compareQueue),
                      'datagram-comparison.md',
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[12px] font-medium cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportComparisonLatex(result),
                      'datagram-comparison.tex',
                      'application/x-tex;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[12px] font-medium cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  LaTeX (.tex)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      exportComparisonCsv(result),
                      'datagram-comparison.csv',
                      'text/csv;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[12px] font-medium cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  CSV (.csv)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead className="bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
                  <tr>
                    <th className="p-3 font-medium">Dataset</th>
                    <th className="p-3 font-medium">Modality &amp; Task</th>
                    <th className="p-3 font-medium">Size &amp; Splits</th>
                    <th className="p-3 font-medium">Schema / Format</th>
                    <th className="p-3 font-medium">License</th>
                    <th className="p-3 font-medium">Strengths &amp; Limitations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {result.matrix.map((row) => (
                    <tr key={row.datasetId} className="align-top">
                      <td className="p-3 font-medium text-zinc-950 dark:text-zinc-50 min-w-[170px]">
                        <div>{row.title}</div>
                        <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                          {row.source}
                        </div>
                      </td>
                      <td className="p-3 text-zinc-700 dark:text-zinc-300 min-w-[150px]">
                        {row.modalityAndTask}
                      </td>
                      <td className="p-3 font-mono text-[12px] text-zinc-700 dark:text-zinc-300 min-w-[130px]">
                        {row.sizeAndSplits}
                      </td>
                      <td className="p-3 font-mono text-[12px] text-zinc-700 dark:text-zinc-300 min-w-[130px]">
                        {row.schemaFormat}
                      </td>
                      <td className="p-3 text-zinc-700 dark:text-zinc-300 min-w-[130px]">
                        {row.license}
                      </td>
                      <td className="p-3 text-zinc-600 dark:text-zinc-400 min-w-[220px]">
                        {row.strengthsAndLimitations}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 space-y-1.5">
                <h3 className="text-[13px] font-semibold">Recommendation Summary</h3>
                <p className="text-[13px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {result.recommendationSummary}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4 space-y-1.5">
                <h3 className="text-[13px] font-semibold">Gaps &amp; Considerations</h3>
                <ul className="space-y-1.5 text-[12.5px] text-zinc-700 dark:text-zinc-300">
                  {result.gapsAndConsiderations.map((g, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-orange-500">•</span>
                      <span>{g}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Bulk Citations Exporter */}
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold">
                  Bulk Citations ({compareQueue.length} datasets)
                </h3>
                <div className="flex items-center gap-2">
                  <select
                    value={citeFormat}
                    onChange={(e) => setCiteFormat(e.target.value as CitationFormat)}
                    aria-label="Bulk citation format"
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[12px]"
                  >
                    {CITATION_FORMATS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(bulkCitationText);
                      setCopiedCite(true);
                      setTimeout(() => setCopiedCite(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[12px] font-medium cursor-pointer"
                  >
                    {copiedCite ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedCite ? 'Copied' : 'Copy all'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerFileDownload(
                        bulkCitationText,
                        `datagram-citations.${citeMeta.ext}`,
                        `${citeMeta.mime};charset=utf-8`
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[12px] font-medium cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>.{citeMeta.ext}</span>
                  </button>
                </div>
              </div>
              <pre className="rounded-lg bg-zinc-50 dark:bg-zinc-900 p-3 text-[12px] font-mono whitespace-pre-wrap max-h-48 overflow-y-auto text-zinc-700 dark:text-zinc-300">
                {bulkCitationText}
              </pre>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
