import type { Route } from 'next';
import { notFound } from 'next/navigation';

import { requirePageAuth } from '~/lib/auth/guards';
import { parseSource, protocolPath } from '~/lib/protocol-editing/paths';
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

export function requireSource(
  { draft, versions }: ProtocolSummary,
  value: string,
): SourceId {
  const source = parseSource(value);
  if (source === null) notFound();
  const exists =
    source === 'draft'
      ? draft !== null
      : versions.some(({ versionNumber }) => source === `v${versionNumber}`);
  return exists ? source : notFound();
}

/** Where a link that names only the protocol leads. */
export function homeOf({ lineageId, draft, live }: ProtocolSummary): Route {
  const source: SourceId =
    draft !== null || live === null ? 'draft' : `v${live.versionNumber}`;
  return protocolPath(lineageId, source, { page: 'stages' });
}
