import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  FileUp,
  FolderGit2,
  ListChecks,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { LENSES, LENS_MAP } from '../data/lenses';
import { postJson } from '../lib/api';
import {
  SUPPORTED_DOCUMENT_ACCEPT,
  ParsedUploadedDocument,
  extractTextFromPdfBase64,
  parseUploadedDocument,
  suggestLensesForDocument,
} from '../lib/documentParser';
import { buildGitHubCatalogSnippet } from '../lib/vaultDb';
import {
  CustomClause,
  LensId,
  VaultCategory,
  VaultDocument,
} from '../types/investigation';

interface VaultViewProps {
  documents: VaultDocument[];
  onAddDocument: (doc: VaultDocument) => Promise<void>;
  onUpdateDocument: (doc: VaultDocument) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  onOpenInInspector: (lensId: LensId) => void;
}

const CATEGORIES: VaultCategory[] = [
  'Civic Tender Template',
  'Central / State Act',
  'Govt Notification / Circular',
  'Municipal Bylaw',
];

export const VaultView: React.FC<VaultViewProps> = ({
  documents,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
  onOpenInInspector,
}) => {
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'All' | VaultCategory>('All');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [extractingDocId, setExtractingDocId] = useState<string | null>(null);
  const [copiedGithubId, setCopiedGithubId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [batchIndexStatus, setBatchIndexStatus] = useState<string | null>(null);
  const [batchIndexing, setBatchIndexing] = useState(false);

  const [title, setTitle] = useState('');
  const [authority, setAuthority] = useState('');
  const [category, setCategory] = useState<VaultCategory>('Govt Notification / Circular');
  const [contentText, setContentText] = useState('');
  const [parsedFile, setParsedFile] = useState<ParsedUploadedDocument | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [selectedLenses, setSelectedLenses] = useState<LensId[]>([]);
  const [autoApply, setAutoApply] = useState(true);
  const [saving, setSaving] = useState(false);

  const unindexedPdfDocs = useMemo(
    () => documents.filter((d) => Boolean(d.pdfBase64) && !d.contentText?.trim()),
    [documents]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (categoryFilter !== 'All' && doc.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.authority.toLowerCase().includes(q) ||
        (doc.contentText || '').toLowerCase().includes(q)
      );
    });
  }, [documents, categoryFilter, search]);

  const toggleFormLens = (id: LensId) => {
    setSelectedLenses((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handlePickDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setActionError(null);
    setParsingFile(true);
    try {
      const parsed = await parseUploadedDocument(file);
      setParsedFile(parsed);
      const cleanTitle =
        title.trim() ||
        file.name.replace(/\.(pdf|docx|xlsx|csv|txt|md)$/i, '').replace(/[_-]+/g, ' ').trim();
      if (!title.trim() && cleanTitle) {
        setTitle(cleanTitle);
      }
      if (parsed.extractedText) {
        setContentText(parsed.extractedText);
      }
      if (selectedLenses.length === 0) {
        const suggested = suggestLensesForDocument(cleanTitle, parsed.extractedText);
        if (suggested.length > 0) {
          setSelectedLenses(suggested);
        }
      }
      if (parsed.isScannedPdf && !parsed.pdfBase64 && !parsed.extractedText) {
        setActionError(
          `Scanned PDF "${parsed.fileName}" has no selectable text layer and exceeds 10 MB. Paste key statutory clauses below or upload a compressed/OCR copy.`
        );
      }
    } catch (err: any) {
      setActionError(err?.message || 'Could not parse uploaded file.');
    } finally {
      setParsingFile(false);
    }
  };

  const handleAutoSuggestLenses = () => {
    const suggested = suggestLensesForDocument(title, contentText);
    if (suggested.length > 0) {
      setSelectedLenses(suggested);
      setActionError(null);
    } else {
      setActionError('No automatic lens match found from title/text — tap the relevant beat lens(es) below.');
    }
  };

  const handleBatchIndexAllPdfs = async () => {
    if (unindexedPdfDocs.length === 0 || batchIndexing) return;
    setBatchIndexing(true);
    setActionError(null);
    let indexedCount = 0;
    let scannedCount = 0;

    try {
      for (let i = 0; i < unindexedPdfDocs.length; i++) {
        const doc = unindexedPdfDocs[i];
        setBatchIndexStatus(`Indexing ${i + 1} of ${unindexedPdfDocs.length}: ${doc.title}...`);
        if (!doc.pdfBase64) continue;
        try {
          const extracted = await extractTextFromPdfBase64(doc.pdfBase64);
          if (extracted.text) {
            await onUpdateDocument({
              ...doc,
              contentText: extracted.text,
              pdfBase64: extracted.isScannedPdf ? doc.pdfBase64 : undefined,
            });
            indexedCount++;
          } else {
            scannedCount++;
          }
        } catch {
          scannedCount++;
        }
      }
      setBatchIndexStatus(
        `Indexed ${indexedCount} PDF${indexedCount === 1 ? '' : 's'} into fast searchable text${
          scannedCount > 0 ? ` (${scannedCount} image-only scanned PDF${scannedCount === 1 ? '' : 's'} left as binary fallback)` : ''
        }.`
      );
    } finally {
      setBatchIndexing(false);
    }
  };

  const handleSaveNewDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setActionError('Enter a document title.');
      return;
    }
    if (!parsedFile?.pdfBase64 && !contentText.trim()) {
      setActionError('Upload a PDF, Word, Excel, CSV, or Text file — or paste the clauses below.');
      return;
    }
    if (selectedLenses.length === 0) {
      setActionError('Select at least one investigative lens for this document before saving.');
      return;
    }

    setSaving(true);
    setActionError(null);
    try {
      const trimmedText = contentText.trim();
      const newDoc: VaultDocument = {
        id: `user-${Date.now()}`,
        title: title.trim(),
        category,
        authority: authority.trim() || 'Uploaded Reference Document',
        source: 'user-uploaded',
        fileName:
          parsedFile?.fileName || `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
        mimeType: parsedFile?.mimeType || 'text/markdown',
        contentText: trimmedText || undefined,
        // Never keep multi-MB raw PDF base64 when searchable text was extracted
        pdfBase64: trimmedText ? undefined : parsedFile?.pdfBase64,
        fileSizeBytes: parsedFile?.fileSizeBytes,
        assignedLenses: selectedLenses,
        autoApply,
        extractedClauses: [],
        addedAt: new Date().toISOString(),
      };
      await onAddDocument(newDoc);
      setTitle('');
      setAuthority('');
      setContentText('');
      setParsedFile(null);
      setSelectedLenses([]);
      setAutoApply(true);
      setShowAddForm(false);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to save document to Vault.');
    } finally {
      setSaving(false);
    }
  };

  const handleExtractForVaultDoc = async (doc: VaultDocument) => {
    setExtractingDocId(doc.id);
    setActionError(null);
    try {
      let workingDoc = doc;
      if (!workingDoc.contentText?.trim() && workingDoc.pdfBase64) {
        try {
          const extracted = await extractTextFromPdfBase64(workingDoc.pdfBase64);
          if (extracted.text) {
            workingDoc = {
              ...workingDoc,
              contentText: extracted.text,
              pdfBase64: extracted.isScannedPdf ? workingDoc.pdfBase64 : undefined,
            };
            await onUpdateDocument(workingDoc);
          }
        } catch {
          // Proceed with binary PDF fallback
        }
      }

      const primaryLens = LENS_MAP[workingDoc.assignedLenses[0] || 'tender-audit'];
      const payloadDoc = workingDoc.contentText?.trim()
        ? {
            fileName: workingDoc.fileName,
            mimeType: workingDoc.mimeType,
            pastedText: workingDoc.contentText,
          }
        : {
            fileName: workingDoc.fileName,
            mimeType: workingDoc.mimeType,
            base64: workingDoc.pdfBase64,
          };

      const data = await postJson<{ clauses?: CustomClause[] }>('/api/extract-clauses', {
        document: payloadDoc,
        lensTitle: primaryLens.title,
        legalFramework: workingDoc.authority,
      });
      const extractedClauses: CustomClause[] = data.clauses || [];
      await onUpdateDocument({ ...workingDoc, extractedClauses });
    } catch (err: any) {
      setActionError(err?.message || 'Clause extraction failed.');
    } finally {
      setExtractingDocId(null);
    }
  };

  const handleToggleAutoApply = async (doc: VaultDocument) => {
    await onUpdateDocument({ ...doc, autoApply: !doc.autoApply });
  };

  const handleToggleDocLens = async (doc: VaultDocument, lensId: LensId) => {
    const exists = doc.assignedLenses.includes(lensId);
    const next = exists
      ? doc.assignedLenses.length > 1
        ? doc.assignedLenses.filter((x) => x !== lensId)
        : doc.assignedLenses
      : [...doc.assignedLenses, lensId];
    await onUpdateDocument({ ...doc, assignedLenses: next });
  };

  const handleCopyGithubSnippet = async (doc: VaultDocument) => {
    try {
      await navigator.clipboard.writeText(buildGitHubCatalogSnippet(doc));
      setCopiedGithubId(doc.id);
      window.setTimeout(() => setCopiedGithubId(null), 2500);
    } catch {
      // ignore
    }
  };

  const repoCount = documents.filter((d) => d.source === 'github-repo').length;
  const userCount = documents.filter((d) => d.source === 'user-uploaded').length;
  const activeCount = documents.filter((d) => d.autoApply).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {repoCount} GitHub-hosted baselines · {userCount} device-saved uploads · {activeCount} auto-applied
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
            Notifications, Acts &amp; Civic Tenders Vault
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Store universal civic tender baselines (road resurfacing, water supply, community halls) plus Indian Acts and government circulars permanently. Any document set to Auto-Apply is automatically compared on every field capture.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="min-h-[44px] px-4 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? 'Close Uploader' : 'Add Law / Circular / Tender'}</span>
        </button>
      </div>

      {unindexedPdfDocs.length > 0 && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-amber-950 dark:text-amber-200">
              {unindexedPdfDocs.length} existing PDF{unindexedPdfDocs.length === 1 ? '' : 's'} stored as raw binary files
            </p>
            <p className="text-amber-900/80 dark:text-amber-300/85 leading-relaxed">
              Index them locally once into compact searchable text so inspections stay fast and never hit upload size limits — even with 15+ Acts active.
            </p>
          </div>
          <button
            type="button"
            disabled={batchIndexing}
            onClick={handleBatchIndexAllPdfs}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-red-700 dark:hover:bg-red-500 dark:hover:text-white disabled:opacity-50 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {batchIndexing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>
              {batchIndexing
                ? 'Indexing Locally...'
                : `Index All Unindexed PDFs (${unindexedPdfDocs.length})`}
            </span>
          </button>
        </div>
      )}

      {batchIndexStatus && (
        <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-900 bg-white dark:bg-slate-900 text-xs text-emerald-800 dark:text-emerald-300">
          {batchIndexStatus}
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-lg border border-red-300 dark:border-red-900 bg-white dark:bg-slate-900 text-xs text-red-700 dark:text-red-400">
          {actionError}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleSaveNewDoc}
          className="p-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-4"
        >
          <input
            ref={pdfInputRef}
            type="file"
            accept={SUPPORTED_DOCUMENT_ACCEPT}
            onChange={handlePickDocument}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Add Permanent Reference to Vault
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Supports PDF, Word (.docx), Excel (.xlsx), CSV (.csv), Text (.txt), and Markdown (.md) — indexed locally in your browser.
              </p>
            </div>
            <button
              type="button"
              disabled={parsingFile}
              onClick={() => pdfInputRef.current?.click()}
              className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 dark:hover:border-slate-400 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {parsingFile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileUp className="w-4 h-4" />
              )}
              <span>
                {parsingFile
                  ? 'Indexing File Locally...'
                  : parsedFile
                    ? `${parsedFile.formatLabel}: ${parsedFile.fileName}`
                    : 'Upload PDF / Word / Excel / CSV / TXT'}
              </span>
            </button>
          </div>

          {parsedFile && (
            <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[11px]">
                {parsedFile.formatLabel}
                {parsedFile.pageOrSheetCount
                  ? ` · ${parsedFile.pageOrSheetCount} ${parsedFile.formatLabel === 'Excel (.xlsx)' ? 'sheets' : 'pages'}`
                  : ''}
                {parsedFile.extractedText
                  ? ` · ${Math.max(1, Math.round(parsedFile.extractedText.length / 1024))} KB indexed text`
                  : ' · Image-only scanned PDF fallback'}
                {parsedFile.truncated ? ' (trimmed to fit browser index cap)' : ''}
              </span>
              <button
                type="button"
                onClick={() => {
                  setParsedFile(null);
                  setContentText('');
                }}
                className="text-[11px] font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                Clear file
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Document Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Municipal Road Tender Conditions 2026"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as VaultCategory)}
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Issuing Authority / Gazette Ref
              </label>
              <input
                type="text"
                value={authority}
                onChange={(e) => setAuthority(e.target.value)}
                placeholder="e.g., Municipal PWD / State Transport Dept"
                className="w-full min-h-[42px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Indexed Text / Key Clauses {parsedFile ? '(auto-extracted — you may edit or trim before saving)' : ''}
            </label>
            <textarea
              rows={5}
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              placeholder="Upload a PDF, Word, Excel, CSV, or TXT file above to extract clauses automatically — or paste statutory sections and tender terms directly here..."
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 leading-relaxed resize-y"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Assign to Investigative Lenses ({selectedLenses.length} selected — pin only to relevant beats):
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoSuggestLenses}
                  className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-Suggest</span>
                </button>
                {selectedLenses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedLenses([])}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LENSES.map((lens) => {
                const picked = selectedLenses.includes(lens.id);
                return (
                  <button
                    key={lens.id}
                    type="button"
                    onClick={() => toggleFormLens(lens.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      picked
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lens.number} {lens.shortTitle}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoApply}
                onChange={(e) => setAutoApply(e.target.checked)}
                className="w-4 h-4 accent-red-700"
              />
              <span>Auto-apply automatically on assigned lenses</span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-red-700 dark:hover:bg-red-500 dark:hover:text-white disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving to Vault...' : 'Save Permanently to Vault'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Acts, circulars, tenders..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              {documents.length === 0
                ? 'No Official Acts, Notifications, or Tenders Uploaded Yet'
                : 'No Matching Vault Documents'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
              {documents.length === 0
                ? 'Upload official Gazette PDFs, Acts, Supreme Court guidelines, government circulars, or standard municipal tenders here to store them permanently on your device, or commit them into public/vault-docs/ in your GitHub repository.'
                : 'Try clearing your search filter or switching categories.'}
            </p>
            {documents.length === 0 && (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload First Official Document</span>
              </button>
            )}
          </div>
        ) : (
          filtered.map((doc) => {
          const isExpanded = expandedDocId === doc.id;
          return (
            <div key={doc.id} className="p-4 sm:p-5 space-y-3">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {doc.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{doc.authority}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {doc.source === 'github-repo' ? 'Hosted in GitHub Repo' : 'Saved on Device (IndexedDB)'}
                    </span>
                    {doc.contentText?.trim() ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          Indexed Text ({Math.max(1, Math.round(doc.contentText.length / 1024))} KB)
                        </span>
                      </>
                    ) : doc.pdfBase64 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-amber-700 dark:text-amber-400">
                          Raw PDF {doc.fileSizeBytes ? `(${(doc.fileSizeBytes / 1024 / 1024).toFixed(1)} MB)` : ''} · Needs Indexing
                        </span>
                      </>
                    ) : null}
                  </div>

                  <h3 className="font-display text-base sm:text-lg font-semibold text-slate-950 dark:text-white leading-snug">
                    {doc.title}
                  </h3>

                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Assigned to:{' '}
                    {doc.assignedLenses
                      .map((id) => LENS_MAP[id]?.shortTitle || id)
                      .join(', ')}
                    {doc.extractedClauses.length > 0 && (
                      <span className="font-mono text-emerald-700 dark:text-emerald-400 ml-2">
                        · {doc.extractedClauses.length} Decisions clauses ready
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleAutoApply(doc)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      doc.autoApply
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-900'
                    }`}
                  >
                    {doc.autoApply ? 'Auto-Apply: ON' : 'Auto-Apply: OFF'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isExpanded ? 'Hide Details' : 'Study / Configure'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenInInspector(doc.assignedLenses[0] || 'tender-audit')}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Use Now
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
                  {doc.contentText && (
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5" />
                        <span>Reference Clauses &amp; Legal Text</span>
                      </p>
                      <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 leading-relaxed max-h-64 overflow-y-auto">
                        {doc.contentText}
                      </pre>
                    </div>
                  )}

                  <div>
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-2">
                      Pin this document to lenses:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {LENSES.map((lens) => {
                        const pinned = doc.assignedLenses.includes(lens.id);
                        return (
                          <button
                            key={lens.id}
                            type="button"
                            onClick={() => handleToggleDocLens(doc, lens.id)}
                            className={`min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                              pinned
                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {lens.number} {lens.shortTitle}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={extractingDocId === doc.id}
                        onClick={() => handleExtractForVaultDoc(doc)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>
                          {extractingDocId === doc.id
                            ? 'Extracting Clauses...'
                            : doc.extractedClauses.length > 0
                              ? 'Re-extract Decisions Clauses'
                              : 'Extract & Save Decisions Clauses'}
                        </span>
                      </button>

                      {doc.source === 'user-uploaded' && (
                        <button
                          type="button"
                          onClick={() => handleCopyGithubSnippet(doc)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedGithubId === doc.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedGithubId === doc.id
                              ? 'Copied catalog.json entry'
                              : 'Copy GitHub catalog.json entry'}
                          </span>
                        </button>
                      )}
                    </div>

                    {doc.source === 'user-uploaded' && (
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
          })
        )}
      </div>

      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-start gap-4">
        <FolderGit2 className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" />
        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <h2 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            Hosting Permanent Laws &amp; Circulars Inside Your GitHub Repo
          </h2>
          <p>
            Every time you push this app to GitHub, the folder <code className="font-mono text-[11px] text-slate-900 dark:text-slate-100">public/vault-docs/</code> travels inside your repository. To add a new permanent Act, tender template, or govt PDF across every mobile phone automatically, commit the file into <code className="font-mono text-[11px]">public/vault-docs/</code> and append its JSON entry to <code className="font-mono text-[11px]">public/vault-docs/catalog.json</code>.
          </p>
        </div>
      </section>
    </div>
  );
};
