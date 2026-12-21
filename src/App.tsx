import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Camera,
  ChevronDown,
  FileSpreadsheet,
  FolderArchive,
  Languages,
  Mic,
  Moon,
  ScanEye,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { CameraModal } from './components/CameraModal';
import { CaseFilesView } from './components/CaseFilesView';
import { DocumentAuditPanel } from './components/DocumentAuditPanel';
import { FieldManualView } from './components/FieldManualView';
import { InspectionResultsPanel } from './components/InspectionResultsPanel';
import { LensDirectoryView } from './components/LensDirectoryView';
import { SpatialEvidenceCanvas } from './components/SpatialEvidenceCanvas';
import { VaultView } from './components/VaultView';
import type { DeskToolId } from './components/ToolsDeskView';
import { BEAT_GROUPS, LENSES, LENS_MAP } from './data/lenses';

const ToolsDeskView = lazy(() =>
  import('./components/ToolsDeskView').then((m) => ({ default: m.ToolsDeskView }))
);
import { BUILTIN_VAULT_DOCUMENTS } from './data/vaultSeed';
import { OfflineIndicator, PWAInstallButton } from './hooks/usePWA';
import { postJson } from './lib/api';
import {
  extractTextFromPdfBase64,
  parseUploadedDocument,
} from './lib/documentParser';
import {
  buildCaseMarkdownReport,
  captureCurrentCoords,
  createThumbnailDataUrl,
  downloadTextFile,
  fileToOptimizedMedia,
} from './lib/mediaUtils';
import {
  deleteUserVaultDocument,
  loadAllVaultDocuments,
  saveUserVaultDocument,
  saveVaultDocumentPreference,
} from './lib/vaultDb';
import {
  CustomClause,
  DocumentAttachment,
  EvidenceMedia,
  FieldCaseRecord,
  InspectionResponse,
  LensId,
  VaultDocument,
} from './types/investigation';

type AppTab = 'inspector' | 'vault' | 'tools' | 'lenses' | 'cases' | 'manual';

const STORAGE_CASES_KEY = 'toi_field_cases_v1';
const STORAGE_THEME_KEY = 'toi_field_theme_v1';
const MAX_CLIENT_BINARY_VAULT_PDFS = 2;
const MAX_CLIENT_BINARY_VAULT_BASE64_CHARS = 8_000_000;

