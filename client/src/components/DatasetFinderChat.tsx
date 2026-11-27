import {
  ArrowUpRight,
  Bookmark,
  Check,
  Code2,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  Quote,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Table2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLibraryStore } from '../store/useLibraryStore';
import type { Dataset } from '../types/dataset';
import { streamDatasetDiscoveryRequest } from '../utils/api';
import { SOURCE_META, formatCompactNumber } from '../utils/domains';
import type { CardActionType } from './DatasetCard';
import { MarkdownMessage } from './MarkdownMessage';
import { ToolkitModalHost } from './ToolkitModals';

interface FinderMessage {
  role: 'user' | 'assistant';
  content: string;
  datasets?: Dataset[];
  queries?: string[];
  provider?: string;
  isError?: boolean;
}

const STARTER_PROMPTS = [
  {
    title: 'Clinical QA for RAG',
    prompt:
      'Find commercial-safe clinical or medical QA datasets in English for RAG and fine-tuning',
  },
  {
    title: 'NCTB Bangladesh textbooks',
    prompt:
      'Find Bangladesh NCTB English and Bangla textbook datasets for building a study assistant',
  },
  {
    title: 'Satellite & climate data',
    prompt:
      'Recommend open satellite imagery or climate forecasting datasets with permissive licenses',
  },
  {
    title: 'Tabular ML benchmarks',
    prompt:
      'Best open tabular datasets for credit risk, fraud detection, or finance classification',
  },
];

interface DatasetFinderChatProps {
  compact?: boolean;
}

