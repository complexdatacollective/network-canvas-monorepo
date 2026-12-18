import type { ReactNode } from 'react';

import { NativeLink } from '@codaco/fresco-ui/NativeLink';

import { protocolAuthoringLinks } from '../interfaces/documentation.ts';

/** The `link` tag of a message that points to the custom shapes tutorial. */
export const renderCustomShapesDocsLink = (chunks: ReactNode) => (
  <NativeLink
    key="customNodeShapes"
    href={protocolAuthoringLinks.customNodeShapes}
    target="_blank"
    rel="noopener noreferrer"
  >
    {chunks}
  </NativeLink>
);
