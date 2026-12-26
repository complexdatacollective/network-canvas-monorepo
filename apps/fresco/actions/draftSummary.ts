'use server';

import { requireApiAuth } from '~/lib/auth/guards';
import type { DraftSummary, SourceId } from '~/lib/protocol-editing/viewModels';
import { getProtocolSummary } from '~/queries/protocolSummary';

/**
 * The stored draft as it is now, or null when `source`, which is open, has none
 * to show.
 */
export async function readDraftSummary(
  lineageId: string,
  source: SourceId,
): Promise<DraftSummary | null> {
  await requireApiAuth();
  const summary = await getProtocolSummary(lineageId, {
    withUnchangedDraft: source === 'draft',
  });
  return summary?.draft ?? null;
}
