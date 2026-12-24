import type { ExtractedAsset } from '@codaco/protocol-validation';

import type { CatalogueEntry } from '../../../../packages/protocols/catalogue';

export const createAssetUrlMap = (
  assetModules: Record<string, string>,
): Map<string, string> =>
  new Map(
    Object.entries(assetModules).map(([path, url]) => [
      path.replace('../../../../packages/protocols/', ''),
      url,
    ]),
  );

const assetUrlByPath = createAssetUrlMap(
  import.meta.glob<string>(
    [
      '../../../../packages/protocols/sample/assets/*',
      '../../../../packages/protocols/templates/*/assets/*',
      '!../../../../packages/protocols/templates/*/assets/.gitkeep',
    ],
    {
      query: '?url',
      import: 'default',
      eager: true,
    },
  ),
);

// URLs of every file that the Sample protocol and the templates use, for
// warming the offline cache so that they can be installed into the library
// with no network. The Development protocol is intentionally excluded: only
// development builds offer it, and it ships a large video.
export const bundledTemplateAssetUrls: string[] = [...assetUrlByPath.values()];

// Fetches the bundled files of a catalogue entry into Blobs keyed by their
// `assetManifest` id, so that the protocol is created in the library with its
// media intact. Called lazily, only when the protocol is opened.
export const loadCatalogueAssets = ({
  files,
}: CatalogueEntry): Promise<ExtractedAsset[]> =>
  Promise.all(
    files.map(async ({ assetId, name, path }) => {
      const url = assetUrlByPath.get(path);
      if (!url) throw new Error(`Missing bundled asset: ${path}`);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(
          `Failed to fetch bundled asset ${path}: ${response.status}`,
        );
      }
      return { id: assetId, name, data: await response.blob() };
    }),
  );