export function DatasetFinderChat({ compact = false }: DatasetFinderChatProps) {
  const [messages, setMessages] = useState<FinderMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [liveStatus, setLiveStatus] = useState<{
    message: string;
    queries?: string[];
  } | null>(null);
  const [activeModal, setActiveModal] = useState<{
    type: CardActionType;
    dataset: Dataset;
  } | null>(null);

  const savedItems = useLibraryStore((s) => s.savedItems);
  const saveDataset = useLibraryStore((s) => s.saveDataset);
  const unsaveDataset = useLibraryStore((s) => s.unsaveDataset);
  const compareQueue = useLibraryStore((s) => s.compareQueue);
  const toggleCompare = useLibraryStore((s) => s.toggleCompareDataset);
  const addToCompare = useLibraryStore((s) => s.addToCompare);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveStatus]);

  const sendPrompt = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || streaming) return;

    const cleanHistory = messages
      .filter((m) => !m.isError && m.content.trim().length > 0)
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 6_000),
      }));

    setMessages((prev) => [
      ...prev,
      { role: 'user', content: trimmed },
      { role: 'assistant', content: '', datasets: [] },
    ]);
    setInput('');
    setStreaming(true);
    setLiveStatus({ message: 'Planning live search queries...' });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamDatasetDiscoveryRequest({
        question: trimmed,
        history: cleanHistory,
        signal: controller.signal,
        onStatus: (status) => {
          setLiveStatus({ message: status.message, queries: status.queries });
        },
        onDatasets: ({ datasets, queries }) => {
          setMessages((curr) => {
            const copy = [...curr];
            const last = copy[copy.length - 1];
            if (last && last.role === 'assistant') {
              copy[copy.length - 1] = { ...last, datasets, queries };
            }
            return copy;
          });
        },
        onMeta: (meta) => {
          setMessages((curr) => {
            const copy = [...curr];
            const last = copy[copy.length - 1];
            if (last && last.role === 'assistant') {
              copy[copy.length - 1] = {
                ...last,
                provider: meta.configured ? meta.provider : 'Live search fallback',
              };
            }
            return copy;
          });
        },
        onDelta: (chunk) => {
          setLiveStatus(null);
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
            content: `Error: ${err instanceof Error ? err.message : 'Unable to search datasets right now.'}`,
            isError: true,
          };
          return copy;
        });
      }
    } finally {
      setStreaming(false);
      setLiveStatus(null);
      abortRef.current = null;
    }
  };

  const handleCompareBatch = (datasets: Dataset[]) => {
    for (const ds of datasets.slice(0, 5)) {
      addToCompare(ds);
    }
    window.open('/compare', '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="flex flex-col h-full min-h-0 min-w-0">
      {/* Top Toolbar when conversation is active */}
      {messages.length > 0 && (
        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <span className="text-[12px] text-zinc-500">
            Live recommendations across 17 open dataset repositories
          </span>
          <button
            type="button"
            disabled={streaming}
            onClick={() => {
              setMessages([]);
              setLiveStatus(null);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New chat
          </button>
        </div>
      )}

      {/* Messages / Empty Welcome Area */}
      <div
        className={[
          'flex-1 overflow-y-auto overflow-x-hidden space-y-4 pr-1',
          compact ? 'min-h-[320px]' : 'min-h-[420px] max-h-[65vh]',
        ].join(' ')}
      >
        {messages.length === 0 ? (
          <div className="py-4 space-y-5">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[11.5px] font-medium">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Dataset Finder</span>
              </div>
              <h2 className="text-[18px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                Describe what you are building and I will find real datasets
              </h2>
              <p className="text-[13px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Tell me your task, domain, language, license requirement, or size budget. I plan
                targeted searches across 17 live repositories — including Hugging Face, Kaggle,
                OpenML, UCI ML, Zenodo, Dataverse, DataCite, OpenAlex, NASA Earthdata, OpenNeuro, EU
                Data, HDX, and Data.gov — and return only verified live datasets.
              </p>
            </div>

            <div
              className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}
            >
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => sendPrompt(item.prompt)}
                  className="text-left p-3.5 rounded-xl border border-zinc-200/85 dark:border-zinc-800/85 bg-zinc-50/70 dark:bg-zinc-900/60 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                    {item.title}
                  </p>
                  <p className="text-[12px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                    {item.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div key={idx} className="space-y-3 min-w-0">
              {msg.role === 'user' ? (
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-md px-4 py-2.5 bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                    {msg.content}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 min-w-0">
                  {/* Search queries pill bar */}
                  {msg.queries && msg.queries.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                      <Search className="w-3 h-3 text-zinc-400 shrink-0" />
                      <span>Searched:</span>
                      {msg.queries.map((q) => (
                        <Link
                          key={q}
                          to={`/search?q=${encodeURIComponent(q)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/90 text-zinc-700 dark:text-zinc-300 hover:underline"
                        >
                          {q}
                        </Link>
                      ))}
                      {msg.provider && (
                        <span className="ml-auto text-[10.5px] text-zinc-400">{msg.provider}</span>
                      )}
                    </div>
                  )}

                  {/* AI Markdown Answer */}
                  <div
                    className={[
                      'rounded-2xl rounded-bl-md px-4 py-3.5 min-w-0 max-w-full',
                      msg.isError
                        ? 'bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[13px]'
                        : 'bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800',
                    ].join(' ')}
                  >
                    {msg.content ? (
                      <MarkdownMessage content={msg.content} />
                    ) : streaming && idx === messages.length - 1 ? (
                      <div className="flex items-center gap-2 text-[12.5px] text-zinc-500">
                        <Loader2 className="w-4 h-4 animate-spin text-orange-500 shrink-0" />
                        <span>{liveStatus?.message || 'Searching live repositories...'}</span>
                      </div>
                    ) : null}
                  </div>

                  {/* Interactive Live Recommended Dataset Cards */}
                  {msg.datasets && msg.datasets.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                        <span className="text-[12px] font-medium text-zinc-600 dark:text-zinc-400">
                          Matched live datasets ({msg.datasets.length})
                        </span>
                        {msg.datasets.length >= 2 && (
                          <button
                            type="button"
                            onClick={() => handleCompareBatch(msg.datasets!)}
                            className="inline-flex items-center gap-1 text-[12px] font-medium text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                            Compare top {Math.min(5, msg.datasets.length)}
                          </button>
                        )}
                      </div>

                      <div
                        className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}
                      >
                        {msg.datasets.slice(0, compact ? 5 : 6).map((ds) => {
                          const saved = Boolean(savedItems[ds.id]);
                          const queued = compareQueue.some((q) => q.id === ds.id);
                          return (
                            <div
                              key={ds.id}
                              className="rounded-xl border border-zinc-200/85 dark:border-zinc-800/85 bg-white dark:bg-[#14171d] p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  to={`/dataset/${encodeURIComponent(ds.id)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[13px] font-semibold text-zinc-950 dark:text-zinc-50 hover:text-orange-600 dark:hover:text-orange-400 line-clamp-1 flex items-center gap-1 min-w-0"
                                >
                                  <span className="truncate">{ds.title}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                                </Link>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <a
                                    href={ds.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="Open upstream repository in new tab"
                                    title={`Open on ${SOURCE_META[ds.source].name}`}
                                    className="p-1 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      saved ? unsaveDataset(ds.id) : saveDataset(ds, 'default')
                                    }
                                    aria-label={saved ? 'Remove bookmark' : 'Save dataset'}
                                    className="p-1 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                                  >
                                    <Bookmark
                                      className="w-3.5 h-3.5"
                                      fill={saved ? 'currentColor' : 'none'}
                                    />
                                  </button>
                                </div>
                              </div>

                              <p className="text-[12px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                                {ds.description}
                              </p>

                              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-zinc-500 tabular-nums">
                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                  {SOURCE_META[ds.source].shortName}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                                  {ds.modality}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">
                                  {ds.license}
                                </span>
                                {ds.commercialFriendly && (
                                  <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                                    <ShieldCheck className="w-3 h-3" />
                                    OK
                                  </span>
                                )}
                                {ds.downloads > 0 && (
                                  <span className="ml-auto">
                                    {formatCompactNumber(ds.downloads)} dl
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-zinc-100 dark:border-zinc-800/80">
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'preview', dataset: ds })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <Table2 className="w-3 h-3" />
                                  Preview
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'code', dataset: ds })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <Code2 className="w-3 h-3" />
                                  Code
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveModal({ type: 'cite', dataset: ds })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                                >
                                  <Quote className="w-3 h-3" />
                                  Cite
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleCompare(ds)}
                                  className={[
                                    'ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer',
                                    queued
                                      ? 'bg-orange-500 text-white'
                                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700',
                                  ].join(' ')}
                                >
                                  {queued ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <GitCompareArrows className="w-3 h-3" />
                                  )}
                                  {queued ? 'Queued' : 'Compare'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="pt-3 mt-3 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center gap-2 min-w-0"
      >
        <input
          id={compact ? 'drawer-finder-input' : 'assistant-finder-input'}
          name="discoverQuestion"
          aria-label="Ask AI Dataset Finder"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for any dataset (task, domain, license, language, or size)"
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
            <span>Find</span>
          </button>
        )}
      </form>

      <ToolkitModalHost activeModal={activeModal} onClose={() => setActiveModal(null)} />
    </div>
  );
}
