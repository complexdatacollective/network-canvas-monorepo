import { Predicate } from 'effect';
import { isEqual } from 'es-toolkit';

import type { VersionedProtocol } from '@codaco/protocol-validation';
import { type Asset } from '~/lib/db/generated/client';

export type ProtocolWithAssets = {
  document: VersionedProtocol;
  /** Hashed first with `ensureAssetHashes`. */
  assets: Pick<Asset, 'assetId' | 'key' | 'sha256' | 'value'>[];
};

// The address of a resource inside a text, `asset:<encoded id>`.
const ASSET_ADDRESS = /\basset:([\w.~%-]+)/gi;

const decodeId = (encoded: string) => {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
};

/**
 * The document with each resource id replaced by what identifies the contents
 * of the resource, so that one file imported twice, under two ids, is equal.
 */
function comparable({ document, assets }: ProtocolWithAssets) {
  const {
    assetManifest,
    lastModified: _,
    ...rest
  }: Record<string, unknown> = document;
  const stored = new Map(assets.map((asset) => [asset.assetId, asset]));

  const resources = new Map(
    Object.entries(Predicate.isObject(assetManifest) ? assetManifest : {}).map(
      ([assetId, entry]) => {
        const { type, name } = Predicate.isObject(entry) ? entry : {};
        const asset = stored.get(assetId);
        const contents = asset?.value ?? asset?.sha256 ?? asset?.key ?? assetId;
        return [assetId, JSON.stringify([type, name, contents])];
      },
    ),
  );

  // Every string is examined, because the schemas before 9 do not mark which of
  // their fields name a resource.
  const replaceIds = (value: unknown): unknown => {
    if (typeof value === 'string') {
      return (
        resources.get(value) ??
        value.replace(ASSET_ADDRESS, (address, encoded: string) => {
          const resource = resources.get(decodeId(encoded));
          return resource === undefined ? address : `asset:${resource}`;
        })
      );
    }
    if (Array.isArray(value)) return value.map(replaceIds);
    if (Predicate.isObject(value)) {
      return Object.fromEntries(
        Object.entries(value)
          .filter(([, child]) => child !== undefined)
          .map(([key, child]) => [key, replaceIds(child)]),
      );
    }
    return value;
  };

  const { localization, ...design } = rest;
  return {
    design: replaceIds(design),
    // The languages have no order, as in the content hash.
    localization:
      Predicate.isObject(localization) && Array.isArray(localization.locales)
        ? { ...localization, locales: new Set(localization.locales) }
        : localization,
    resources: [...resources.values()].toSorted(),
  };
}

/**
 * Whether two protocols are the same in everything that a researcher can
 * change. The content hash cannot answer this, because it leaves out the name,
 * the description, the resources and the experiments.
 */
export const sameProtocol = (a: ProtocolWithAssets, b: ProtocolWithAssets) =>
  isEqual(comparable(a), comparable(b));
