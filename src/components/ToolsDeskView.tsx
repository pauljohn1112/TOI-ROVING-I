import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  Globe,
  Languages,
  Loader2,
  MapPin,
  Mic,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Upload,
} from 'lucide-react';
import { LENS_MAP } from '../data/lenses';
import { postJson } from '../lib/api';
import {
  SUPPORTED_DOCUMENT_ACCEPT,
  parseUploadedDocument,
  suggestLensesForDocument,
} from '../lib/documentParser';
import {
  MediaForensicReport,
  analyzeMediaForensics,
  buildVerificationLinks,
} from '../lib/mediaForensics';
import { fileToOptimizedMedia } from '../lib/mediaUtils';
import { LensId, VaultCategory, VaultDocument } from '../types/investigation';

export type DeskToolId = 'fact-check' | 'forensics' | 'audio' | 'boq' | 'gazette';

interface ToolsDeskViewProps {
  initialTool?: DeskToolId;
  initialFactCheckQuery?: string;
  inspectorCoords?: { lat: number; lng: number } | null;
  onAddVaultDocument: (doc: VaultDocument) => Promise<void>;
  onOpenVault: () => void;
}

interface FactCheckResponse {
  query: string;
  explorerUrl: string;
  claimSearchSource: 'google_fact_check_api' | 'unavailable';
  claimSearchNotice?: string;
  claimReviews: Array<{
    text: string;
    claimant?: string;
    claimDate?: string;
    publisher: string;
    rating: string;
    title?: string;
    url?: string;
    reviewDate?: string;
  }>;
  groundingMode?: 'live_google_search' | 'verification_guide_only';
  groundingNotice?: string;
  groundedSummary: string;
  groundedSources: Array<{ title: string; url: string }>;
  quickDeskLinks?: Array<{ title: string; url: string }>;
  checkedAt: string;
}

interface AudioTranscribeResponse {
  transcript: string;
  detectedLanguages: string;
  englishTranslation: string;
  verifiableClaims: Array<{
    speaker: string;
    claim: string;
    verificationAngle: string;
  }>;
  followUpQuestions: string[];
  transcribedAt: string;
}

interface BoqAuditResponse {
  overallRisk: 'high_risk' | 'moderate_risk' | 'needs_verification' | 'routine';
  summary: string;
  anomalies: Array<{
    itemRef: string;
    itemDescription: string;
    category: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    quotedValue: string;
    benchmarkReference: string;
    explanation: string;
    rtiQuestion: string;
  }>;
  missingStandardSafeguards: string[];
  auditQuestions: string[];
  fileName: string;
  auditedAt: string;
}

interface GazetteTranslateResponse {
  detectedLanguage: string;
  documentTitle: string;
  issuingAuthority: string;
  gazetteOrCircularRef: string;
  effectiveDate: string;
  suggestedVaultCategory: VaultCategory;
  keyEnforceableClauses: string[];
  englishTranslation: string;
  translatedAt: string;
}

const TOOL_TABS: Array<{ id: DeskToolId; label: string; shortLabel: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'fact-check', label: 'Fact-Check Desk', shortLabel: 'Fact-Check', Icon: Search },
  { id: 'forensics', label: 'Photo Forensics & SynthID', shortLabel: 'Forensics', Icon: ShieldCheck },
  { id: 'audio', label: 'Audio Transcriber', shortLabel: 'Audio', Icon: Mic },
  { id: 'boq', label: 'BOQ Rate Auditor', shortLabel: 'BOQ Audit', Icon: FileSpreadsheet },
  { id: 'gazette', label: 'Gazette OCR Translator', shortLabel: 'Gazette OCR', Icon: Languages },
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = String(reader.result || '');
      resolve(s.split(',')[1] || '');
    };
    reader.onerror = () => reject(new Error('Could not read audio data.'));
    reader.readAsDataURL(blob);
  });
}

