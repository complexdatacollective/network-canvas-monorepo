import { QueryClientProvider } from '@tanstack/react-query';
import { useMemo, type ReactNode } from 'react';

import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { CodebookDefinitionEditors } from './codebook/CodebookDefinitionEditors.tsx';
import {
  DialogDraftRegistrarContext,
  type DialogDraftRegistrar,
} from './form/dialogDraftRegistrar.ts';
import { protocolLocalizationOf } from './localization/localizedText.ts';
import { ProtocolLocalizationProvider } from './localization/ProtocolLocalization.tsx';
import { useProtocolChannel } from './state/channel.ts';
import {
  ProtocolBuilderProvider,
  type ProtocolBuilderAdapter,
} from './state/context.ts';
import { useSection } from './state/hooks.ts';
import { createProtocolQueryClient } from './state/queryClient.ts';

const SETTINGS = sectionId({ kind: 'settings' });

export type ProtocolBuilderProps = Readonly<{
  adapter: ProtocolBuilderAdapter;
  protocolId: string;
  /**
   * Set while the host does not let this person change the protocol. A stage
   * that is already open can then only be read, and keeps its unsaved changes.
   */
  readOnlyReason?: ReadOnlyReason;
  /**
   * Told about each of this package's dialogs while it holds unsaved work, so
   * the host's own ways out can ask before throwing it away (see
   * `DialogDraftRegistrar`). Without it, a dialog guards only its own
   * dismissal.
   */
  dialogDraftRegistrar?: DialogDraftRegistrar;
  children?: ReactNode;
}>;

/**
 * Everything the package needs around a protocol's editors: the cache, one
 * channel feeding it, and the adapter every hook calls. A host supplies its
 * adapter and sees nothing of the cache behind this.
 */
export function ProtocolBuilder({
  adapter,
  protocolId,
  readOnlyReason,
  dialogDraftRegistrar,
  children,
}: ProtocolBuilderProps) {
  const queryClient = useMemo(() => createProtocolQueryClient(), []);
  const value = useMemo(
    () => ({ adapter, protocolId, readOnlyReason }),
    [adapter, protocolId, readOnlyReason],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ProtocolBuilderProvider value={value}>
        <ProtocolChannel protocolId={protocolId} />
        <DialogDraftRegistrarContext value={dialogDraftRegistrar}>
          <ProtocolLanguages>
            <CodebookDefinitionEditors>{children}</CodebookDefinitionEditors>
          </ProtocolLanguages>
        </DialogDraftRegistrarContext>
      </ProtocolBuilderProvider>
    </QueryClientProvider>
  );
}

function ProtocolChannel({ protocolId }: Readonly<{ protocolId: string }>) {
  useProtocolChannel(protocolId);
  return null;
}

/**
 * The protocol's languages, for every localized field and preview beneath.
 * Read from the settings section alone, so an edit anywhere else in the
 * protocol does not re-render every field that shows protocol copy.
 */
function ProtocolLanguages({ children }: Readonly<{ children?: ReactNode }>) {
  const localization = useSection(SETTINGS, (section) =>
    protocolLocalizationOf(section.document),
  );
  return (
    <ProtocolLocalizationProvider localization={localization}>
      {children}
    </ProtocolLocalizationProvider>
  );
}
