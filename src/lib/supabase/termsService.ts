import { getSupabase, isCloudConfigured } from './client';

export type LegalDocument = 'terms' | 'privacy';

/**
 * Records acceptance of a document version for the current cloud user.
 * No-op (returns true, i.e. "don't block") in local/demo mode — there's no
 * server to log against, so acceptance there is tracked purely client-side
 * in the Zustand persisted store (see store/index.ts's acceptLegalDocs()).
 */
export async function acceptTermsCloud(document: LegalDocument, version: string): Promise<boolean> {
  if (!isCloudConfigured()) return true;
  try {
    const client = getSupabase()!;
    const { error } = await client.rpc('accept_terms', { p_document: document, p_version: version });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Checks whether the current cloud user has already accepted a given
 * document version — used right after login so a returning user on a
 * fresh browser (empty local storage) isn't shown the gate again
 * unnecessarily. Returns false (i.e. "show the gate") on any error or in
 * local/demo mode, which is the safe default.
 */
export async function hasAcceptedTermsCloud(document: LegalDocument, version: string): Promise<boolean> {
  if (!isCloudConfigured()) return false;
  try {
    const client = getSupabase()!;
    const { data, error } = await client.rpc('has_accepted_terms', { p_document: document, p_version: version });
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}
