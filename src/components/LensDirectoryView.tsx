import React, { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { BEAT_GROUPS, LENSES } from '../data/lenses';
import { BeatGroup, LensId } from '../types/investigation';

interface LensDirectoryViewProps {
  activeLensId: LensId;
  onSelectLens: (id: LensId) => void;
}

export const LensDirectoryView: React.FC<LensDirectoryViewProps> = ({
  activeLensId,
  onSelectLens,
}) => {
  const [beatFilter, setBeatFilter] = useState<'All' | BeatGroup>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LENSES.filter((lens) => {
      if (beatFilter !== 'All' && lens.beat !== beatFilter) return false;
      if (!q) return true;
      return (
        lens.title.toLowerCase().includes(q) ||
        lens.summary.toLowerCase().includes(q) ||
        lens.legalFramework.toLowerCase().includes(q)
      );
    });
  }, [beatFilter, query]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Twelve Investigative Modules · Dual Spatial + Decisions API
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
            All 12 Field Inspection Lenses
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Switch seamlessly between civic tenders, silent speech/gesture leads, crowd counting, environmental safety, election codes, public services, before-vs-after claims, traffic, commercial road transport, school bus safety, BNS 2023 screening, and fire &amp; building safety.
          </p>
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lenses or statutes..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 dark:focus:border-slate-400"
          />
        </div>
      </div>

      {/* Interactive Beat Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(['All', ...BEAT_GROUPS] as const).map((beat) => (
          <button
            key={beat}
            type="button"
            onClick={() => setBeatFilter(beat)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              beatFilter === beat
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            {beat}
          </button>
        ))}
      </div>

      {/* Editorial Grid of Lenses */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((lens) => {
          const isCurrent = lens.id === activeLensId;
          return (
            <div
              key={lens.id}
              className={`flex flex-col justify-between p-5 rounded-xl border transition-colors bg-white dark:bg-slate-900 ${
                isCurrent
                  ? 'border-red-700 dark:border-red-500'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                    {lens.number}
                  </span>
                  <span>
                    {lens.beat} · {lens.decisionQuestions.length} rubrics
                  </span>
                </div>
                <h2 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                  {lens.title}
                </h2>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lens.summary}
                </p>
                <p className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-500 dark:text-slate-400 leading-relaxed">
                  {lens.legalFramework}
                </p>
              </div>

              <div className="mt-4 pt-3 flex items-center justify-between">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lens.supportsBeforeAfter
                    ? 'Dual-photo comparison'
                    : lens.primaryMediaTypes === 'image_or_video'
                      ? 'Photo + short video'
                      : 'Still photo'}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectLens(lens.id)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-red-700 dark:hover:bg-red-500 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{isCurrent ? 'Open Active' : 'Launch Lens'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
