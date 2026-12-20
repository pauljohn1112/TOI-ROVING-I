import React, { useRef, useState } from 'react';
import { BookMarked, CheckSquare, FileUp, ListChecks, Loader2, Square, Trash2 } from 'lucide-react';
import { SUPPORTED_DOCUMENT_ACCEPT } from '../lib/documentParser';
import {
  CustomClause,
  DocumentAttachment,
  LensDefinition,
  VaultDocument,
} from '../types/investigation';

interface DocumentAuditPanelProps {
  lens: LensDefinition;
  vaultDocumentsForLens: VaultDocument[];
  onToggleVaultDoc: (doc: VaultDocument) => void;
  onOpenVault: () => void;
  documentAttachment: DocumentAttachment | null;
  onChangeDocument: (doc: DocumentAttachment | null) => void;
  onUploadDocument: (file: File) => void;
  parsingDoc?: boolean;
  customClauses: CustomClause[];
  onToggleClause: (id: string) => void;
  onExtractClauses: () => void;
  extracting: boolean;
  extractError: string | null;
  locationLabel: string;
  onChangeLocationLabel: (v: string) => void;
  reporterNotes: string;
  onChangeReporterNotes: (v: string) => void;
}

export const DocumentAuditPanel: React.FC<DocumentAuditPanelProps> = ({
  lens,
  vaultDocumentsForLens,
  onToggleVaultDoc,
  onOpenVault,
  documentAttachment,
  onChangeDocument,
  onUploadDocument,
  parsingDoc = false,
  customClauses,
  onToggleClause,
  onExtractClauses,
  extracting,
  extractError,
  locationLabel,
  onChangeLocationLabel,
  reporterNotes,
  onChangeReporterNotes,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [expanded, setExpanded] = useState(true);

  const hasDocContent = Boolean(
    documentAttachment?.base64 || documentAttachment?.pastedText?.trim()
  );
  const activeVaultCount = vaultDocumentsForLens.filter((d) => d.autoApply).length;

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadDocument(file);
    e.target.value = '';
  };

  return (
    <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_DOCUMENT_ACCEPT}
        onChange={handleFileSelect}
        className="hidden"
      />

      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Vault Rulebooks, Site Tender File &amp; Field Notes
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeVaultCount} permanent Vault {activeVaultCount === 1 ? 'document' : 'documents'} auto-applied · upload PDF, Word, Excel, CSV, or TXT below
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="min-h-[36px] px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white cursor-pointer"
        >
          {expanded ? 'Collapse' : 'Expand'}
        </button>
      </div>

      {expanded && (
        <div className="p-4 space-y-4">
          <div className="pb-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <BookMarked className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                <span>Permanent Vault Laws &amp; Tender Baselines for This Lens</span>
              </p>
              <button
                type="button"
                onClick={onOpenVault}
                className="text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Vault
              </button>
            </div>

            {vaultDocumentsForLens.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No Vault documents pinned to this lens yet. Open the Vault to pin Acts or universal tender templates.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {vaultDocumentsForLens.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onToggleVaultDoc(doc)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer ${
                      doc.autoApply
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {doc.autoApply ? 'Active: ' : '+ '}
                    {doc.title.replace(/\s*\(Universal Baseline\)/i, '')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="field-location-input"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Site / Junction / Ward Location
              </label>
              <input
                id="field-location-input"
                type="text"
                value={locationLabel}
                onChange={(e) => onChangeLocationLabel(e.target.value)}
                placeholder="Enter street, ward, junction, or site name"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 dark:focus:border-slate-400"
              />
            </div>
            <div>
              <label
                htmlFor="field-notes-input"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Reporter Field Context
              </label>
              <input
                id="field-notes-input"
                type="text"
                value={reporterNotes}
                onChange={(e) => onChangeReporterNotes(e.target.value)}
                placeholder="Add factual context (date observed, agency, work order no.)"
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-slate-900 dark:focus:border-slate-400"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="tender-text-input"
                className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
              >
                Site-Specific Tender / BOQ / Circular (PDF, Word, Excel, CSV, TXT)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={parsingDoc}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[34px] px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-slate-900 dark:hover:border-slate-400 disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {parsingDoc ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileUp className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {parsingDoc
                      ? 'Indexing...'
                      : documentAttachment?.fileName && documentAttachment.fileName !== 'Pasted Clauses'
                        ? 'Replace File'
                        : 'Upload File'}
                  </span>
                </button>
                {hasDocContent && (
                  <button
                    type="button"
                    onClick={() => onChangeDocument(null)}
                    aria-label="Clear attached document"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {documentAttachment?.fileName && documentAttachment.fileName !== 'Pasted Clauses' && (
              <div className="mb-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                <span className="font-mono truncate">
                  Attached: {documentAttachment.fileName}
                </span>
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 shrink-0">
                  {documentAttachment.pastedText?.trim()
                    ? `${Math.max(1, Math.round(documentAttachment.pastedText.length / 1024))} KB indexed`
                    : 'Scanned PDF ready'}
                </span>
              </div>
            )}

            <textarea
              id="tender-text-input"
              rows={3}
              value={documentAttachment?.pastedText || ''}
              onChange={(e) =>
                onChangeDocument({
                  fileName: documentAttachment?.fileName || 'Pasted Clauses',
                  mimeType: documentAttachment?.mimeType,
                  base64: documentAttachment?.base64,
                  pastedText: e.target.value,
                })
              }
              placeholder={lens.documentPlaceholder}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:border-slate-900 dark:focus:border-slate-400 resize-y"
            />

            {hasDocContent && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Turn site-specific clauses into live Decisions API yes/no audit checks
                </span>
                <button
                  type="button"
                  disabled={extracting}
                  onClick={onExtractClauses}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>{extracting ? 'Extracting Clauses...' : 'Extract Verifiable Clauses'}</span>
                </button>
              </div>
            )}

            {extractError && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">{extractError}</p>
            )}
          </div>

          {customClauses.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                Site-Specific Clauses ({customClauses.filter((c) => c.enabled).length} active for Decisions API)
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {customClauses.map((clause) => (
                  <button
                    key={clause.id}
                    type="button"
                    onClick={() => onToggleClause(clause.id)}
                    className="w-full py-2 text-left flex items-start gap-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded"
                  >
                    {clause.enabled ? (
                      <CheckSquare className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-[11px] text-slate-500 mr-1.5">
                          {clause.clauseRef}
                        </span>
                        {clause.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {clause.question}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
