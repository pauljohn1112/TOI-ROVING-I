import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  FileText,
  Scale,
  Send,
  Sparkles,
} from 'lucide-react';
import { postJson } from '../lib/api';
import {
  DocumentAttachment,
  EvidenceMedia,
  InspectionResponse,
  LensDefinition,
  LensId,
} from '../types/investigation';

interface InspectionResultsPanelProps {
  lens: LensDefinition;
  result: InspectionResponse | null;
  isAnalyzing: boolean;
  error: string | null;
  selectedDetectionId: string | null;
  onSelectDetection: (id: string | null) => void;
  onSaveCase: () => void;
  caseSaved: boolean;
  onExportMarkdown: () => void;
  media: EvidenceMedia | null;
  documentAttachment: DocumentAttachment | null;
  activeVaultDocuments?: Array<{
    title: string;
    category?: string;
    authority?: string;
    contentText?: string;
    pdfBase64?: string;
    mimeType?: string;
  }>;
  onSwitchToLens?: (lensId: LensId) => void;
}

const VERDICT_META: Record<
  string,
  { label: string; colorClass: string }
> = {
  critical_breach: {
    label: 'Critical Breach Detected',
    colorClass: 'text-red-700 dark:text-red-400',
  },
  probable_violation: {
    label: 'Probable Violation Identified',
    colorClass: 'text-orange-700 dark:text-orange-400',
  },
  needs_corroboration: {
    label: 'Needs Field Corroboration',
    colorClass: 'text-amber-700 dark:text-amber-400',
  },
  largely_compliant: {
    label: 'Largely Compliant',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
  },
};

