import React from 'react';
import { Download, FolderOpen, Trash2 } from 'lucide-react';
import { FieldCaseRecord } from '../types/investigation';

interface CaseFilesViewProps {
  cases: FieldCaseRecord[];
  onOpenCase: (record: FieldCaseRecord) => void;
  onExportCase: (record: FieldCaseRecord) => void;
  onDeleteCase: (id: string) => void;
  onStartNew: () => void;
}

export const CaseFilesView: React.FC<CaseFilesViewProps> = ({
  cases,
  onOpenCase,
  onExportCase,
  onDeleteCase,
  onStartNew,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Local Offline Archive · Stored privately on this device
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-slate-50">
            Saved Field Case Files
          </h1>
        </div>
        <button
          type="button"
          onClick={onStartNew}
          className="min-h-[42px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          New Field Inspection
        </button>
      </div>

      {cases.length === 0 ? (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-10 text-center">
          <FolderOpen className="w-9 h-9 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            No Saved Case Files Yet
          </h2>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Run any inspection in the Inspector tab and select Save Case to store calibrated Decisions scores, spatial findings, GPS tags, and RTI drafts offline.
          </p>
          <button
            type="button"
            onClick={onStartNew}
            className="mt-5 min-h-[44px] px-5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
          >
            Go to Inspector
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
          {cases.map((record) => (
            <div
              key={record.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <div className="flex items-start gap-4 min-w-0">
                {record.thumbnailDataUrl ? (
                  <img
                    src={record.thumbnailDataUrl}
                    alt={record.result.spatial.headline}
                    referrerPolicy="no-referrer"
                    className="w-20 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-16 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[11px] font-mono text-slate-500 shrink-0">
                    {record.mediaType.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span className="font-sans font-semibold text-slate-800 dark:text-slate-200">
                      {record.lensTitle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(record.createdAt).toLocaleString()}</span>
                    {record.locationLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[180px]">{record.locationLabel}</span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {record.result.spatial.headline}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {record.result.spatial.executiveSummary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => onOpenCase(record)}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Dossier
                </button>
                <button
                  type="button"
                  onClick={() => onExportCase(record)}
                  aria-label="Download Markdown dossier"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCase(record.id)}
                  aria-label="Delete saved case"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