function buildCompactVaultPayload(docs: VaultDocument[]) {
  let binaryCount = 0;
  let binaryChars = 0;

  return docs.map((doc) => {
    const trimmedText = doc.contentText?.trim();
    if (trimmedText) {
      return {
        title: doc.title,
        category: doc.category,
        authority: doc.authority,
        contentText: trimmedText,
        mimeType: doc.mimeType,
      };
    }

    const canAttachBinary =
      Boolean(doc.pdfBase64) &&
      doc.mimeType === 'application/pdf' &&
      binaryCount < MAX_CLIENT_BINARY_VAULT_PDFS &&
      binaryChars + (doc.pdfBase64?.length || 0) <= MAX_CLIENT_BINARY_VAULT_BASE64_CHARS;

    if (canAttachBinary && doc.pdfBase64) {
      binaryCount++;
      binaryChars += doc.pdfBase64.length;
      return {
        title: doc.title,
        category: doc.category,
        authority: doc.authority,
        pdfBase64: doc.pdfBase64,
        mimeType: doc.mimeType,
      };
    }

    return {
      title: doc.title,
      category: doc.category,
      authority: doc.authority,
      contentText: `[Unindexed scanned PDF reference: ${doc.title} (${doc.authority}). Open Acts Vault to paste key clauses or split if needed.]`,
      mimeType: doc.mimeType,
    };
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('inspector');
  const [activeDeskTool, setActiveDeskTool] = useState<DeskToolId>('fact-check');
  const [activeLensId, setActiveLensId] = useState<LensId>('tender-audit');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  // Permanent Vault State (GitHub-hosted baselines + IndexedDB user PDFs/circulars)
  const [vaultDocuments, setVaultDocuments] = useState<VaultDocument[]>(
    BUILTIN_VAULT_DOCUMENTS
  );

  // Inspection workspace state
  const [media, setMedia] = useState<EvidenceMedia | null>(null);
  const [referenceMedia, setReferenceMedia] = useState<EvidenceMedia | null>(null);
  const [documentAttachment, setDocumentAttachment] = useState<DocumentAttachment | null>(null);
  const [customClauses, setCustomClauses] = useState<CustomClause[]>([]);
  const [locationLabel, setLocationLabel] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [reporterNotes, setReporterNotes] = useState('');
  const [autoDetectScene, setAutoDetectScene] = useState(true);

  // Run states
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStage, setAnalysisStage] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [result, setResult] = useState<InspectionResponse | null>(null);
  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(null);
  const [caseSaved, setCaseSaved] = useState(false);

  const [parsingDoc, setParsingDoc] = useState(false);
  const [extractingClauses, setExtractingClauses] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [mobileLensSheetOpen, setMobileLensSheetOpen] = useState(false);

  // Saved Cases
  const [savedCases, setSavedCases] = useState<FieldCaseRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CASES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const activeLens = LENS_MAP[activeLensId];

  const vaultDocumentsForLens = useMemo(
    () => vaultDocuments.filter((doc) => doc.assignedLenses.includes(activeLensId)),
    [vaultDocuments, activeLensId]
  );

  const activeVaultDocsForLens = useMemo(
    () => vaultDocumentsForLens.filter((doc) => doc.autoApply),
    [vaultDocumentsForLens]
  );

  const activeVaultPayload = useMemo(
    () => buildCompactVaultPayload(activeVaultDocsForLens),
    [activeVaultDocsForLens]
  );

  // Hydrate Vault from IndexedDB + GitHub /vault-docs/catalog.json
  useEffect(() => {
    let mounted = true;
    loadAllVaultDocuments()
      .then((docs) => {
        if (mounted && docs.length > 0) setVaultDocuments(docs);
      })
      .catch(() => {
        // Keep built-in GitHub seed documents
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync dark theme class on documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist saved cases
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CASES_KEY, JSON.stringify(savedCases.slice(0, 30)));
    } catch {
      // ignore quota limits
    }
  }, [savedCases]);

  const handleAddVaultDoc = async (doc: VaultDocument) => {
    await saveUserVaultDocument(doc);
    setVaultDocuments((prev) => [doc, ...prev]);
  };

  const handleUpdateVaultDoc = async (updated: VaultDocument) => {
    await saveVaultDocumentPreference(updated);
    setVaultDocuments((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d))
    );
  };

  const handleDeleteVaultDoc = async (id: string) => {
    await deleteUserVaultDocument(id);
    setVaultDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSelectLens = (lensId: LensId) => {
    setActiveLensId(lensId);
    setActiveTab('inspector');
    setMobileLensSheetOpen(false);
    setResult(null);
    setAnalysisError(null);
    setSelectedDetectionId(null);
    setCaseSaved(false);
  };

  const handleUploadMedia = async (file: File) => {
    setAnalysisError(null);
    setResult(null);
    setSelectedDetectionId(null);
    setCaseSaved(false);
    try {
      const optimized = await fileToOptimizedMedia(file);
      setMedia(optimized);
    } catch (err: any) {
      setAnalysisError(err?.message || 'Unable to process uploaded media.');
    }
  };

  const handleUploadReference = async (file: File) => {
    setAnalysisError(null);
    try {
      const optimized = await fileToOptimizedMedia(file);
      setReferenceMedia(optimized);
    } catch (err: any) {
      setAnalysisError(err?.message || 'Unable to process reference photo.');
    }
  };

  const handleUploadDocument = async (file: File) => {
    setExtractError(null);
    setParsingDoc(true);
    try {
      const parsed = await parseUploadedDocument(file);
      if (parsed.isScannedPdf && !parsed.pdfBase64 && !parsed.extractedText) {
        setExtractError(
          `Scanned PDF "${parsed.fileName}" has no selectable text and exceeds 10 MB. Paste key clauses below or upload a smaller scanned file.`
        );
      }
      setDocumentAttachment((prev) => ({
        fileName: parsed.fileName,
        mimeType: parsed.mimeType,
        base64: parsed.pdfBase64,
        pastedText: parsed.extractedText || prev?.pastedText || '',
      }));
    } catch (err: any) {
      setExtractError(err?.message || 'Unable to parse attached document.');
    } finally {
      setParsingDoc(false);
    }
  };

  const handleExtractClauses = async () => {
    if (!documentAttachment?.base64 && !documentAttachment?.pastedText?.trim()) return;
    setExtractingClauses(true);
    setExtractError(null);
    try {
      const payloadDoc = documentAttachment.pastedText?.trim()
        ? {
            fileName: documentAttachment.fileName,
            mimeType: documentAttachment.mimeType,
            pastedText: documentAttachment.pastedText,
          }
        : documentAttachment;
      const data = await postJson<{ clauses?: CustomClause[] }>('/api/extract-clauses', {
        document: payloadDoc,
        lensTitle: activeLens.title,
        legalFramework: activeLens.legalFramework,
      });
      setCustomClauses(data.clauses || []);
    } catch (err: any) {
      setExtractError(err?.message || 'Could not extract clauses.');
    } finally {
      setExtractingClauses(false);
    }
  };

  const handleLocate = async () => {
    setLocating(true);
    try {
      const position = await captureCurrentCoords();
      setCoords(position);
      if (!locationLabel.trim()) {
        setLocationLabel(`GPS ${position.lat.toFixed(4)}, ${position.lng.toFixed(4)}`);
      }
    } catch (err: any) {
      setAnalysisError(err?.message || 'Location capture unavailable.');
    } finally {
      setLocating(false);
    }
  };

  const handleRunInspection = async () => {
    if (!media) {
      setAnalysisError('Capture a photo/clip with the camera or upload field media before running the audit.');
      return;
    }
    setIsAnalyzing(true);
    setAnalysisStage(null);
    setAnalysisError(null);
    setSelectedDetectionId(null);
    setCaseSaved(false);

    try {
      // Auto-index any active Vault PDFs that still only store raw binary pdfBase64
      // so we send compact searchable text instead of multi-MB binary PDFs (prevents HTTP 413)
      const unindexedActive = activeVaultDocsForLens.filter(
        (doc) => Boolean(doc.pdfBase64) && !doc.contentText?.trim()
      );
      let preparedVaultDocs = activeVaultDocsForLens;

      if (unindexedActive.length > 0) {
        preparedVaultDocs = [];
        let doneCount = 0;
        for (const doc of activeVaultDocsForLens) {
          if (doc.pdfBase64 && !doc.contentText?.trim()) {
            doneCount++;
            setAnalysisStage(`Indexing Vault PDF ${doneCount}/${unindexedActive.length}...`);
            try {
              const extracted = await extractTextFromPdfBase64(doc.pdfBase64);
              if (extracted.text) {
                const updatedDoc: VaultDocument = {
                  ...doc,
                  contentText: extracted.text,
                  pdfBase64: extracted.isScannedPdf ? doc.pdfBase64 : undefined,
                };
                await handleUpdateVaultDoc(updatedDoc);
                preparedVaultDocs.push(updatedDoc);
                continue;
              }
            } catch {
              // Keep original doc as fallback if browser PDF extraction fails
            }
          }
          preparedVaultDocs.push(doc);
        }
      }

      setAnalysisStage(
        autoDetectScene ? 'Detecting Scene & Auditing...' : 'Analyzing Evidence...'
      );

      // Combine permanent Vault clauses from active auto-applied docs with site-specific extracted clauses
      const vaultClauses: CustomClause[] = preparedVaultDocs.flatMap(
        (doc) => doc.extractedClauses || []
      );
      const mergedClauses = [...customClauses, ...vaultClauses];

      const compactSiteDoc = documentAttachment
        ? documentAttachment.pastedText?.trim()
          ? {
              fileName: documentAttachment.fileName,
              mimeType: documentAttachment.mimeType,
              pastedText: documentAttachment.pastedText,
            }
          : documentAttachment
        : undefined;

      const data = await postJson<InspectionResponse>('/api/inspect', {
        lens: activeLens,
        autoDetectScene,
        media: {
          base64: media.base64,
          mimeType: media.mimeType,
          kind: media.kind,
        },
        referenceMedia:
          activeLens.supportsBeforeAfter && referenceMedia
            ? { base64: referenceMedia.base64, mimeType: referenceMedia.mimeType }
            : undefined,
        document: compactSiteDoc,
        vaultDocuments: buildCompactVaultPayload(preparedVaultDocs),
        reporterNotes,
        locationLabel,
        customClauses: mergedClauses,
      });
      setResult(data);
    } catch (err: any) {
      setAnalysisError(err?.message || 'Field inspection failed.');
    } finally {
      setIsAnalyzing(false);
      setAnalysisStage(null);
    }
  };

  const handleSaveCase = async () => {
    if (!result || !media) return;
    let thumbnailDataUrl: string | undefined;
    if (media.kind === 'image') {
      try {
        thumbnailDataUrl = await createThumbnailDataUrl(media.dataUrl);
      } catch {
        thumbnailDataUrl = undefined;
      }
    }
    const effectiveLensId = result.appliedLensId || activeLens.id;
    const effectiveLensTitle = result.appliedLensTitle || activeLens.title;
    const newRecord: FieldCaseRecord = {
      id: `case-${Date.now()}`,
      lensId: effectiveLensId,
      lensTitle: effectiveLensTitle,
      createdAt: result.analyzedAt || new Date().toISOString(),
      locationLabel: locationLabel || undefined,
      coords: coords || undefined,
      thumbnailDataUrl,
      mediaType: media.kind,
      documentName: documentAttachment?.fileName,
      reporterNotes: reporterNotes || undefined,
      result,
    };
    setSavedCases((prev) => [newRecord, ...prev]);
    setCaseSaved(true);
  };

  const handleExportCurrentMarkdown = () => {
    if (!result) return;
    const effectiveLensId = result.appliedLensId || activeLens.id;
    const effectiveLensTitle = result.appliedLensTitle || activeLens.title;
    const tempRecord: FieldCaseRecord = {
      id: `export-${Date.now()}`,
      lensId: effectiveLensId,
      lensTitle: effectiveLensTitle,
      createdAt: result.analyzedAt || new Date().toISOString(),
      locationLabel: locationLabel || undefined,
      coords: coords || undefined,
      mediaType: media?.kind || 'image',
      documentName: documentAttachment?.fileName,
      reporterNotes: reporterNotes || undefined,
      result,
    };
    const md = buildCaseMarkdownReport(tempRecord);
    downloadTextFile(`toi-roving-i-${effectiveLensId}-${Date.now()}.md`, md);
  };

  const handleOpenSavedCase = (record: FieldCaseRecord) => {
    setActiveLensId(record.lensId);
    setResult(record.result);
    setLocationLabel(record.locationLabel || '');
    setCoords(record.coords || null);
    setReporterNotes(record.reporterNotes || '');
    setSelectedDetectionId(null);
    setCaseSaved(true);
    if (record.thumbnailDataUrl) {
      setMedia({
        dataUrl: record.thumbnailDataUrl,
        base64: record.thumbnailDataUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        kind: 'image',
        fileName: `${record.id}.jpg`,
      });
    }
    setActiveTab('inspector');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-[54px] md:h-16 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveTab('inspector')}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="/toi-logo.png"
            alt="The Times of India logo"
            className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 object-contain"
          />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
            TOI ROVING I
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          {(
            [
              { id: 'inspector', label: 'Inspector' },
              { id: 'vault', label: `Acts Vault (${vaultDocuments.length})` },
              { id: 'tools', label: 'Tools Desk' },
              { id: 'lenses', label: '12 Lenses' },
              { id: 'cases', label: `Cases (${savedCases.length})` },
              { id: 'manual', label: 'Manual' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-16 inline-flex items-center border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === item.id
                  ? 'border-red-700 dark:border-red-500 text-slate-950 dark:text-white font-semibold'
                  : 'border-transparent hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('inspector');
              setCameraOpen(true);
            }}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Live Camera</span>
          </button>
        </div>
      </header>

      {/* Main Content Shell */}
      <div className="flex-1 flex pb-20 md:pb-0">
        {(activeTab === 'inspector' || activeTab === 'tools') && (
          <aside className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                12 Lenses &amp; Verification Tools
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Spatial audit, Decisions 2 &amp; field verification
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <div>
                <p className="px-2.5 mb-1 text-[11px] font-semibold text-red-700 dark:text-red-400">
                  Verification Tools (5)
                </p>
                <div className="space-y-0.5">
                  {(
                    [
                      { id: 'fact-check', label: 'Fact-Check Desk', Icon: Search },
                      { id: 'forensics', label: 'Photo Forensics & SynthID', Icon: ShieldCheck },
                      { id: 'audio', label: 'Audio Transcriber', Icon: Mic },
                      { id: 'boq', label: 'BOQ Rate Auditor', Icon: FileSpreadsheet },
                      { id: 'gazette', label: 'Gazette OCR Translator', Icon: Languages },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = activeTab === 'tools' && activeDeskTool === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setActiveDeskTool(id);
                          setActiveTab('tools');
                        }}
                        className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-red-700 text-white font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <Icon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? 'text-white' : 'text-red-700 dark:text-red-400'
                          }`}
                        />
                        <span className="text-xs truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-4">
                {BEAT_GROUPS.map((beat) => (
                  <div key={beat}>
                    <p className="px-2.5 mb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {beat}
                    </p>
                    <div className="space-y-0.5">
                      {LENSES.filter((l) => l.beat === beat).map((lens) => {
                        const active = activeTab === 'inspector' && lens.id === activeLensId;
                        return (
                          <button
                            key={lens.id}
                            type="button"
                            onClick={() => handleSelectLens(lens.id)}
                            className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <span
                              className={`font-mono text-[11px] tabular-nums shrink-0 ${
                                active
                                  ? 'text-red-400 dark:text-red-700'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {lens.number}
                            </span>
                            <span className="text-xs truncate">{lens.shortTitle}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <PWAInstallButton variant="compact" />
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-slate-400 flex items-center justify-between cursor-pointer"
              >
                <span>{theme === 'dark' ? 'Night-Beat Dark' : 'Daylight Mode'}</span>
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            </div>
          </aside>
        )}

        <main className="flex-1 min-w-0">
          {activeTab === 'inspector' && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 lg:hidden mb-2">
                    <button
                      type="button"
                      onClick={() => setMobileLensSheetOpen(true)}
                      className="min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="font-mono text-red-700 dark:text-red-400">
                        {activeLens.number}
                      </span>
                      <span className="truncate max-w-[180px]">{activeLens.shortTitle}</span>
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    </button>
                    <PWAInstallButton variant="compact" />
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Lens {activeLens.number} of 12 · {activeLens.beat} · {activeVaultDocsForLens.length} Vault rulebook{activeVaultDocsForLens.length === 1 ? '' : 's'} active
                  </p>
                  <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white leading-tight">
                    {activeLens.title}
                  </h1>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoDetectScene}
                    onClick={() => setAutoDetectScene((prev) => !prev)}
                    title="Automatically detect the actual scene and apply matching Indian legal rubrics"
                    className={`min-h-[46px] px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      autoDetectScene
                        ? 'border-slate-900 dark:border-slate-200 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Detect: {autoDetectScene ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isAnalyzing || !media}
                    onClick={handleRunInspection}
                    className="flex-1 sm:flex-initial min-h-[46px] px-6 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ScanEye className="w-4 h-4" />
                    <span>
                      {isAnalyzing
                        ? analysisStage || 'Analyzing Evidence...'
                        : 'Run Spatial + Decisions Audit'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-7 space-y-5">
                  <SpatialEvidenceCanvas
                    media={media}
                    referenceMedia={referenceMedia}
                    supportsBeforeAfter={activeLens.supportsBeforeAfter}
                    allowVideo={activeLens.primaryMediaTypes === 'image_or_video'}
                    detections={result?.spatial.detections || []}
                    selectedDetectionId={selectedDetectionId}
                    onSelectDetection={setSelectedDetectionId}
                    onOpenCamera={() => setCameraOpen(true)}
                    onUploadMedia={handleUploadMedia}
                    onUploadReference={handleUploadReference}
                    onClearReference={() => setReferenceMedia(null)}
                    locationLabel={locationLabel}
                    coords={coords}
                    onLocate={handleLocate}
                    locating={locating}
                    isAnalyzing={isAnalyzing}
                  />

                  <DocumentAuditPanel
                    lens={activeLens}
                    vaultDocumentsForLens={vaultDocumentsForLens}
                    onToggleVaultDoc={(doc) =>
                      handleUpdateVaultDoc({ ...doc, autoApply: !doc.autoApply })
                    }
                    onOpenVault={() => setActiveTab('vault')}
                    documentAttachment={documentAttachment}
                    onChangeDocument={setDocumentAttachment}
                    onUploadDocument={handleUploadDocument}
                    parsingDoc={parsingDoc}
                    customClauses={customClauses}
                    onToggleClause={(id) =>
                      setCustomClauses((prev) =>
                        prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c))
                      )
                    }
                    onExtractClauses={handleExtractClauses}
                    extracting={extractingClauses}
                    extractError={extractError}
                    locationLabel={locationLabel}
                    onChangeLocationLabel={setLocationLabel}
                    reporterNotes={reporterNotes}
                    onChangeReporterNotes={setReporterNotes}
                  />
                </div>

                <div className="xl:col-span-5">
                  <InspectionResultsPanel
                    lens={activeLens}
                    result={result}
                    isAnalyzing={isAnalyzing}
                    error={analysisError}
                    selectedDetectionId={selectedDetectionId}
                    onSelectDetection={setSelectedDetectionId}
                    onSaveCase={handleSaveCase}
                    caseSaved={caseSaved}
                    onExportMarkdown={handleExportCurrentMarkdown}
                    media={media}
                    documentAttachment={documentAttachment}
                    activeVaultDocuments={activeVaultPayload}
                    onSwitchToLens={(lensId) => setActiveLensId(lensId)}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vault' && (
            <VaultView
              documents={vaultDocuments}
              onAddDocument={handleAddVaultDoc}
              onUpdateDocument={handleUpdateVaultDoc}
              onDeleteDocument={handleDeleteVaultDoc}
              onOpenInInspector={handleSelectLens}
            />
          )}

          {activeTab === 'tools' && (
            <Suspense
              fallback={
                <div className="max-w-6xl mx-auto px-6 py-12 text-xs text-slate-500">
                  Loading verification desk...
                </div>
              }
            >
              <ToolsDeskView
                initialTool={activeDeskTool}
                initialFactCheckQuery={result?.spatial.headline || ''}
                inspectorCoords={coords}
                onAddVaultDocument={handleAddVaultDoc}
                onOpenVault={() => setActiveTab('vault')}
              />
            </Suspense>
          )}

          {activeTab === 'lenses' && (
            <LensDirectoryView
              activeLensId={activeLensId}
              onSelectLens={handleSelectLens}
            />
          )}

          {activeTab === 'cases' && (
            <CaseFilesView
              cases={savedCases}
              onOpenCase={handleOpenSavedCase}
              onUpdateCase={(updated) =>
                setSavedCases((prev) =>
                  prev.map((item) => (item.id === updated.id ? updated : item))
                )
              }
              onExportCase={(record) =>
                downloadTextFile(
                  `toi-roving-i-${record.lensId}-${record.id}.md`,
                  buildCaseMarkdownReport(record)
                )
              }
              onDeleteCase={(id) =>
                setSavedCases((prev) => prev.filter((item) => item.id !== id))
              }
              onStartNew={() => setActiveTab('inspector')}
            />
          )}

          {activeTab === 'manual' && (
            <FieldManualView
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (5 thumb tabs, compact 56px) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 pb-safe bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {(
          [
            { id: 'inspector', label: 'Inspect', Icon: ScanEye },
            { id: 'vault', label: 'Vault', Icon: BookMarked },
            { id: 'tools', label: 'Tools', Icon: Wrench },
            { id: 'cases', label: 'Cases', Icon: FolderArchive },
            { id: 'manual', label: 'Manual', Icon: BookOpen },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active
                  ? 'text-red-700 dark:text-red-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile 12-Lens Switcher Bottom Sheet */}
      {mobileLensSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Switch Investigative Lens"
        >
          <div className="w-full max-h-[82dvh] rounded-t-2xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3" />
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Choose Investigative Lens (12)
              </h2>
              <button
                type="button"
                onClick={() => setMobileLensSheetOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="Close lens selector"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-4 pb-safe space-y-5">
              {BEAT_GROUPS.map((beat) => (
                <div key={beat}>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    {beat}
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {LENSES.filter((l) => l.beat === beat).map((lens) => {
                      const active = lens.id === activeLensId;
                      return (
                        <button
                          key={lens.id}
                          type="button"
                          onClick={() => handleSelectLens(lens.id)}
                          className={`w-full min-h-[54px] px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                              : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">
                              <span className="font-mono text-xs mr-2 opacity-70">
                                {lens.number}
                              </span>
                              {lens.shortTitle}
                            </p>
                            <p
                              className={`text-[11px] truncate ${
                                active
                                  ? 'text-slate-300 dark:text-slate-600'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {lens.legalFramework}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <CameraModal
        open={cameraOpen}
        allowVideo={activeLens.primaryMediaTypes === 'image_or_video'}
        onClose={() => setCameraOpen(false)}
        onCapture={(captured) => {
          setMedia(captured);
          setResult(null);
          setSelectedDetectionId(null);
          setAnalysisError(null);
          setCaseSaved(false);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
