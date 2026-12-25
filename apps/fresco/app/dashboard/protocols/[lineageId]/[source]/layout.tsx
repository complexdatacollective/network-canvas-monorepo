import { type ReactNode, Suspense } from 'react';

import { requirePageAuth } from '~/lib/auth/guards';
import { homeOf } from '~/lib/protocol-editing/paths';

import DraftGone from '../_shell/DraftGone';
import { readProtocol, requireSource } from '../_shell/openProtocol';
import ProtocolLoading from '../_shell/ProtocolLoading';
import WorkspaceLoader from '../_shell/WorkspaceLoader';

type Props = Readonly<{
  params: Promise<{ lineageId: string; source: string }>;
  children: ReactNode;
}>;

export default function SourceLayout(props: Props) {
  return (
    <Suspense fallback={<ProtocolLoading />}>
      <Source {...props} />
    </Suspense>
  );
}

async function Source({ params, children }: Props) {
  const { lineageId, source: value } = await params;
  const summary = await readProtocol(lineageId, value);
  const { user } = await requirePageAuth();
  const source = requireSource(summary, value);
  if (source === null) return <DraftGone home={homeOf(summary)} />;
  return (
    <WorkspaceLoader userId={user.userId} summary={summary} source={source}>
      {children}
    </WorkspaceLoader>
  );
}
