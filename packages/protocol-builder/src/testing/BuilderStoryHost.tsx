import { type ReactNode, useState } from 'react';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';

import type { ProtocolLocalization } from '../localization/localizedText.ts';
import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import { createInMemoryHost } from './host/createInMemoryHost.ts';

/**
 * The builder outside a stage editor, over a protocol with the sections that
 * `sections` gives when it is first drawn, in a host that keeps nothing. For a
 * test or story that does not need the host itself.
 */
export function BuilderStoryHost({
  sections,
  localization,
  children,
}: Readonly<{
  sections: () => Readonly<Record<string, SectionDoc>>;
  localization: ProtocolLocalization;
  children: ReactNode;
}>) {
  const [host] = useState(() => createInMemoryHost({ sections: sections() }));
  return (
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ProtocolLocalizationProvider localization={localization}>
          {children}
        </ProtocolLocalizationProvider>
      </ProtocolBuilder>
    </DialogProvider>
  );
}