export const ToolsDeskView: React.FC<ToolsDeskViewProps> = ({
  initialTool = 'fact-check',
  initialFactCheckQuery = '',
  inspectorCoords,
  onAddVaultDocument,
  onOpenVault,
}) => {
  const [activeTool, setActiveTool] = useState<DeskToolId>(initialTool);

  // 1. Fact-Check Desk state
  const [fcQuery, setFcQuery] = useState(initialFactCheckQuery);
  const [fcLang, setFcLang] = useState('en');
  const [fcLoading, setFcLoading] = useState(false);
  const [fcError, setFcError] = useState<string | null>(null);
  const [fcResult, setFcResult] = useState<FactCheckResponse | null>(null);

  // 2. Photo Forensics + SynthID + Satellite state
  const forensicInputRef = useRef<HTMLInputElement | null>(null);
  const [forensicLoading, setForensicLoading] = useState(false);
  const [forensicError, setForensicError] = useState<string | null>(null);
  const [forensicPreviewUrl, setForensicPreviewUrl] = useState<string | null>(null);
  const [forensicReport, setForensicReport] = useState<MediaForensicReport | null>(null);
  const [manualCoords, setManualCoords] = useState({ lat: '', lng: '' });

  // 3. Field Audio Transcriber state
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [audioFileLabel, setAudioFileLabel] = useState<string | null>(null);
  const [audioPayload, setAudioPayload] = useState<{ base64: string; mimeType: string } | null>(null);
  const [audioLangHint, setAudioLangHint] = useState('');
  const [audioContext, setAudioContext] = useState('');
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioResult, setAudioResult] = useState<AudioTranscribeResponse | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  // 4. BOQ & Tender Rate Auditor state
  const boqInputRef = useRef<HTMLInputElement | null>(null);
  const [boqFileName, setBoqFileName] = useState('');
  const [boqProjectType, setBoqProjectType] = useState('Municipal Road / Civil Works BOQ');
  const [boqStateOrCity, setBoqStateOrCity] = useState('');
  const [boqText, setBoqText] = useState('');
  const [boqParsing, setBoqParsing] = useState(false);
  const [boqLoading, setBoqLoading] = useState(false);
  const [boqError, setBoqError] = useState<string | null>(null);
  const [boqResult, setBoqResult] = useState<BoqAuditResponse | null>(null);

  // 5. Bilingual Gazette OCR Translator state
  const gazetteInputRef = useRef<HTMLInputElement | null>(null);
  const [gazetteSourceLang, setGazetteSourceLang] = useState('Auto-detect Indian Language');
  const [gazetteDoc, setGazetteDoc] = useState<{
    fileName: string;
    mimeType: string;
    base64?: string;
    pastedText?: string;
  } | null>(null);
  const [gazetteText, setGazetteText] = useState('');
  const [gazetteParsing, setGazetteParsing] = useState(false);
  const [gazetteLoading, setGazetteLoading] = useState(false);
  const [gazetteError, setGazetteError] = useState<string | null>(null);
  const [gazetteResult, setGazetteResult] = useState<GazetteTranslateResponse | null>(null);
  const [gazetteSavedToVault, setGazetteSavedToVault] = useState(false);

  useEffect(() => {
    setActiveTool(initialTool);
  }, [initialTool]);

  useEffect(() => {
    if (initialFactCheckQuery) {
      setFcQuery(initialFactCheckQuery);
    }
  }, [initialFactCheckQuery]);

  useEffect(() => {
    return () => {
      if (forensicPreviewUrl) URL.revokeObjectURL(forensicPreviewUrl);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, [forensicPreviewUrl]);

  // --- Handlers: 1. Fact-Check ---
  const runFactCheck = async (queryOverride?: string) => {
    const q = (queryOverride ?? fcQuery).trim();
    if (!q) return;
    setFcLoading(true);
    setFcError(null);
    try {
      const data = await postJson<FactCheckResponse>('/api/fact-check', {
        query: q,
        languageCode: fcLang,
      });
      setFcResult(data);
    } catch (err: any) {
      setFcError(err?.message || 'Fact-check request failed.');
    } finally {
      setFcLoading(false);
    }
  };

  // --- Handlers: 2. Photo Forensics ---
  const handleForensicFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setForensicError(null);
    setForensicLoading(true);
    if (forensicPreviewUrl) URL.revokeObjectURL(forensicPreviewUrl);
    setForensicPreviewUrl(URL.createObjectURL(file));
    try {
      const report = await analyzeMediaForensics(file);
      setForensicReport(report);
      if (report.gps) {
        setManualCoords({
          lat: report.gps.lat.toFixed(6),
          lng: report.gps.lng.toFixed(6),
        });
      }
    } catch (err: any) {
      setForensicError(err?.message || 'Unable to inspect image metadata.');
    } finally {
      setForensicLoading(false);
    }
  };

  const activeCoordsForLinks = (() => {
    const parsedLat = Number(manualCoords.lat);
    const parsedLng = Number(manualCoords.lng);
    if (
      manualCoords.lat.trim() &&
      manualCoords.lng.trim() &&
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      Math.abs(parsedLat) <= 90 &&
      Math.abs(parsedLng) <= 180
    ) {
      return { lat: parsedLat, lng: parsedLng };
    }
    if (forensicReport?.gps) return { lat: forensicReport.gps.lat, lng: forensicReport.gps.lng };
    if (inspectorCoords) return inspectorCoords;
    return null;
  })();

  const verifyLinks = buildVerificationLinks(activeCoordsForLinks);

  // --- Handlers: 3. Audio Transcriber ---
  const handleStartRecording = async () => {
    setAudioError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        try {
          const base64 = await blobToBase64(blob);
          setAudioPayload({
            base64,
            mimeType: (blob.type || 'audio/webm').split(';')[0],
          });
          setAudioFileLabel(
            `Recorded clip (${Math.max(1, Math.round(blob.size / 1024))} KB)`
          );
        } catch (err: any) {
          setAudioError(err?.message || 'Could not process recorded audio.');
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setAudioError(
        'Microphone access was denied or unavailable. You can still upload an MP3, WAV, M4A, or WebM recording below.'
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleUploadAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAudioError(null);
    if (file.size > 16 * 1024 * 1024) {
      setAudioError('Audio file exceeds 16 MB. Please upload a shorter clip.');
      return;
    }
    try {
      const base64 = await blobToBase64(file);
      const ext = file.name.split('.').pop()?.toLowerCase();
      const inferredMime =
        file.type ||
        (ext === 'mp3'
          ? 'audio/mp3'
          : ext === 'wav'
            ? 'audio/wav'
            : ext === 'm4a'
              ? 'audio/mp4'
              : ext === 'ogg'
                ? 'audio/ogg'
                : 'audio/webm');
      setAudioPayload({ base64, mimeType: inferredMime.split(';')[0] });
      setAudioFileLabel(`${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)`);
    } catch (err: any) {
      setAudioError(err?.message || 'Could not read uploaded audio file.');
    }
  };

  const handleTranscribeAudio = async () => {
    if (!audioPayload) return;
    setAudioLoading(true);
    setAudioError(null);
    try {
      const data = await postJson<AudioTranscribeResponse>('/api/transcribe-audio', {
        audio: audioPayload,
        languageHint: audioLangHint,
        contextNotes: audioContext,
      });
      setAudioResult(data);
    } catch (err: any) {
      setAudioError(err?.message || 'Audio transcription failed.');
    } finally {
      setAudioLoading(false);
    }
  };

  const handleFactCheckClaimFromAudio = (claimText: string) => {
    setFcQuery(claimText);
    setActiveTool('fact-check');
    runFactCheck(claimText);
  };

  // --- Handlers: 4. BOQ Rate Auditor ---
  const handlePickBoqFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBoqError(null);
    setBoqParsing(true);
    try {
      const parsed = await parseUploadedDocument(file);
      setBoqFileName(parsed.fileName);
      if (parsed.extractedText) {
        setBoqText(parsed.extractedText);
      } else {
        setBoqError(
          'No selectable table text was found in this file. If it is a scanned PDF, convert it in Gazette OCR Translator first or upload the Excel/CSV BOQ.'
        );
      }
    } catch (err: any) {
      setBoqError(err?.message || 'Could not parse BOQ file.');
    } finally {
      setBoqParsing(false);
    }
  };

  const handleRunBoqAudit = async () => {
    if (!boqText.trim()) return;
    setBoqLoading(true);
    setBoqError(null);
    try {
      const data = await postJson<BoqAuditResponse>('/api/audit-boq', {
        boqText,
        fileName: boqFileName || 'Pasted BOQ Schedule',
        projectType: boqProjectType,
        stateOrCity: boqStateOrCity,
      });
      setBoqResult(data);
    } catch (err: any) {
      setBoqError(err?.message || 'BOQ anomaly audit failed.');
    } finally {
      setBoqLoading(false);
    }
  };

  // --- Handlers: 5. Vernacular Gazette OCR Translator ---
  const handlePickGazetteFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setGazetteError(null);
    setGazetteSavedToVault(false);
    setGazetteParsing(true);
    try {
      if (file.type.startsWith('image/')) {
        const optimized = await fileToOptimizedMedia(file);
        setGazetteDoc({
          fileName: file.name,
          mimeType: optimized.mimeType,
          base64: optimized.base64,
        });
        setGazetteText('');
      } else {
        const parsed = await parseUploadedDocument(file);
        setGazetteDoc({
          fileName: parsed.fileName,
          mimeType: parsed.mimeType,
          base64: parsed.extractedText ? undefined : parsed.pdfBase64,
          pastedText: parsed.extractedText || undefined,
        });
        if (parsed.extractedText) {
          setGazetteText(parsed.extractedText);
        }
      }
    } catch (err: any) {
      setGazetteError(err?.message || 'Could not load Gazette scan or file.');
    } finally {
      setGazetteParsing(false);
    }
  };

  const handleTranslateGazette = async () => {
    if (!gazetteText.trim() && !gazetteDoc?.base64) return;
    setGazetteLoading(true);
    setGazetteError(null);
    setGazetteSavedToVault(false);
    try {
      const payloadDoc = gazetteText.trim()
        ? {
            fileName: gazetteDoc?.fileName || 'Vernacular Notification',
            mimeType: 'text/plain',
            pastedText: gazetteText.trim(),
          }
        : gazetteDoc;

      const data = await postJson<GazetteTranslateResponse>('/api/translate-gazette', {
        document: payloadDoc,
        sourceLanguage:
          gazetteSourceLang === 'Auto-detect Indian Language' ? undefined : gazetteSourceLang,
      });
      setGazetteResult(data);
    } catch (err: any) {
      setGazetteError(err?.message || 'Gazette translation failed.');
    } finally {
      setGazetteLoading(false);
    }
  };

  const handleSaveGazetteToVault = async () => {
    if (!gazetteResult) return;
    const suggested = suggestLensesForDocument(
      gazetteResult.documentTitle,
      gazetteResult.englishTranslation
    );
    const assignedLenses: LensId[] = suggested.length > 0 ? suggested : ['tender-audit'];

    const combinedText = [
      `Translated from ${gazetteResult.detectedLanguage} (${gazetteResult.gazetteOrCircularRef}${gazetteResult.effectiveDate ? ` · Effective ${gazetteResult.effectiveDate}` : ''})`,
      '',
      'KEY ENFORCEABLE CLAUSES:',
      ...gazetteResult.keyEnforceableClauses.map((c) => `- ${c}`),
      '',
      'FULL ENGLISH TRANSLATION:',
      gazetteResult.englishTranslation,
    ].join('\n');

    const newDoc: VaultDocument = {
      id: `user-gazette-${Date.now()}`,
      title: gazetteResult.documentTitle || gazetteDoc?.fileName || 'Translated Government Gazette',
      category: gazetteResult.suggestedVaultCategory || 'Govt Notification / Circular',
      authority: gazetteResult.issuingAuthority || 'Translated Official Circular',
      source: 'user-uploaded',
      fileName: `${(gazetteResult.documentTitle || 'gazette').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.md`,
      mimeType: 'text/markdown',
      contentText: combinedText,
      assignedLenses,
      autoApply: true,
      extractedClauses: [],
      addedAt: new Date().toISOString(),
    };
    await onAddVaultDocument(newDoc);
    setGazetteSavedToVault(true);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Modular Verification &amp; Field Desk · Loaded on demand so Inspector stays fast
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
          Investigative Verification Tools
        </h1>

        <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
          {TOOL_TABS.map(({ id, label, shortLabel, Icon }) => {
            const active = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTool(id)}
                className={`min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= 1. FACT-CHECK DESK ================= */}
      {activeTool === 'fact-check' && (
        <div className="space-y-5">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  Google Fact Check Tools &amp; Live Newsroom Claim Search
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
                  Queries Google Fact Check Tools ClaimReview records plus live Google Search across Indian and global fact-checkers (Alt News, Boom Live, Factly, PTI Fact Check, PIB Fact Check, Reuters, AFP).
                </p>
              </div>
              <a
                href="https://toolbox.google.com/factcheck/explorer/search/list:recent;hl=en"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-900 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <span>Open Google Fact Check Explorer</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runFactCheck();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={fcQuery}
                onChange={(e) => setFcQuery(e.target.value)}
                placeholder="Paste a viral claim, politician quote, civic completion stat, or WhatsApp forward..."
                className="flex-1 min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <select
                value={fcLang}
                onChange={(e) => setFcLang(e.target.value)}
                aria-label="Fact check language"
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="mr">Marathi (mr)</option>
                <option value="ta">Tamil (ta)</option>
                <option value="te">Telugu (te)</option>
                <option value="bn">Bengali (bn)</option>
              </select>
              <button
                type="submit"
                disabled={fcLoading || !fcQuery.trim()}
                className="min-h-[44px] px-5 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {fcLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{fcLoading ? 'Checking Claim...' : 'Run Fact-Check'}</span>
              </button>
            </form>

            {fcError && (
              <p className="text-xs text-red-700 dark:text-red-400">{fcError}</p>
            )}
          </div>

          {fcResult && (
            <div className="space-y-4">
              {fcResult.claimSearchNotice && (
                <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <span>{fcResult.claimSearchNotice}</span>
                  <a
                    href={fcResult.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>View this exact search on Google Fact Check Explorer</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {fcResult.claimReviews.length > 0 && (
                <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      Google Fact Check Tools ClaimReview Matches ({fcResult.claimReviews.length})
                    </h3>
                    <a
                      href={fcResult.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open in Explorer</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {fcResult.claimReviews.map((item, idx) => (
                      <div key={idx} className="py-3 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span className="font-sans font-bold text-red-700 dark:text-red-400 uppercase">
                            Rating: {item.rating}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.publisher}</span>
                          {item.reviewDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{new Date(item.reviewDate).toLocaleDateString()}</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          “{item.text}”
                        </p>
                        {item.title && (
                          <p className="text-xs text-slate-600 dark:text-slate-300">{item.title}</p>
                        )}
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:underline"
                          >
                            <span>Read original fact-check report</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {fcResult.groundedSummary && (
                <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      {fcResult.groundingMode === 'verification_guide_only'
                        ? 'Primary-Source Verification Plan (Manual Check Required)'
                        : 'Live Google Search Fact-Check Synthesis'}
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500">
                      Checked {new Date(fcResult.checkedAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {fcResult.groundingNotice && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2">
                      {fcResult.groundingNotice}
                    </p>
                  )}
                  <div className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {fcResult.groundedSummary}
                  </div>
                  {fcResult.groundedSources.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Cited Web Sources ({fcResult.groundedSources.length})
                      </p>
                      <ul className="space-y-1">
                        {fcResult.groundedSources.map((src, idx) => (
                          <li key={idx}>
                            <a
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-red-700 dark:text-red-400 hover:underline inline-flex items-center gap-1.5 break-all"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>{src.title}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {fcResult.quickDeskLinks && fcResult.quickDeskLinks.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Direct Verification Searches (Indian &amp; Global Fact-Checkers)
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {fcResult.quickDeskLinks.map((lnk, idx) => (
                          <a
                            key={idx}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-red-700 hover:text-red-700 inline-flex items-center gap-1.5"
                          >
                            <span>{lnk.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= 2. PHOTO FORENSICS, C2PA, SYNTHID & SATELLITE ================= */}
      {activeTool === 'forensics' && (
        <div className="space-y-5">
          <input
            ref={forensicInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/tiff"
            onChange={handleForensicFile}
            className="hidden"
          />

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  EXIF, C2PA Content Credentials, SynthID &amp; Satellite Verification
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Runs 100% locally in your browser (images never leave your device for EXIF/C2PA inspection). Detects WhatsApp metadata stripping, editing/AI software signatures, camera serial timestamps, embedded GPS, and C2PA provenance boxes—paired with direct handoffs to Google SynthID Detector, Reverse-Image Search, Google Earth, and ISRO Bhuvan.
                </p>
              </div>
              <button
                type="button"
                disabled={forensicLoading}
                onClick={() => forensicInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {forensicLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span>{forensicLoading ? 'Inspecting File...' : 'Inspect Original Photo'}</span>
              </button>
            </div>

            {forensicError && (
              <p className="text-xs text-red-700 dark:text-red-400">{forensicError}</p>
            )}

            {/* Direct Portal Handoffs: SynthID, C2PA, Reverse Image & Satellite */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  AI Watermark &amp; Reverse-Image Verification Portals
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={verifyLinks.synthIdPortal}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Google SynthID Detector</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={verifyLinks.contentCredentialsVerify}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-1.5"
                  >
                    <span>C2PA Verify</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={verifyLinks.googleLens}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <span>Google Lens</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={verifyLinks.tinEye}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <span>TinEye</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={verifyLinks.yandexImages}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <span>Yandex Reverse</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Note: Google SynthID Detector does not offer a public REST API key yet — open your authorized SynthID portal above to test imperceptible pixel/audio watermarks.
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" />
                    <span>Satellite &amp; Historical Imagery Cross-Check</span>
                  </p>
                  {inspectorCoords && !manualCoords.lat && (
                    <button
                      type="button"
                      onClick={() =>
                        setManualCoords({
                          lat: inspectorCoords.lat.toFixed(6),
                          lng: inspectorCoords.lng.toFixed(6),
                        })
                      }
                      className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                    >
                      Use Inspector GPS
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={manualCoords.lat}
                    onChange={(e) => setManualCoords((c) => ({ ...c, lat: e.target.value }))}
                    placeholder="Latitude (e.g. 28.6139)"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={manualCoords.lng}
                    onChange={(e) => setManualCoords((c) => ({ ...c, lng: e.target.value }))}
                    placeholder="Longitude (e.g. 77.2090)"
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={verifyLinks.googleEarth}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Google Earth Historical</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={verifyLinks.isroBhuvan}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-1.5"
                  >
                    <span>ISRO Bhuvan 2D</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={verifyLinks.googleMapsSatellite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <span>Maps Satellite</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {verifyLinks.googleStreetView && (
                    <a
                      href={verifyLinks.googleStreetView}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <span>Street View</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {forensicReport && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                {forensicPreviewUrl && (
                  <img
                    src={forensicPreviewUrl}
                    alt={forensicReport.fileName}
                    className="w-full max-h-64 object-contain rounded-lg bg-slate-950"
                  />
                )}
                <div className="text-xs space-y-1 font-mono text-slate-600 dark:text-slate-300">
                  <p className="font-sans font-semibold text-slate-950 dark:text-white break-all">
                    {forensicReport.fileName}
                  </p>
                  <p>
                    {(forensicReport.fileSizeBytes / 1024).toFixed(0)} KB · {forensicReport.mimeType}
                    {forensicReport.width && forensicReport.height
                      ? ` · ${forensicReport.width}×${forensicReport.height}px`
                      : ''}
                  </p>
                  <p>
                    C2PA Credentials: {forensicReport.c2paDetected ? 'Detected' : 'Not embedded'}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Forensic Integrity Signals
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {forensicReport.signals.map((sig, idx) => (
                      <div key={idx} className="py-3 flex items-start gap-3">
                        {sig.severity === 'warning' ? (
                          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        ) : sig.severity === 'caution' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        ) : sig.severity === 'verified' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <MapPin className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {sig.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {sig.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {Object.keys(forensicReport.rawSummary).length > 0 && (
                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
                    <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                      Extracted EXIF / XMP Fields
                    </h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      {Object.entries(forensicReport.rawSummary).map(([k, v]) => (
                        <div key={k} className="border-b border-slate-100 dark:border-slate-800 pb-1">
                          <dt className="font-mono text-[11px] text-slate-500">{k}</dt>
                          <dd className="text-slate-900 dark:text-slate-100 break-words">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= 3. FIELD AUDIO TRANSCRIBER ================= */}
      {activeTool === 'audio' && (
        <div className="space-y-5">
          <input
            ref={audioInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.aac,.flac"
            onChange={handleUploadAudioFile}
            className="hidden"
          />

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  Field Interview &amp; Press-Briefing Transcriber
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Record live audio or upload MP3, WAV, M4A, or WebM clips (up to 16 MB). Produces verbatim speaker-labeled transcripts in English, Hindi, Hinglish, or regional languages plus clean English translation and verifiable claims.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Record Live</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-2 animate-pulse cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop Recording</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Upload Audio</span>
                </button>
              </div>
            </div>

            {audioFileLabel && (
              <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                <span>Ready: {audioFileLabel}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAudioPayload(null);
                    setAudioFileLabel(null);
                  }}
                  className="font-sans text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Language Hint (optional)
                </label>
                <input
                  type="text"
                  value={audioLangHint}
                  onChange={(e) => setAudioLangHint(e.target.value)}
                  placeholder="e.g., Hindi + English, Marathi, Tamil (leave blank for auto)"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Interview / Briefing Context (optional)
                </label>
                <input
                  type="text"
                  value={audioContext}
                  onChange={(e) => setAudioContext(e.target.value)}
                  placeholder="e.g., Ward 14 Executive Engineer press bite on road collapse"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={audioLoading || !audioPayload}
                onClick={handleTranscribeAudio}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-red-700 dark:hover:bg-red-500 dark:hover:text-white disabled:opacity-45 inline-flex items-center gap-2 cursor-pointer"
              >
                {audioLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                <span>{audioLoading ? 'Transcribing & Extracting Claims...' : 'Transcribe & Extract Claims'}</span>
              </button>
            </div>

            {audioError && <p className="text-xs text-red-700 dark:text-red-400">{audioError}</p>}
          </div>

          {audioResult && (
            <div className="space-y-4">
              <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      Verbatim Transcript
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500">
                      Detected: {audioResult.detectedLanguages}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(audioResult.transcript);
                      setCopiedTranscript(true);
                      window.setTimeout(() => setCopiedTranscript(false), 2000);
                    }}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedTranscript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTranscript ? 'Copied' : 'Copy Transcript'}</span>
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 leading-relaxed max-h-72 overflow-y-auto">
                  {audioResult.transcript}
                </pre>

                {audioResult.englishTranslation && (
                  <div className="pt-2">
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      English Translation / Desk Summary
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {audioResult.englishTranslation}
                    </p>
                  </div>
                )}
              </section>

              {audioResult.verifiableClaims.length > 0 && (
                <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Extracted Verifiable Claims ({audioResult.verifiableClaims.length})
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {audioResult.verifiableClaims.map((item, idx) => (
                      <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-[11px] font-mono text-slate-500">{item.speaker}</p>
                          <p className="text-xs font-semibold text-slate-950 dark:text-white">
                            “{item.claim}”
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            Check: {item.verificationAngle}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleFactCheckClaimFromAudio(item.claim)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-red-700 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Fact-Check Claim
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= 4. BOQ & TENDER RATE ANOMALY AUDITOR ================= */}
      {activeTool === 'boq' && (
        <div className="space-y-5">
          <input
            ref={boqInputRef}
            type="file"
            accept={SUPPORTED_DOCUMENT_ACCEPT}
            onChange={handlePickBoqFile}
            className="hidden"
          />

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  BOQ &amp; Tender Rate Anomaly Auditor
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Upload an Excel (`.xlsx`), CSV, Word (`.docx`), or PDF Bill of Quantities to flag outlier unit rates vs CPWD/MoRTH DSR norms, threshold-splitting duplicates, arithmetic mismatches, and missing quality-testing safeguards.
                </p>
              </div>
              <button
                type="button"
                disabled={boqParsing}
                onClick={() => boqInputRef.current?.click()}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {boqParsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                <span>{boqParsing ? 'Reading Spreadsheet...' : boqFileName ? `File: ${boqFileName}` : 'Upload Excel / CSV / PDF BOQ'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Project / Work Category
                </label>
                <input
                  type="text"
                  value={boqProjectType}
                  onChange={(e) => setBoqProjectType(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  State / Municipal Body (optional)
                </label>
                <input
                  type="text"
                  value={boqStateOrCity}
                  onChange={(e) => setBoqStateOrCity(e.target.value)}
                  placeholder="e.g., BMC Mumbai / MCD Delhi / BBMP Bengaluru / PWD UP"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                BOQ Line Items / Tender Schedule Text
              </label>
              <textarea
                rows={6}
                value={boqText}
                onChange={(e) => setBoqText(e.target.value)}
                placeholder="Upload an Excel/CSV/PDF BOQ above or paste item numbers, quantities, units, rates, and total amounts here..."
                className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100 leading-relaxed resize-y"
              />
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled={boqLoading || boqText.trim().length < 25}
                onClick={handleRunBoqAudit}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                {boqLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
                <span>{boqLoading ? 'Auditing BOQ Line Items...' : 'Run BOQ Anomaly Audit'}</span>
              </button>
            </div>

            {boqError && <p className="text-xs text-red-700 dark:text-red-400">{boqError}</p>}
          </div>

          {boqResult && (
            <div className="space-y-4">
              <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                    BOQ Audit Verdict · {boqResult.overallRisk.replace(/_/g, ' ').toUpperCase()}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500">{boqResult.fileName}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {boqResult.summary}
                </p>
              </section>

              {boqResult.anomalies.length > 0 && (
                <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Flagged Rate &amp; Tender Anomalies ({boqResult.anomalies.length})
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {boqResult.anomalies.map((item, idx) => (
                      <div key={idx} className="py-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono">
                          <span className="font-bold text-red-700 dark:text-red-400 uppercase">
                            {item.severity}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600 dark:text-slate-400">
                            {item.category.replace(/_/g, ' ')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800 dark:text-slate-200">{item.itemRef}</span>
                        </div>
                        <p className="text-xs font-semibold text-slate-950 dark:text-white">
                          {item.itemDescription}
                        </p>
                        <p className="text-xs font-mono text-slate-700 dark:text-slate-300">
                          Quoted: {item.quotedValue} · Benchmark: {item.benchmarkReference}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.explanation}
                        </p>
                        <p className="text-[11px] text-slate-700 dark:text-slate-200 pt-1">
                          <strong>RTI / Query:</strong> {item.rtiQuestion}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {(boqResult.missingStandardSafeguards.length > 0 || boqResult.auditQuestions.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {boqResult.missingStandardSafeguards.length > 0 && (
                    <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                      <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                        Missing Standard Safeguards
                      </h3>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {boqResult.missingStandardSafeguards.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {boqResult.auditQuestions.length > 0 && (
                    <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                      <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                        Questions for Executive Engineer / Tender Desk
                      </h3>
                      <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                        {boqResult.auditQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ol>
                    </section>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= 5. BILINGUAL GAZETTE & VERNACULAR OCR TRANSLATOR ================= */}
      {activeTool === 'gazette' && (
        <div className="space-y-5">
          <input
            ref={gazetteInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md,image/jpeg,image/png,image/webp,application/pdf"
            onChange={handlePickGazetteFile}
            className="hidden"
          />

          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  Bilingual Gazette &amp; Vernacular OCR Translator
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Upload a scanned Hindi, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, or Urdu Gazette PDF/photo (or paste vernacular text). Extracts clause-numbered English translations and saves straight into your permanent Acts Vault.
                </p>
              </div>
              <button
                type="button"
                disabled={gazetteParsing}
                onClick={() => gazetteInputRef.current?.click()}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {gazetteParsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
                <span>
                  {gazetteParsing
                    ? 'Reading File...'
                    : gazetteDoc
                      ? `Loaded: ${gazetteDoc.fileName}`
                      : 'Upload Scanned PDF / Photo / Text'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Source Language
                </label>
                <select
                  value={gazetteSourceLang}
                  onChange={(e) => setGazetteSourceLang(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option>Auto-detect Indian Language</option>
                  <option>Hindi (हिन्दी)</option>
                  <option>Marathi (मराठी)</option>
                  <option>Tamil (தமிழ்)</option>
                  <option>Telugu (తెలుగు)</option>
                  <option>Kannada (ಕನ್ನಡ)</option>
                  <option>Bengali (বাংলা)</option>
                  <option>Gujarati (ગુજરાતી)</option>
                  <option>Malayalam (മലയാളം)</option>
                  <option>Urdu (اردو)</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={gazetteLoading || (!gazetteText.trim() && !gazetteDoc?.base64)}
                  onClick={handleTranslateGazette}
                  className="w-full min-h-[42px] px-5 py-2 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {gazetteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
                  <span>{gazetteLoading ? 'Running OCR & Legal Translation...' : 'OCR & Translate to English'}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Vernacular Notification Text (auto-filled for text PDFs, or paste directly)
              </label>
              <textarea
                rows={4}
                value={gazetteText}
                onChange={(e) => setGazetteText(e.target.value)}
                placeholder="Paste Hindi / regional government order text here, or upload a scanned PDF / camera photo of a Gazette page above..."
                className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 leading-relaxed resize-y"
              />
            </div>

            {gazetteError && <p className="text-xs text-red-700 dark:text-red-400">{gazetteError}</p>}
          </div>

          {gazetteResult && (
            <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <p className="text-[11px] font-mono text-slate-500">
                    {gazetteResult.detectedLanguage} · {gazetteResult.gazetteOrCircularRef}
                    {gazetteResult.effectiveDate ? ` · ${gazetteResult.effectiveDate}` : ''}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                    {gazetteResult.documentTitle}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {gazetteResult.issuingAuthority} · Suggested Vault category: {gazetteResult.suggestedVaultCategory}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {gazetteSavedToVault ? (
                    <button
                      type="button"
                      onClick={onOpenVault}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Saved — Open Acts Vault</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveGazetteToVault}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-red-700 dark:hover:bg-red-500 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookMarked className="w-4 h-4" />
                      <span>Save Translated Act to Vault</span>
                    </button>
                  )}
                </div>
              </div>

              {gazetteResult.keyEnforceableClauses.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Key Enforceable Clauses
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {gazetteResult.keyEnforceableClauses.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Clause-Numbered English Translation
                </p>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 leading-relaxed max-h-96 overflow-y-auto">
                  {gazetteResult.englishTranslation}
                </pre>
                <p className="mt-2 text-[11px] text-slate-500">
                  Auto-suggested lenses on Vault save:{' '}
                  {(
                    suggestLensesForDocument(
                      gazetteResult.documentTitle,
                      gazetteResult.englishTranslation
                    ) || ['tender-audit']
                  )
                    .map((id) => LENS_MAP[id]?.shortTitle || id)
                    .join(', ') || 'Tender Auditor'}
                </p>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
