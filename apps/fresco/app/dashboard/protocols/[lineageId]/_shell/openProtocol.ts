import type { Route } from 'next';
import { notFound, redirect } from 'next/navigation';

import { requirePageAuth } from '~/lib/auth/guards';
import { parseSource, protocolPath } from '~/lib/protocol-editing/paths';
import { findVersion } from '~/lib/protocol-editing/versionOfSource';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';
import { requireAppNotExpired } from '~/queries/appSettings';
import { getProtocolSummary } from '~/queries/protocolSummary';

export async function readProtocol(
  lineageId: string,
): Promise<ProtocolSummary> {
  await requireAppNotExpired();
  await requirePageAuth();
  return (await getProtocolSummary(lineageId)) ?? notFound();
}

/**
 * The source that an address names. A draft that was discarded leads to the
 * live version, because pages and links can still name it. That version has an
 * older schema, or there would be a draft, so its stages cannot be shown.
 */
export function requireSource(
  summary: ProtocolSummary,
  value: string,
): SourceId {
  const { lineageId, draft, live, versions } = summary;
  const source = parseSource(value);
  if (source === null) notFound();
  const exists =
    source === 'draft'
      ? draft !== null
      : findVersion(versions, source) !== undefined;
  if (exists) return source;
  if (source === 'draft' && live !== null) {
    redirect(
      protocolPath(lineageId, `v${live.versionNumber}`, { page: 'overview' }),
    );
  }
  return notFound();
}

/** Where a link that names only the protocol leads. */
export function homeOf({ lineageId, draft, live }: ProtocolSummary): Route {
  const source: SourceId =
    draft !== null || live === null ? 'draft' : `v${live.versionNumber}`;
  return protocolPath(lineageId, source, { page: 'stages' });
}
