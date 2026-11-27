import { Sparkles } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { DatasetFinderChat } from '../components/DatasetFinderChat';

export function AssistantPage() {
  return (
    <AppShell wide>
      <div className="space-y-4">
        <div>
          <div className="flex items-center gap-2 text-[13px] text-zinc-500 mb-1">
            <Sparkles className="w-4 h-4 text-orange-500" />
            <span>Multi-repository AI copilot</span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            AI Dataset Finder
          </h1>
        </div>

        <section className="rounded-2xl border border-zinc-200/85 dark:border-zinc-800/85 bg-white dark:bg-[#14171d] p-4 sm:p-6">
          <DatasetFinderChat />
        </section>
      </div>
    </AppShell>
  );
}
