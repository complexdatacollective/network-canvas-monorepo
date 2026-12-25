import { notFound } from 'next/navigation';

import { requirePageAuth } from '~/lib/auth/guards';
import { parseSource } from '~/lib/protocol-editing/paths';
import { findVersion } from '~/lib/protocol-editing/versionOfSource';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';
import { requireAppNotExpired } from '~/queries/appSettings';
import { getProtocolSummary } from '~/queries/protocolSummary';

/**
 * The protocol of an address. Only the draft itself, named by `source`, shows a
 * draft without changes.
 */
export async function readProtocol(
  lineageId: string,
  source?: string,
): Promise<ProtocolSummary> {
  await requireAppNotExpired();
  await requirePageAuth();
  return (
    (await getProtocolSummary(lineageId, {
      withUnchangedDraft: source === 'draft',
    })) ?? notFound()
  );
}

/**
 * The source that an address names, or null for a draft that was discarded,
 * which pages and links can still name.
 */
export function requireSource(
  summary: ProtocolSummary,
  value: string,
): SourceId | null {
  const { draft, live, versions } = summary;
  const source = parseSource(value);
  if (source === null) notFound();
  const exists =
    source === 'draft'
      ? draft !== null
      : findVersion(versions, source) !== undefined;
  if (exists) return source;
  if (source === 'draft' && live !== null) return null;
  return notFound();
}
