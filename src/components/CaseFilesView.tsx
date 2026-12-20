import React, { useState } from 'react';
import { CalendarClock, ChevronDown, ChevronUp, Download, FolderOpen, Trash2 } from 'lucide-react';
import {
  FieldCaseRecord,
  ReplyTrackingStatus,
  RtiFollowUpRecord,
} from '../types/investigation';

interface CaseFilesViewProps {
  cases: FieldCaseRecord[];
  onOpenCase: (record: FieldCaseRecord) => void;
  onUpdateCase: (updated: FieldCaseRecord) => void;
  onExportCase: (record: FieldCaseRecord) => void;
  onDeleteCase: (id: string) => void;
  onStartNew: () => void;
}

function computeRtiDeadlineInfo(filedDate?: string): {
  deadlineIso: string;
  daysRemaining: number;
  overdue: boolean;
} | null {
  if (!filedDate) return null;
  const start = new Date(`${filedDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  // Section 7(1) RTI Act 2005: 30 calendar days from receipt of application
  const deadline = new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.ceil((deadline.getTime() - todayStart) / (24 * 60 * 60 * 1000));
  return {
    deadlineIso: deadline.toISOString().slice(0, 10),
    daysRemaining: diffDays,
    overdue: diffDays < 0,
  };
}

const REPLY_STATUS_LABELS: Record<ReplyTrackingStatus, string> = {
  draft: 'Drafting Queries',
  sent: 'Right-of-Reply Sent',
  response_received: 'Official Reply Received',
  overdue_no_reply: 'No Reply / Deadline Passed',
};

export const CaseFilesView: React.FC<CaseFilesViewProps> = ({
  cases,
  onOpenCase,
  onUpdateCase,
  onExportCase,
  onDeleteCase,
  onStartNew,
}) => {
  const [expandedTrackerId, setExpandedTrackerId] = useState<string | null>(null);

  const updateTrackerField = (
    record: FieldCaseRecord,
    patch: Partial<RtiFollowUpRecord>
  ) => {
    onUpdateCase({
      ...record,
      rtiFollowUp: {
        ...(record.rtiFollowUp || {}),
        ...patch,
      },
    });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Local Offline Archive · RTI 30-Day Statutory &amp; Right-of-Reply Tracker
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
            Run any inspection in the Inspector tab and select Save Case to store calibrated Decisions scores, spatial findings, GPS tags, RTI 30-day deadlines, and Right-of-Reply follow-ups offline.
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
          {cases.map((record) => {
            const tracker = record.rtiFollowUp || {};
            const rtiDeadline = computeRtiDeadlineInfo(tracker.rtiFiledDate);
            const isTrackerOpen = expandedTrackerId === record.id;

            return (
              <div key={record.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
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

                      {(rtiDeadline || tracker.rightOfReplyStatus) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono">
                          {rtiDeadline && (
                            <span
                              className={
                                rtiDeadline.overdue
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : rtiDeadline.daysRemaining <= 5
                                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {rtiDeadline.overdue
                                ? `RTI Overdue by ${Math.abs(rtiDeadline.daysRemaining)}d (File 1st Appeal u/s 19(1))`
                                : `RTI PIO Deadline: ${rtiDeadline.deadlineIso} (${rtiDeadline.daysRemaining}d left)`}
                            </span>
                          )}
                          {tracker.rightOfReplyStatus && (
                            <span className="text-slate-600 dark:text-slate-300">
                              · {REPLY_STATUS_LABELS[tracker.rightOfReplyStatus]}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTrackerId(isTrackerOpen ? null : record.id)
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>RTI &amp; Reply</span>
                      {isTrackerOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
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

                {isTrackerOpen && (
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                        RTI Act 2005 Statutory Tracker (30-Day Sec. 7(1) Clock)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            RTI Filing Date
                          </label>
                          <input
                            type="date"
                            value={tracker.rtiFiledDate || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { rtiFiledDate: e.target.value })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            RTI Reg. / Diary No.
                          </label>
                          <input
                            type="text"
                            value={tracker.rtiRegistrationNo || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { rtiRegistrationNo: e.target.value })
                            }
                            placeholder="e.g., MCDEL/R/2026/00412"
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            PIO / Public Authority
                          </label>
                          <input
                            type="text"
                            value={tracker.pioAuthority || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { pioAuthority: e.target.value })
                            }
                            placeholder="e.g., Executive Engineer (Works)"
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            First Appeal Date (Sec. 19(1))
                          </label>
                          <input
                            type="date"
                            value={tracker.firstAppealDate || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { firstAppealDate: e.target.value })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                      {rtiDeadline && (
                        <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                          30-Day Statutory PIO Deadline: <strong>{rtiDeadline.deadlineIso}</strong>{' '}
                          ({rtiDeadline.overdue
                            ? `OVERDUE by ${Math.abs(rtiDeadline.daysRemaining)} days — eligible for First Appeal u/s 19(1)`
                            : `${rtiDeadline.daysRemaining} days remaining`})
                        </p>
                      )}
                    </div>

                    <div className="space-y-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                        Right-of-Reply &amp; Official Response Log
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Official / Contractor Contacted
                          </label>
                          <input
                            type="text"
                            value={tracker.rightOfReplyContact || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { rightOfReplyContact: e.target.value })
                            }
                            placeholder="Name, designation, email/WhatsApp"
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Status
                          </label>
                          <select
                            value={tracker.rightOfReplyStatus || 'draft'}
                            onChange={(e) =>
                              updateTrackerField(record, {
                                rightOfReplyStatus: e.target.value as ReplyTrackingStatus,
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          >
                            {Object.entries(REPLY_STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Questionnaire Sent Date
                          </label>
                          <input
                            type="date"
                            value={tracker.rightOfReplySentAt || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { rightOfReplySentAt: e.target.value })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Editorial Reply Deadline
                          </label>
                          <input
                            type="date"
                            value={tracker.rightOfReplyDeadline || ''}
                            onChange={(e) =>
                              updateTrackerField(record, { rightOfReplyDeadline: e.target.value })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Official Response / No-Reply Note
                        </label>
                        <textarea
                          rows={2}
                          value={tracker.officialResponseSummary || ''}
                          onChange={(e) =>
                            updateTrackerField(record, {
                              officialResponseSummary: e.target.value,
                            })
                          }
                          placeholder="Log summary of reply received or timestamp of unanswered queries..."
                          className="w-full p-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 resize-y"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
