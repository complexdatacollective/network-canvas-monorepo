import { collectAssetReferences } from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import {
  assembleProtocolSections,
  ProtocolAssemblyError,
} from '@codaco/studio-sync/protocol-document';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The resources a submit's `retire` deletes from a protocol that already has
 * the write applied: each retired id the asset manifest has and no part of
 * the protocol names. Every host decides it here, so a resource that another
 * node type or a stage still uses is kept by all of them alike.
 */
export function retirableAssets(
  protocol: unknown,
  retire: readonly string[],
): string[] {
  if (!isRecord(protocol) || !isRecord(protocol.assetManifest)) return [];
  const manifest = protocol.assetManifest;
  const used = new Set(
    collectAssetReferences(protocol).map(({ assetId }) => assetId),
  );
  return [...new Set(retire)].filter(
    (id) => Object.hasOwn(manifest, id) && !used.has(id),
  );
}

/**
 * `retirableAssets` for a host that keeps a protocol as sections. A draft that
 * cannot be assembled retires nothing: what it references cannot be read, and
 * keeping a resource is the change that can be undone.
 */
export function retirableAssetsInSections(
  sections: Readonly<Record<string, SectionDoc>>,
  retire: readonly string[],
): string[] {
  try {
    return retirableAssets(assembleProtocolSections(sections), retire);
  } catch (error: unknown) {
    if (error instanceof ProtocolAssemblyError) return [];
    throw error;
  }
}
