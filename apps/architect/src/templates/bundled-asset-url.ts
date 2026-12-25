import { assetUrlByPath } from './template-assets';

// Previews of resources fall back to the bundled copy of an asset when the
// library has no Blob for it.
const bundledAssetUrlsBySource = new Map<string, string>();

for (const [path, url] of assetUrlByPath) {
  const source = path.slice(path.lastIndexOf('/') + 1);
  if (!bundledAssetUrlsBySource.has(source)) {
    bundledAssetUrlsBySource.set(source, url);
  }
}

export const getBundledAssetUrl = async (
  source?: string | null,
): Promise<string | null> => {
  if (!source) return null;
  const url = bundledAssetUrlsBySource.get(source);
  if (url) return url;
  // The Development protocol's assets are resolved through its own module,
  // which is only reachable in development: production replaces
  // `import.meta.env.DEV` with `false`, so this import and the module's asset
  // glob are dropped from the build.
  if (import.meta.env.DEV) {
    const { getDevelopmentAssetUrl } = await import('./development-protocol');
    return getDevelopmentAssetUrl(source);
  }
  return null;
};
