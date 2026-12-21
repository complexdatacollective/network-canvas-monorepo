import { createContext } from 'react';

import type { CurrentProtocol } from '@codaco/protocol-validation';

export type IndexEntry = {
  id: string;
  name: string;
  type: string;
  component?: string;
  stages: string[];
  /** Where the protocol refers to the variable, as the collector's paths. */
  hits: readonly Readonly<{ path: readonly (string | number)[] }>[];
  [key: string]: unknown;
};

type SummaryContextType = {
  protocol: CurrentProtocol;
  protocolName: string;
  index: IndexEntry[];
};

const SummaryContext = createContext<SummaryContextType>({
  protocol: {
    name: 'Untitled Protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    assetManifest: {},
    codebook: {},
    stages: [],
  },
  protocolName: 'Untitled Protocol',
  index: [],
});

export default SummaryContext;
