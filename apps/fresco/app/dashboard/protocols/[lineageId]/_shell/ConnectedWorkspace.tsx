'use client';

import { type ReactNode, useState } from 'react';

import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { connectProtocolClient } from './connectProtocolClient';
import ProtocolWorkspace from './ProtocolWorkspace';

type ConnectedWorkspaceProps = Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  initialCursor: string;
  children: ReactNode;
}>;

/** The workspace with one client, which lasts as long as the page. */
export default function ConnectedWorkspace({
  summary,
  source,
  initialCursor,
  children,
}: ConnectedWorkspaceProps) {
  const [client] = useState(() =>
    connectProtocolClient({
      lineageId: summary.lineageId,
      source,
      initialCursor,
    }),
  );
  return (
    <ProtocolWorkspace summary={summary} source={source} client={client}>
      {children}
    </ProtocolWorkspace>
  );
}
