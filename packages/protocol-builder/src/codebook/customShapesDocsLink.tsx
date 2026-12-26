import type { ReactNode } from 'react';

import ExternalLink from '../display/ExternalLink.tsx';
import { protocolAuthoringLinks } from '../interfaces/documentation.ts';

/** The `link` tag of a message that points to the custom shapes tutorial. */
export const renderCustomShapesDocsLink = (chunks: ReactNode) => (
  <ExternalLink href={protocolAuthoringLinks.customNodeShapes}>
    {chunks}
  </ExternalLink>
);
