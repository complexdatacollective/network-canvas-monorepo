'use client';

import { useRouter } from 'next/navigation';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import { type ReactNode, useState } from 'react';

import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import UpgradeDialog from '~/app/dashboard/protocols/_components/upgrade/UpgradeDialog';
import { protocolPath } from '~/lib/protocol-editing/paths';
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
  const router = useRouter();
  const [dialog, setDialog] = useQueryState(
    'dialog',
    parseAsStringLiteral(['upgrade']),
  );
  const { lineageId, name, versions, draft } = summary;
  const older = versions.find(
    ({ versionNumber, schemaVersion }) =>
      source === `v${versionNumber}` && schemaVersion < CURRENT_SCHEMA_VERSION,
  );
  const canUpgrade = older !== undefined && draft === null;

  return (
    <>
      <ProtocolWorkspace
        summary={summary}
        source={source}
        client={client}
        onEditFromVersion={
          canUpgrade ? () => void setDialog('upgrade') : undefined
        }
      >
        {children}
      </ProtocolWorkspace>
      {/* Also when there is a draft, which an import in the dialog can make. */}
      {older && (
        <UpgradeDialog
          lineageId={lineageId}
          name={name}
          fromVersion={older}
          open={canUpgrade && dialog === 'upgrade'}
          onOpenChange={(open) => void setDialog(open ? 'upgrade' : null)}
          // The address of the dialog would lead to this draft again.
          onCreated={() =>
            router.replace(protocolPath(lineageId, 'draft', { page: 'stages' }))
          }
        />
      )}
    </>
  );
}