export const InspectionResultsPanel: React.FC<InspectionResultsPanelProps> = ({
  lens,
  result,
  isAnalyzing,
  error,
  selectedDetectionId,
  onSelectDetection,
  onSaveCase,
  caseSaved,
  onExportMarkdown,
  media,
  documentAttachment,
  activeVaultDocuments = [],
  onSwitchToLens,
}) => {
  const [activeTab, setActiveTab] = useState<'audit' | 'findings' | 'desk'>('audit');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [qaError, setQaError] = useState<string | null>(null);

  useEffect(() => {
    setQaHistory([]);
    setQaError(null);
  }, [lens.id, result?.analyzedAt]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const handleAskFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaInput.trim() || !result) return;
    const question = qaInput.trim();
    setQaInput('');
    setQaLoading(true);
    setQaError(null);

    try {
      const data = await postJson<{ answer: string }>('/api/ask-evidence', {
        question,
        lensTitle: result.appliedLensTitle || lens.title,
        legalFramework: result.appliedLegalFramework || lens.legalFramework,
        spatialSummary: {
          headline: result.spatial.headline,
          executiveSummary: result.spatial.executiveSummary,
          detections: result.spatial.detections.map((d) => ({
            label: d.label,
            severity: d.severity,
            legalReference: d.legalReference,
            explanation: d.explanation,
          })),
        },
        media: media
          ? { base64: media.base64, mimeType: media.mimeType, kind: media.kind }
          : undefined,
        document: documentAttachment || undefined,
        vaultDocuments: activeVaultDocuments,
      });
      setQaHistory((prev) => [...prev, { q: question, a: data.answer }]);
    } catch (err: any) {
      setQaError(err?.message || 'Follow-up query failed.');
    } finally {
      setQaLoading(false);
    }
  };

  if (error) {
    return (
      <div className="border border-red-300 dark:border-red-900 rounded-xl bg-white dark:bg-slate-900 p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Inspection Could Not Be Completed
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {error}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (isAnalyzing) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="h-5 w-2/3 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="space-y-2">
          <div className="h-3.5 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
          <div className="h-3.5 w-5/6 bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
          <div className="h-3.5 w-3/4 bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
        </div>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 w-1/2 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-800/70 rounded animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-6">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {lens.number}. {lens.beat}
        </p>
        <h3 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
          {lens.title}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {lens.summary}
        </p>

        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            What this lens audits on-site
          </p>
          <ul className="mt-2.5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
            {lens.defaultChecklistHints.map((hint, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  0{idx + 1}.
                </span>
                <span>{hint}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <p>
            <strong className="text-slate-700 dark:text-slate-200">Legal / Regulatory Basis:</strong>{' '}
            {lens.legalFramework}
          </p>
          <p className="leading-relaxed">{lens.cautionNotice}</p>
        </div>
      </div>
    );
  }

  const verdict = VERDICT_META[result.spatial.overallVerdict] || VERDICT_META.needs_corroboration;
  const noulChecks = result.decisions.filter((d) => d.type === 'noul');
  const choiceChecks = result.decisions.filter((d) => d.type === 'choice');
  const scoreChecks = result.decisions.filter((d) => d.type === 'score');

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
      {/* Dossier Header */}
      <div className="p-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span className={verdict.colorClass}>{verdict.label}</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {result.spatial.detections.length} spatial markers
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onSaveCase}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {caseSaved ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <BookmarkCheck className="w-3.5 h-3.5" />}
              <span>{caseSaved ? 'Saved' : 'Save Case'}</span>
            </button>
            <button
              type="button"
              onClick={onExportMarkdown}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        </div>

        <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-slate-50 leading-snug">
          {result.spatial.headline}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {result.spatial.executiveSummary}
        </p>

        {(result.autoSwitched || result.detectedSceneType) && (
          <div
            className={`mt-3.5 px-3.5 py-2.5 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              result.autoSwitched
                ? 'border-amber-300 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Sparkles
                className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                  result.autoSwitched
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              />
              <div className="min-w-0 leading-snug">
                {result.autoSwitched ? (
                  <p>
                    <strong className="font-semibold">Auto-Detected Scene:</strong>{' '}
                    {result.detectedSceneType || 'Different domain detected'} · Applied{' '}
                    <strong className="font-semibold">{result.appliedLensTitle}</strong>
                  </p>
                ) : (
                  <p>
                    <strong className="font-semibold">Verified Scene Context:</strong>{' '}
                    {result.detectedSceneType}
                  </p>
                )}
                {result.autoSwitched && result.appliedLegalFramework && (
                  <p className="mt-0.5 text-[11px] font-mono opacity-80">
                    {result.appliedLegalFramework}
                  </p>
                )}
              </div>
            </div>
            {result.autoSwitched &&
              result.appliedLensId &&
              result.appliedLensId !== lens.id &&
              onSwitchToLens && (
                <button
                  type="button"
                  onClick={() => onSwitchToLens(result.appliedLensId!)}
                  className="min-h-[32px] px-2.5 py-1 rounded-md border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-amber-950 dark:text-amber-200 hover:border-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Switch Active Lens
                </button>
              )}
          </div>
        )}
      </div>

      {/* Segmented View Tabs */}
      <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'audit'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Decisions Audit
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('findings')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'findings'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Spatial Findings ({result.spatial.detections.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('desk')}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'desk'
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          RTI &amp; Q&amp;A Desk
        </button>
      </div>

      {/* Tab Body */}
      <div className="p-5 space-y-6">
        {activeTab === 'audit' && (
          <>
            {/* Calibrated Gemini Decisions API Panel */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                  <span>Calibrated Decisions API Matrix</span>
                </h4>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  gemini-decision-2
                </span>
              </div>

              {result.decisionsError && (
                <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
                  {result.decisionsError}
                </div>
              )}

              {/* Yes/No Breach Probability Bars */}
              {noulChecks.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {noulChecks.map((item) => {
                    const pct = Math.round((item.noul ?? 0) * 1000) / 10;
                    const conf = Math.round((item.confidence ?? 0) * 100);
                    const isHigh = pct >= 65;
                    const isMid = pct >= 35 && pct < 65;
                    const barColor = isHigh
                      ? 'bg-red-600'
                      : isMid
                        ? 'bg-amber-600'
                        : 'bg-emerald-600';
                    const statusWord = isHigh
                      ? 'Likely Breach'
                      : isMid
                        ? 'Borderline'
                        : 'Low Risk';

                    return (
                      <div key={item.key} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {item.label}
                            </p>
                            {item.clauseRef && (
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {item.clauseRef}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0 font-mono tabular-nums">
                            <span
                              className={`text-xs font-semibold ${
                                isHigh
                                  ? 'text-red-700 dark:text-red-400'
                                  : isMid
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {pct.toFixed(1)}%
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1.5">
                              {statusWord} · {conf}% conf
                            </span>
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Choice & Score Rubrics */}
              {(choiceChecks.length > 0 || scoreChecks.length > 0) && (
                <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {choiceChecks.map((item) => (
                    <div key={item.key}>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.label}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
                        {(item.choice || '').replace(/_/g, ' ')}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        Confidence {Math.round(item.confidence * 100)}%
                      </p>
                    </div>
                  ))}
                  {scoreChecks.map((item) => {
                    const max = item.maxScore ?? 4;
                    const val = item.score ?? 0;
                    const roundedIdx = String(Math.round(val));
                    const levelText = item.legend?.[roundedIdx];
                    return (
                      <div key={item.key}>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.label}
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {val.toFixed(2)} / {max}.00
                          <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            ({Math.round(item.confidence * 100)}% conf)
                          </span>
                        </p>
                        {levelText && (
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                            {levelText}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Specialized Section: Crowd Count Summary */}
            {result.spatial.countSummary && result.spatial.countSummary.totalCount > 0 && (
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Spatial Headcount &amp; Deployment Estimate
                </h4>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-50">
                    {result.spatial.countSummary.totalCount}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    visible counted units · {result.spatial.countSummary.estimationMethod}
                  </span>
                </div>
                {result.spatial.countSummary.breakdown?.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    {result.spatial.countSummary.breakdown.map((row, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800"
                      >
                        <span className="text-slate-600 dark:text-slate-300 truncate pr-2">
                          {row.label}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {row.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Specialized Section: Lip & Gesture Lead Candidates */}
            {result.spatial.lipGestureCandidates && result.spatial.lipGestureCandidates.length > 0 && (
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Lip, Sign &amp; Gesture Lead Candidates (Unverified Leads Only)
                </h4>
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {result.spatial.lipGestureCandidates.map((cand, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          &ldquo;{cand.phraseOrGesture}&rdquo;
                        </p>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {cand.cueType.replace(/_/g, ' ')} · {cand.likelihoodLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {cand.visualBasis}
                      </p>
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                        Caution: {cand.cautionNote}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Specialized Section: Before-vs-After Visual Diff Table */}
            {result.spatial.beforeAfterDiffs && result.spatial.beforeAfterDiffs.length > 0 && (
              <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Before-vs-After Claim Diff Matrix
                </h4>
                <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {result.spatial.beforeAfterDiffs.map((diff, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {diff.area}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 capitalize">
                          {diff.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        <strong>Claimed / Earlier:</strong> {diff.claimedOrBefore}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        <strong>Observed Now:</strong> {diff.observedNow}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Editorial Verification Guardrail */}
            <p className="pt-4 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {result.spatial.legalDisclaimer || lens.cautionNotice}
            </p>
          </>
        )}

        {activeTab === 'findings' && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {result.spatial.detections.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No localized spatial violations or markers were returned for this frame.
              </p>
            ) : (
              result.spatial.detections.map((det, idx) => {
                const isSelected = selectedDetectionId === det.id;
                return (
                  <button
                    key={det.id || idx}
                    type="button"
                    onClick={() => onSelectDetection(isSelected ? null : det.id)}
                    className={`w-full text-left py-4 first:pt-0 last:pb-0 transition-colors cursor-pointer ${
                      isSelected ? 'bg-slate-50 dark:bg-slate-800/60 -mx-5 px-5' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        {det.label}
                      </p>
                      <span
                        className={`text-[11px] font-mono uppercase ${
                          det.severity === 'critical'
                            ? 'text-red-700 dark:text-red-400 font-semibold'
                            : det.severity === 'high'
                              ? 'text-orange-700 dark:text-orange-400 font-semibold'
                              : det.severity === 'medium'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {det.severity} · {det.legalReference}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {det.explanation}
                    </p>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <strong>Verify on-site:</strong> {det.evidenceNote}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'desk' && (
          <div className="space-y-6">
            {/* Right-of-Reply Questions */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Right-of-Reply Questions for Officials / Contractors
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'questions',
                      result.spatial.followUpQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')
                    )
                  }
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'questions' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'questions' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {result.spatial.followUpQuestions.map((q, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span>{q}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Draft RTI / Official Query */}
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span>Draft RTI / Official Query</span>
                </h4>
                <button
                  type="button"
                  onClick={() => copyText('rti', result.spatial.rtiDraft)}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'rti' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'rti' ? 'Copied' : 'Copy Draft'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 leading-relaxed">
                {result.spatial.rtiDraft}
              </pre>
            </div>

            {/* Evidence Follow-Up Q&A */}
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Ask the Evidence Desk
              </h4>
              {qaHistory.length > 0 && (
                <div className="mb-3 space-y-3 max-h-64 overflow-y-auto pr-1">
                  {qaHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className="space-y-1 text-xs border-b border-slate-100 dark:border-slate-800 pb-3 last:border-b-0"
                    >
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        Q: {item.q}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {item.a}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {qaError && (
                <p className="mb-2 text-xs text-red-600 dark:text-red-400">{qaError}</p>
              )}
              <form onSubmit={handleAskFollowUp} className="flex items-center gap-2">
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="Ask e.g. 'Draft a 120-word breaking report' or 'Exact MV Act fine?'"
                  className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 dark:focus:border-slate-400"
                />
                <button
                  type="submit"
                  disabled={qaLoading || !qaInput.trim()}
                  className="min-h-[42px] px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{qaLoading ? 'Asking...' : 'Ask'}</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
