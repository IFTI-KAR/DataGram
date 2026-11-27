import { Check, Copy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function CodeBlock({ className, children }: { className?: string; children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const raw = String(children).replace(/\n$/, '');
  const lang = className?.replace(/^language-/, '') || 'text';

  return (
    <div className="my-2.5 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-[#0e1116] text-zinc-100">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-zinc-800 text-[11px] font-mono text-zinc-400">
        <span>{lang}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(raw);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
          className="inline-flex items-center gap-1 hover:text-zinc-100 cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12px] leading-relaxed font-mono">
        <code>{raw}</code>
      </pre>
    </div>
  );
}

export function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="min-w-0 max-w-full break-words text-[13px] leading-relaxed text-zinc-800 dark:text-zinc-200 space-y-2.5">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-[16px] font-semibold text-zinc-950 dark:text-zinc-50 mt-3 first:mt-0">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-[15px] font-semibold text-zinc-950 dark:text-zinc-50 mt-3 first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-[14px] font-semibold text-zinc-950 dark:text-zinc-50 mt-2.5 first:mt-0">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1 marker:text-zinc-400">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1 marker:text-zinc-400">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-zinc-950 dark:text-zinc-50">{children}</strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-zinc-300 dark:border-zinc-700 pl-3 text-zinc-600 dark:text-zinc-400">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="border-zinc-200 dark:border-zinc-800 my-3" />,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 dark:text-orange-400 underline underline-offset-2 hover:opacity-85"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="my-2.5 w-full overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left border-collapse text-[12px]">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-zinc-100/90 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              {children}
            </tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 font-medium whitespace-nowrap border-b border-zinc-200 dark:border-zinc-700">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 align-top text-zinc-700 dark:text-zinc-300">{children}</td>
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }) => {
            const text = String(children);
            const isBlock = Boolean(className) || text.includes('\n');
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code className="px-1.5 py-0.5 rounded-md bg-zinc-200/80 dark:bg-zinc-800 font-mono text-[12px] text-zinc-900 dark:text-zinc-100">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
