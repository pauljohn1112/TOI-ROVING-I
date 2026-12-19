import { VaultDocument } from '../types/investigation';

/**
 * Starts empty so only verified official Acts, Gazette notifications, circulars,
 * and municipal tenders uploaded by the journalist (or committed to public/vault-docs/)
 * are stored and cited in the Vault.
 */
export const BUILTIN_VAULT_DOCUMENTS: VaultDocument[] = [];
