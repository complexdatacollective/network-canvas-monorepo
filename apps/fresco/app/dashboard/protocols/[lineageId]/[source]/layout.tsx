import { type ReactNode, Suspense } from 'react';

import { requirePageAuth } from '~/lib/auth/guards';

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
  const summary = await readProtocol(lineageId);
  const { user } = await requirePageAuth();
  const source = requireSource(summary, value);
  return (
    <WorkspaceLoader userId={user.userId} summary={summary} source={source}>
      {children}
    </WorkspaceLoader>
  );
}
