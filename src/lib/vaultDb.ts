import { BUILTIN_VAULT_DOCUMENTS } from '../data/vaultSeed';
import { CustomClause, LensId, VaultDocument } from '../types/investigation';

const DB_NAME = 'toi_field_vault_db';
const DB_VERSION = 1;
const STORE_USER_DOCS = 'user_documents';
const STORE_PREFS = 'doc_preferences';

interface DocPreference {
  id: string;
  autoApply: boolean;
  assignedLenses: LensId[];
  extractedClauses?: CustomClause[];
  contentText?: string;
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_USER_DOCS)) {
        db.createObjectStore(STORE_USER_DOCS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PREFS)) {
        db.createObjectStore(STORE_PREFS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open Vault DB'));
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openVaultDb();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putIntoStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteFromStore(storeName: string, id: string): Promise<void> {
  const db = await openVaultDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Loads additional GitHub-hosted documents listed in /public/vault-docs/catalog.json
 * so users who commit new PDFs or Markdown laws straight into their GitHub repo see them automatically.
 */
async function loadExtraGitHubRepoDocs(existingIds: Set<string>): Promise<VaultDocument[]> {
  try {
    const resp = await fetch('/vault-docs/catalog.json', { cache: 'no-cache' });
    if (!resp.ok) return [];
    const catalog = await resp.json();
    if (!Array.isArray(catalog?.documents)) return [];

    const extra: VaultDocument[] = [];
    for (const entry of catalog.documents) {
      if (!entry?.id || existingIds.has(entry.id) || typeof entry.fileUrl !== 'string') continue;
      // Restrict catalog document fetches strictly to same-origin files inside /vault-docs/
      if (!entry.fileUrl.startsWith('/vault-docs/') || entry.fileUrl.includes('..') || entry.fileUrl.includes('\\')) {
        continue;
      }
      try {
        const docResp = await fetch(entry.fileUrl);
        if (!docResp.ok) continue;
        const isPdf =
          entry.fileType === 'application/pdf' ||
          String(entry.fileUrl).toLowerCase().endsWith('.pdf');
        if (isPdf) {
          const blob = await docResp.blob();
          const base64 = await blobToBase64(blob);
          extra.push({
            id: String(entry.id),
            title: String(entry.title || entry.id),
            category: entry.category || 'Govt Notification / Circular',
            authority: String(entry.authority || 'GitHub Repository Document'),
            source: 'github-repo',
            fileName: String(entry.fileUrl.split('/').pop() || `${entry.id}.pdf`),
            mimeType: 'application/pdf',
            pdfBase64: base64,
            fileSizeBytes: blob.size,
            fileUrl: entry.fileUrl,
            assignedLenses: Array.isArray(entry.assignedLenses) ? entry.assignedLenses : ['tender-audit'],
            autoApply: Boolean(entry.autoApply),
            extractedClauses: [],
            addedAt: new Date().toISOString(),
          });
        } else {
          const text = await docResp.text();
          extra.push({
            id: String(entry.id),
            title: String(entry.title || entry.id),
            category: entry.category || 'Govt Notification / Circular',
            authority: String(entry.authority || 'GitHub Repository Document'),
            source: 'github-repo',
            fileName: String(entry.fileUrl.split('/').pop() || `${entry.id}.md`),
            mimeType: entry.fileType || 'text/markdown',
            contentText: text,
            fileUrl: entry.fileUrl,
            assignedLenses: Array.isArray(entry.assignedLenses) ? entry.assignedLenses : ['tender-audit'],
            autoApply: Boolean(entry.autoApply),
            extractedClauses: [],
            addedAt: new Date().toISOString(),
          });
        }
      } catch {
        // Ignore single broken file entry so rest of Vault loads cleanly
      }
    }
    return extra;
  } catch {
    return [];
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      resolve(str.split(',')[1] || '');
    };
    reader.onerror = () => reject(new Error('Could not decode PDF blob.'));
    reader.readAsDataURL(blob);
  });
}

export async function loadAllVaultDocuments(): Promise<VaultDocument[]> {
  const [userDocs, prefs] = await Promise.all([
    getAllFromStore<VaultDocument>(STORE_USER_DOCS),
    getAllFromStore<DocPreference>(STORE_PREFS),
  ]);

  const prefMap = new Map(prefs.map((p) => [p.id, p]));
  const builtinIds = new Set(BUILTIN_VAULT_DOCUMENTS.map((d) => d.id));
  const extraGithubDocs = await loadExtraGitHubRepoDocs(builtinIds);

  const mergedBuiltins = [...BUILTIN_VAULT_DOCUMENTS, ...extraGithubDocs].map((doc) => {
    const pref = prefMap.get(doc.id);
    if (!pref) return doc;
    return {
      ...doc,
      autoApply: pref.autoApply,
      assignedLenses: pref.assignedLenses,
      contentText: pref.contentText || doc.contentText,
      pdfBase64: pref.contentText ? undefined : doc.pdfBase64,
      extractedClauses: Array.isArray(pref.extractedClauses)
        ? pref.extractedClauses
        : doc.extractedClauses,
    };
  });

  const sortedUsers = [...userDocs].sort(
    (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()
  );

  return [...sortedUsers, ...mergedBuiltins];
}

export async function saveUserVaultDocument(doc: VaultDocument): Promise<void> {
  await putIntoStore(STORE_USER_DOCS, doc);
}

export async function deleteUserVaultDocument(id: string): Promise<void> {
  await deleteFromStore(STORE_USER_DOCS, id);
}

export async function saveVaultDocumentPreference(
  doc: VaultDocument
): Promise<void> {
  if (doc.source === 'user-uploaded') {
    await putIntoStore(STORE_USER_DOCS, doc);
  } else {
    await putIntoStore<DocPreference>(STORE_PREFS, {
      id: doc.id,
      autoApply: doc.autoApply,
      assignedLenses: doc.assignedLenses,
      extractedClauses: doc.extractedClauses,
      contentText: doc.contentText,
    });
  }
}

export function buildGitHubCatalogSnippet(doc: VaultDocument): string {
  const safeFile = doc.fileName.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  return JSON.stringify(
    {
      id: doc.id,
      title: doc.title,
      category: doc.category,
      authority: doc.authority,
      fileUrl: `/vault-docs/${safeFile}`,
      fileType: doc.mimeType,
      assignedLenses: doc.assignedLenses,
      autoApply: doc.autoApply,
    },
    null,
    2
  );
}
