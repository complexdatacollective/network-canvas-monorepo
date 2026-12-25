'use server';

import { requireApiAuth } from '~/lib/auth/guards';
import type { DraftSummary } from '~/lib/protocol-editing/viewModels';
import { getDraftSummary } from '~/queries/protocolSummary';

/** The stored draft as it is now, or null when the protocol has none. */
export async function readDraftSummary(
  lineageId: string,
): Promise<DraftSummary | null> {
  await requireApiAuth();
  return getDraftSummary(lineageId);
}
