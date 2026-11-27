import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  FileDown,
  Loader2,
  Quote,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Table2,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Dataset, DatasetPreview } from '../types/dataset';
import { fetchAiBreakdown, fetchDatasetPreview, streamDatasetChatRequest } from '../utils/api';
import {
  CITATION_FORMATS,
  type CitationFormat,
  formatCitation,
  formatInTextCitation,
} from '../utils/citations';
import { generateCodeSnippets, type CodeLoaderTab } from '../utils/codeSnippets';
import { formatBytes, formatCompactNumber } from '../utils/domains';
import { triggerFileDownload } from '../utils/exportComparison';
import { MarkdownMessage } from './MarkdownMessage';

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 text-emerald-500" />
      ) : (
        <Copy className="w-3.5 h-3.5" />
      )}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#14171d] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-zinc-950 dark:text-zinc-50 truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[12px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

/* ===========================
   1. LIVE DATA PREVIEW PANEL
   =========================== */
export function LivePreviewPanel({
  dataset,
  initialPreview,
}: {
  dataset: Dataset;
  initialPreview?: DatasetPreview | null;
}) {
  const [selectedConfig, setSelectedConfig] = useState<string | undefined>(
    initialPreview?.activeConfig
  );
  const [selectedSplit, setSelectedSplit] = useState<string | undefined>(
    initialPreview?.activeSplit
  );
  const [expandedCell, setExpandedCell] = useState<string | null>(null);

  const {
    data: preview,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['dataset-preview', dataset.id, selectedConfig ?? '', selectedSplit ?? ''],
    queryFn: () => fetchDatasetPreview(dataset.id, selectedConfig, selectedSplit),
    staleTime: 300_000,
  });

  if (isLoading) {
    return (
      <div className="py-12 flex flex-col items-center justify-center gap-2 text-zinc-500">
        <Loader2 className="w-5 h-5 animate-spin" />
        <p className="text-[13px]">Fetching live splits, schema, and sample rows...</p>
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-[13px] text-zinc-500">
        Unable to load live preview right now. Visit the upstream repository at{' '}
        <a href={dataset.url} target="_blank" rel="noreferrer" className="underline">
          {dataset.publisher}
        </a>
        .
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Split & Scale Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px] font-mono tabular-nums">
          {preview.totalRows != null && (
            <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
              {preview.totalRows.toLocaleString('en-US')} total rows
            </span>
          )}
          {preview.totalSizeBytes != null && (
            <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
              {formatBytes(preview.totalSizeBytes)}
            </span>
          )}
          {preview.columns.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
              {preview.columns.length} columns
            </span>
          )}
          {preview.files.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
              {preview.files.length} files
            </span>
          )}
        </div>

        {preview.splits.length > 1 && (
          <select
            value={`${preview.activeConfig ?? ''}::${preview.activeSplit ?? ''}`}
            onChange={(e) => {
              const [cfg, spl] = e.target.value.split('::');
              setSelectedConfig(cfg || undefined);
              setSelectedSplit(spl || undefined);
            }}
            aria-label="Select dataset split"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-[13px]"
          >
            {preview.splits.map((s) => (
              <option key={`${s.config ?? ''}-${s.name}`} value={`${s.config ?? ''}::${s.name}`}>
                {s.config ? `${s.config} / ` : ''}
                {s.name}
                {s.numRows ? ` (${formatCompactNumber(s.numRows)} rows)` : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {preview.note && (
        <p className="text-[12px] text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800 rounded-xl px-3.5 py-2.5">
          {preview.note}
        </p>
      )}

      {/* Splits Breakdown Chips */}
      {preview.splits.length > 0 && (
        <div>
          <h4 className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">Splits</h4>
          <div className="flex flex-wrap gap-2">
            {preview.splits.slice(0, 12).map((s) => {
              const active =
                s.name === preview.activeSplit &&
                (!preview.activeConfig || s.config === preview.activeConfig);
              return (
                <button
                  key={`${s.config ?? ''}-${s.name}`}
                  type="button"
                  onClick={() => {
                    setSelectedConfig(s.config);
                    setSelectedSplit(s.name);
                  }}
                  className={[
                    'px-2.5 py-1.5 rounded-lg text-[12px] font-mono tabular-nums border transition-colors cursor-pointer',
                    active
                      ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800',
                  ].join(' ')}
                >
                  {s.config && s.config !== 'default' ? `${s.config}/` : ''}
                  {s.name}
                  {s.numRows != null ? ` · ${formatCompactNumber(s.numRows)}` : ''}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Column Schema Explorer */}
      {preview.columns.length > 0 && (
        <div>
          <h4 className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
            Schema ({preview.columns.length} columns)
          </h4>
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
            {preview.columns.map((col) => (
              <div
                key={col.name}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-[12px] font-mono"
              >
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{col.name}</span>
                <span className="text-zinc-400">{col.type}</span>
                {col.isTarget && (
                  <span className="px-1 py-0.2 rounded bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px]">
                    target
                  </span>
                )}
                {col.missingCount != null && col.missingCount > 0 && (
                  <span className="text-amber-600 dark:text-amber-400 text-[10px]">
                    {col.missingCount} null
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Real Sample Rows Table */}
      {preview.rows.length > 0 && (
        <div>
          <h4 className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
            Sample rows ({preview.rows.length} live rows)
          </h4>
          <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead className="bg-zinc-100/90 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 font-mono">
                <tr>
                  <th className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 w-10">
                    #
                  </th>
                  {preview.columns.slice(0, 10).map((col) => (
                    <th
                      key={col.name}
                      className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 whitespace-nowrap font-medium"
                    >
                      {col.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {preview.rows.slice(0, 15).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                  >
                    <td className="px-3 py-2 font-mono text-zinc-400 tabular-nums align-top">
                      {rIdx}
                    </td>
                    {preview.columns.slice(0, 10).map((col) => {
                      const raw = row[col.name];
                      const str =
                        raw == null ? 'null' : typeof raw === 'string' ? raw : JSON.stringify(raw);
                      return (
                        <td
                          key={col.name}
                          onClick={() => setExpandedCell(str)}
                          title="Click to inspect full cell value"
                          className="px-3 py-2 max-w-[240px] truncate text-zinc-800 dark:text-zinc-200 align-top cursor-pointer"
                        >
                          {str.slice(0, 140)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {expandedCell && (
            <div className="mt-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-mono text-zinc-500">Cell value inspector</span>
                <button
                  type="button"
                  onClick={() => setExpandedCell(null)}
                  className="text-[11px] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <pre className="text-[12px] font-mono whitespace-pre-wrap break-words max-h-48 overflow-y-auto text-zinc-800 dark:text-zinc-200">
                {expandedCell}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* File Manifest */}
      {preview.files.length > 0 && (
        <div>
          <h4 className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400 mb-2">
            Files &amp; distributions ({preview.files.length})
          </h4>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {preview.files.slice(0, 20).map((f, i) => (
              <div
                key={`${f.name}-${i}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[12px] bg-white dark:bg-[#14171d]"
              >
                <div className="min-w-0">
                  <p className="font-mono text-zinc-900 dark:text-zinc-100 truncate">{f.name}</p>
                  <p className="text-[11px] text-zinc-500 font-mono">
                    {[f.format?.toUpperCase(), f.sizeBytes ? formatBytes(f.sizeBytes) : null]
                      .filter(Boolean)
                      .join(' · ') || 'Resource'}
                  </p>
                </div>
                {f.downloadUrl && (
                  <a
                    href={f.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Get</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ===========================
   2. AI BREAKDOWN PANEL & MODAL
   =========================== */
export function AiBreakdownPanel({ dataset }: { dataset: Dataset }) {
  const [level, setLevel] = useState<'eli5' | 'practitioner' | 'researcher'>('practitioner');
  const [speaking, setSpeaking] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['ai-breakdown', dataset.id, level],
    queryFn: () => fetchAiBreakdown(dataset.id, level),
    staleTime: 600_000,
  });

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const fullText = data
    ? [
        `${dataset.title} (${level})`,
        data.summary,
        `Schema & Splits: ${data.schemaAndSplits}`,
        `Best Use Cases:\n- ${data.bestUseCases.join('\n- ')}`,
        `License & Commercial Safety: ${data.licenseAndCommercialSafety}`,
        `Biases & Limitations:\n- ${data.biasesAndLimitations.join('\n- ')}`,
      ].join('\n\n')
    : '';

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !fullText) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(fullText);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
          {(
            [
              ['eli5', 'ELI5'],
              ['practitioner', 'Practitioner'],
              ['researcher', 'Researcher'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLevel(id)}
              className={[
                'px-3 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
                level === id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>

        {data && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleSpeech}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            >
              {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{speaking ? 'Stop' : 'Listen'}</span>
            </button>
            <CopyButton text={fullText} label="Copy summary" />
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-500">
          <Loader2 className="w-5 h-5 animate-spin" />
          <p className="text-[13px]">Reading dataset card, schema, and live stats...</p>
        </div>
      ) : error || !data ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-[13px] text-rose-600 dark:text-rose-300">
          Could not generate breakdown right now. Please try again.
        </div>
      ) : (
        <div className="space-y-4 text-[13px] leading-relaxed">
          {!data.configured && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[12px] text-amber-800 dark:text-amber-300">
              Showing live metadata synthesis. Set <code className="font-mono">LLM_API_KEY</code>,{' '}
              <code className="font-mono">GROQ_API_KEYS</code>, or{' '}
              <code className="font-mono">GEMINI_API_KEY</code> on the server for full LLM README
              analysis.
            </div>
          )}

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100">
                Overview
              </span>
              <span className="text-[11px] font-mono text-zinc-500">{data.quickStats}</span>
            </div>
            <p className="text-zinc-700 dark:text-zinc-300">{data.summary}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3.5">
              <h4 className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5 flex items-center gap-1.5">
                <Table2 className="w-3.5 h-3.5 text-zinc-500" />
                Schema &amp; Splits
              </h4>
              <p className="text-zinc-600 dark:text-zinc-400 text-[12.5px]">
                {data.schemaAndSplits}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3.5">
              <h4 className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                License &amp; Commercial Safety
              </h4>
              <p className="text-zinc-600 dark:text-zinc-400 text-[12.5px]">
                {data.licenseAndCommercialSafety}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3.5">
            <h4 className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
              Best Use Cases
            </h4>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-300 text-[12.5px]">
              {data.bestUseCases.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-orange-500 mt-1">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 p-3.5">
            <h4 className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100 mb-2 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              Biases &amp; Limitations
            </h4>
            <ul className="space-y-1.5 text-zinc-600 dark:text-zinc-300 text-[12.5px]">
              {data.biasesAndLimitations.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-amber-500 mt-1">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

/* ===========================
   3. CODE LOADER PANEL & MODAL
   =========================== */
export function CodeLoaderPanel({
  dataset,
  preview,
}: {
  dataset: Dataset;
  preview?: DatasetPreview | null;
}) {
  const snippets = generateCodeSnippets(dataset, preview);
  const [activeTab, setActiveTab] = useState<CodeLoaderTab>(
    dataset.source === 'huggingface' ? 'hf' : 'pandas'
  );
  const current = snippets.find((s) => s.id === activeTab) ?? snippets[0];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {snippets.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveTab(s.id)}
              className={[
                'px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
                activeTab === s.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100',
              ].join(' ')}
            >
              {s.label}
            </button>
          ))}
        </div>
        <CopyButton text={current.code} label="Copy snippet" />
      </div>

      <div className="rounded-xl bg-[#0e1116] text-zinc-100 border border-zinc-800 p-4 overflow-x-auto">
        <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 mb-2">
          <span>{current.label}</span>
          <span>{current.language}</span>
        </div>
        <pre className="text-[12.5px] leading-relaxed font-mono whitespace-pre">
          <code>{current.code}</code>
        </pre>
      </div>
    </div>
  );
}

/* ===========================
   4. CITATION PANEL & MODAL
   =========================== */
export function CitationPanel({ dataset }: { dataset: Dataset }) {
  const [format, setFormat] = useState<CitationFormat>('apa');
  const citationText = formatCitation(dataset, format);
  const inText = formatInTextCitation(dataset, format);
  const meta = CITATION_FORMATS.find((f) => f.id === format) ?? CITATION_FORMATS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {CITATION_FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFormat(f.id)}
            className={[
              'px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer',
              format === f.id
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700',
            ].join(' ')}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[12px] font-medium text-zinc-500">{meta.label} Reference</span>
          <div className="flex items-center gap-1.5">
            <CopyButton text={citationText} label="Copy" />
            <button
              type="button"
              onClick={() =>
                triggerFileDownload(
                  citationText,
                  `${dataset.id}.${meta.ext}`,
                  `${meta.mime};charset=utf-8`
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>.{meta.ext}</span>
            </button>
          </div>
        </div>
        <pre className="text-[12.5px] font-mono whitespace-pre-wrap break-words text-zinc-800 dark:text-zinc-200 leading-relaxed">
          {citationText}
        </pre>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
        <div>
          <p className="text-[11px] text-zinc-500">In-text citation</p>
          <p className="text-[13px] font-mono text-zinc-900 dark:text-zinc-100">{inText}</p>
        </div>
        <CopyButton text={inText} label="Copy in-text" />
      </div>
    </div>
  );
}

/* ===========================
   5. ASK THIS DATASET (SSE CHAT)
   =========================== */
const STARTER_PROMPTS = [
  'Is this safe for commercial training?',
  'Write a PyTorch DataLoader & preprocessing script',
  'What biases or missing values should I watch out for?',
  'Summarize the columns and split sizes for fine-tuning',
];

interface UiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  isError?: boolean;
}

export function AskDatasetChat({ dataset }: { dataset: Dataset }) {
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [providerLabel, setProviderLabel] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendQuestion = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || streaming) return;

    const cleanHistory = messages
      .filter((m) => !m.isError && m.content.trim().length > 0)
      .slice(-10)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 10_000),
      }));

    setMessages((prev) => [
      ...prev,
      { role: 'user', content: trimmed },
      { role: 'assistant', content: '' },
    ]);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamDatasetChatRequest({
        datasetId: dataset.id,
        question: trimmed,
        history: cleanHistory,
        signal: controller.signal,
        onMeta: (m) => setProviderLabel(m.configured ? m.provider : 'Metadata fallback'),
        onDelta: (chunk) => {
          setMessages((curr) => {
            const copy = [...curr];
            const last = copy[copy.length - 1];
            if (last && last.role === 'assistant') {
              copy[copy.length - 1] = { ...last, content: last.content + chunk };
            }
            return copy;
          });
        },
      });
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setMessages((curr) => {
          const copy = [...curr];
          copy[copy.length - 1] = {
            role: 'assistant',
            content: `Error: ${err instanceof Error ? err.message : 'Unable to stream response.'}`,
            isError: true,
          };
          return copy;
        });
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-zinc-500">
        <span>Grounded in dataset README, schema, splits, and sample rows</span>
        {providerLabel && (
          <span className="font-mono text-[11px] truncate max-w-[260px]">{providerLabel}</span>
        )}
      </div>

      {messages.length === 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendQuestion(prompt)}
              className="text-left px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-[12.5px] text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div className="space-y-3 max-h-[540px] overflow-y-auto overflow-x-hidden pr-1">
          {messages.map((m, i) => (
            <div
              key={i}
              className={[
                'rounded-xl px-4 py-3 text-[13px] leading-relaxed min-w-0 max-w-full',
                m.role === 'user'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 ml-6 sm:ml-10 whitespace-pre-wrap break-words'
                  : m.isError
                    ? 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 mr-2 sm:mr-4'
                    : 'bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 mr-2 sm:mr-4',
              ].join(' ')}
            >
              {m.role === 'user' ? (
                m.content
              ) : m.content ? (
                <MarkdownMessage content={m.content} />
              ) : streaming && i === messages.length - 1 ? (
                <span className="inline-flex items-center gap-2 text-zinc-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Thinking...
                </span>
              ) : null}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex items-center gap-2 min-w-0"
      >
        <input
          id="dataset-chat-input"
          name="question"
          aria-label="Ask this dataset"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about columns, licensing, preprocessing, or biases"
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500"
        />
        {streaming ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-[13px] font-medium shrink-0 cursor-pointer"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13px] font-medium disabled:opacity-40 shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        )}
      </form>
    </div>
  );
}

/* ===========================
   UNIFIED MODAL DISPATCHER
   =========================== */
export function ToolkitModalHost({
  activeModal,
  onClose,
}: {
  activeModal: { type: 'ai-summary' | 'preview' | 'code' | 'cite'; dataset: Dataset } | null;
  onClose: () => void;
}) {
  if (!activeModal) return null;
  const { type, dataset } = activeModal;

  if (type === 'code') {
    return (
      <ModalShell
        title="Load in Code"
        subtitle={
          dataset.title === dataset.sourceId
            ? `${dataset.title} · ${dataset.publisher}`
            : `${dataset.title} · ${dataset.sourceId}`
        }
        onClose={onClose}
      >
        <div className="mb-3 flex items-center gap-1.5 text-[12px] text-zinc-500">
          <Code2 className="w-4 h-4" />
          <span>Copy-ready loaders tailored to {dataset.publisher}</span>
        </div>
        <CodeLoaderPanel dataset={dataset} />
      </ModalShell>
    );
  }

  if (type === 'cite') {
    return (
      <ModalShell title="Cite Dataset" subtitle={dataset.title} onClose={onClose}>
        <div className="mb-3 flex items-center gap-1.5 text-[12px] text-zinc-500">
          <Quote className="w-4 h-4" />
          <span>9 academic &amp; bibliography formats</span>
        </div>
        <CitationPanel dataset={dataset} />
      </ModalShell>
    );
  }

  if (type === 'preview') {
    return (
      <ModalShell
        title="Live Data Preview & Schema"
        subtitle={`${dataset.title} · ${dataset.publisher}`}
        onClose={onClose}
        maxWidth="max-w-4xl"
      >
        <LivePreviewPanel dataset={dataset} />
      </ModalShell>
    );
  }

  return (
    <ModalShell
      title="AI Dataset Breakdown"
      subtitle={dataset.title}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="mb-3 flex items-center gap-1.5 text-[12px] text-zinc-500">
        <Sparkles className="w-4 h-4 text-orange-500" />
        <span>Grounded in dataset card, schema, and live stats</span>
      </div>
      <AiBreakdownPanel dataset={dataset} />
    </ModalShell>
  );
}
