import { type ReactNode, useState } from 'react';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { Stage } from '@codaco/protocol-validation';

import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import {
  dynamicAttributeCodebook,
  dynamicAttributeProtocol,
  type OwnersDefinitions,
} from './dynamicAttributeProtocol.ts';
import { createInMemoryHost } from './host/createInMemoryHost.ts';
import { sectionsFromProtocol } from './host/sectionsFromProtocol.ts';

/**
 * The builder over `dynamicAttributeProtocol`, with `definitions` added to its
 * owners, in a host that keeps nothing.
 */
export function DynamicAttributeStoryHost({
  definitions,
  stages,
  children,
}: Readonly<{
  definitions?: OwnersDefinitions | undefined;
  stages?: readonly Stage[] | undefined;
  children: ReactNode;
}>) {
  const [host] = useState(() =>
    createInMemoryHost({
      sections: sectionsFromProtocol(
        dynamicAttributeProtocol(dynamicAttributeCodebook(definitions), stages),
      ),
    }),
  );
  return (
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <ProtocolLocalizationProvider
          localization={{ defaultLocale: 'en', locales: ['en'] }}
        >
          {children}
        </ProtocolLocalizationProvider>
      </ProtocolBuilder>
    </DialogProvider>
  );
}
