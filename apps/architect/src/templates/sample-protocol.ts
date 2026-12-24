import type { CurrentProtocol } from '@codaco/protocol-validation';
import sampleProtocolJson from '@codaco/protocols/sample';

import { catalogue } from '../../../../packages/protocols/catalogue';
import { loadCatalogueAssets } from './template-assets';

// The Sample Protocol, vendored in `@codaco/protocols` (migrated to the current
// schema version), so it opens from the bundled app rather than a remote URL.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- bundled JSON from @codaco/protocols: TypeScript widens its literals (schemaVersion to number, type names to string), so it cannot be checked against CurrentProtocol statically; bundled-validation.test.ts validates it against the schema
export const sampleProtocol = sampleProtocolJson as unknown as CurrentProtocol;

const sampleEntry = catalogue.find(({ kind }) => kind === 'sample');
if (!sampleEntry) throw new Error('Missing Sample protocol in the catalogue');

export const loadSampleAssets = () => loadCatalogueAssets(sampleEntry);
