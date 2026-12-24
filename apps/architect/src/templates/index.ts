import type {
  CurrentProtocol,
  ExtractedAsset,
} from '@codaco/protocol-validation';

import { catalogue } from '../../../../packages/protocols/catalogue';
import { loadCatalogueAssets } from './template-assets';

export type ProtocolKind = 'template' | 'sample' | 'development' | 'e2e';

export type ProtocolSourceRef = {
  kind: ProtocolKind;
  id: string;
};

export type BundledTemplate = {
  id: string;
  name: string;
  description: string;
  protocol: CurrentProtocol;
  sourceRef: ProtocolSourceRef;
  // Templates that ship media (e.g. a bundled GeoJSON) expose a lazy loader
  // that fetches those assets as Blobs when the template is opened; templates
  // without assets omit it.
  loadAssets?: () => Promise<ExtractedAsset[]>;
};

const templateProtocolModules = import.meta.glob<CurrentProtocol>(
  '../../../../packages/protocols/templates/*/protocol.json',
  { import: 'default', eager: true },
);

const templateProtocolsById = new Map(
  Object.entries(templateProtocolModules).map(([path, protocol]) => {
    const match = /\/templates\/([^/]+)\/protocol\.json$/.exec(path);
    if (!match) {
      throw new Error(`Unexpected template protocol path: ${path}`);
    }
    return [match[1], protocol] as const;
  }),
);

// Research-grounded starting points shown in Architect's "Templates" tab. The
// canonical, validated source for each template lives in
// `packages/protocols/templates/<id>/protocol.json`; the Vite glob above bundles
// those files directly so there are no generated JSON copies to drift.
export const BUNDLED_TEMPLATES: BundledTemplate[] = catalogue
  .filter((entry) => entry.kind === 'template')
  .map((entry) => {
    const protocol = templateProtocolsById.get(entry.id);
    if (!protocol) {
      throw new Error(`Missing bundled template protocol: ${entry.id}`);
    }

    return {
      id: entry.id,
      name: entry.name,
      description: protocol.description?.trim() || entry.description,
      protocol,
      sourceRef: { kind: 'template', id: entry.id },
      loadAssets: entry.files.length
        ? () => loadCatalogueAssets(entry)
        : undefined,
    };
  });
