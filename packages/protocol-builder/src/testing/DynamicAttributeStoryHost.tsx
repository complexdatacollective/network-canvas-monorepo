import type { ReactNode } from 'react';

import type { Stage } from '@codaco/protocol-validation';

import { BuilderStoryHost } from './BuilderStoryHost.tsx';
import {
  dynamicAttributeCodebook,
  dynamicAttributeProtocol,
  type OwnersDefinitions,
} from './dynamicAttributeProtocol.ts';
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
  return (
    <BuilderStoryHost
      sections={() =>
        sectionsFromProtocol(
          dynamicAttributeProtocol(
            dynamicAttributeCodebook(definitions),
            stages,
          ),
        )
      }
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      {children}
    </BuilderStoryHost>
  );
}
