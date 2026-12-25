import JSZip from 'jszip';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import { isBuiltInWordingSummary } from './defaultLanguageText.ts';
import {
  type DownloadRefusal,
  findDownloadRefusal,
  isFallbackLanguageMissing,
  isLabelCollisionsSummary,
} from './downloadRefusal.ts';

/**
 * Files that the protocol declares but whose bytes the app could not read.
 *
 * The download fails, unless the caller asks for a file without them. Leaving a
 * file out would leave the stages that use it referring to nothing, and the
 * schema rejects such a reference, so the researcher would receive a file that
 * does not open anywhere.
 */
export class UnresolvedAssetsError extends Error {
  readonly assetNames: string[];

  constructor(assetNames: string[]) {
    super(
      `Protocol assets could not be read for export: ${assetNames.join(', ')}`,
    );
    this.name = 'UnresolvedAssetsError';
    this.assetNames = assetNames;
  }
}

/**
 * The protocol holds what every host refuses to import (`findDownloadRefusal`):
 * text a participant must read with none in the protocol's default language
 * (the stage that ends the interview has no heading or text, or Network
 * Canvas's built-in wording has none, as it is written only in a language
 * Network Canvas has it in exactly), no fallback language where its default
 * language needs one, or two labels a participant chooses between that read
 * the same. A protocol can be written and saved like this (a new protocol in
 * Mexican Spanish or Japanese starts so, and a change of its languages can
 * leave two labels reading the same) but not handed out: a participant would
 * meet empty screens and buttons, or two answers nothing tells apart.
 *
 * Checked here, where every download and export is produced, so no path can
 * hand one out.
 */
export class DownloadRefusedError extends Error {
  readonly problem: DownloadRefusal;

  constructor(problem: DownloadRefusal) {
    super(
      isLabelCollisionsSummary(problem)
        ? 'Labels participants choose between read the same'
        : isFallbackLanguageMissing(problem)
          ? `The protocol names no fallback language, which its default language (${problem.locale}) needs`
          : isBuiltInWordingSummary(problem)
            ? `${problem.count} built-in texts have no wording in ${problem.locale}`
            : `The finish stage has no ${problem.missing.join(' or ')} in ${problem.locale}`,
    );
    this.name = 'DownloadRefusedError';
    this.problem = problem;
  }
}

type ResolvedAsset = {
  id: string;
  // Collision-free entry name derived from the asset id (see `entryNameFor`).
  entryName: string;
  data: Blob | null;
};

// Two uploads can share a filename (`source` is set to `file.name`), so keying
// the zip entry on `source` lets one asset's bytes overwrite another's. Derive a
// unique entry name from the asset id, preserving any extension for downstream
// type sniffing.
//
// Sanitising is many-to-one (`photo 1` and `photo/1` both reduce to `photo_1`),
// so two distinct ids can still produce the same entry name. `usedEntryNames`
// tracks already-assigned names so a collision is disambiguated with a numeric
// suffix (`photo_1.jpg`, `photo_1-1.jpg`) rather than silently overwriting.
const entryNameFor = (
  assetId: string,
  source: string,
  usedEntryNames: Set<string>,
): string => {
  // Only a plain extension is kept: an unvalidated schema 8 source such as
  // `photo.jpg/../evil` must not carry separators into the entry name.
  const extensionMatch = /\.[A-Za-z0-9]+$/.exec(source);
  const extension =
    extensionMatch && extensionMatch.index > 0 ? extensionMatch[0] : '';
  // `assetId` is a manifest record key, which the schema doesn't constrain to a
  // safe basename, so a crafted id (`../evil`, `a/b`) must not become a
  // path-traversal zip entry. Reduce it to safe characters and collapse `..`.
  const safeStem = assetId
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '_');

  let entryName = `${safeStem}${extension}`;
  let suffix = 0;
  while (usedEntryNames.has(entryName)) {
    suffix += 1;
    entryName = `${safeStem}-${suffix}${extension}`;
  }
  usedEntryNames.add(entryName);
  return entryName;
};

// The fields of a manifest entry that bundling reads. Every schema's entries
// have them; `apikey` entries carry their value inline and have no `source`.
export type BundledManifestEntry = {
  type: string;
  name: string;
  source?: string;
};

/** Reads the bytes of one file. Resolves `null` when there are none. */
type AssetLookup = (assetId: string) => Promise<Blob | null>;

type ZipOptions = {
  /** Leaves out missing files, whose manifest entries stay, and still zips. */
  skipMissing?: boolean;
};

const resolveManifestAssets = async (
  manifest: Record<string, BundledManifestEntry>,
  lookup: AssetLookup,
  skipMissing: boolean,
): Promise<ResolvedAsset[]> => {
  const resolved: ResolvedAsset[] = [];
  const unresolved: string[] = [];
  // Guards against two distinct ids sanitising to the same zip entry name.
  const usedEntryNames = new Set<string>();

  for (const [assetId, assetDefinition] of Object.entries(manifest)) {
    // apikey assets have no file data to bundle (and no `source`).
    if (assetDefinition.type === 'apikey') {
      continue;
    }

    const data = await lookup(assetId);

    if (!data && !skipMissing) {
      unresolved.push(assetDefinition.name);
      continue;
    }

    resolved.push({
      id: assetId,
      entryName: entryNameFor(
        assetId,
        assetDefinition.source ?? '',
        usedEntryNames,
      ),
      data,
    });
  }

  // Collected rather than thrown on the first one, so the researcher is told
  // about every resource they need to restore instead of one per attempt.
  if (unresolved.length > 0) {
    throw new UnresolvedAssetsError(unresolved);
  }

  return resolved;
};

// Produce the manifest to write into the exported protocol.json: point each
// resolved asset's `source` at its collision-free zip entry name.
//
// Every file entry is present in `resolved`, also one whose file is left out:
// its original `source` could be the entry name of another asset.
const rewriteManifest = <Entry extends BundledManifestEntry>(
  manifest: Record<string, Entry>,
  resolved: ResolvedAsset[],
): Record<string, Entry> => {
  const entryNamesById = new Map(resolved.map((r) => [r.id, r.entryName]));

  // Built with fromEntries so that an ID such as `__proto__` stays an entry
  // of its own rather than reaching the prototype setter.
  return Object.fromEntries(
    Object.entries(manifest).map(([assetId, asset]): [string, Entry] => [
      assetId,
      asset.type === 'apikey'
        ? asset
        : { ...asset, source: entryNamesById.get(assetId) ?? asset.source },
    ]),
  );
};

/** Zips a protocol document and the bytes of every file its manifest lists. */
export const zipProtocol = async <Entry extends BundledManifestEntry>(
  document: object,
  manifest: Record<string, Entry> | undefined,
  lookup: AssetLookup,
  { skipMissing = false }: ZipOptions = {},
): Promise<Blob> => {
  const zip = new JSZip();

  const resolved = manifest
    ? await resolveManifestAssets(manifest, lookup, skipMissing)
    : [];

  // The exported protocol.json must stay self-consistent with the zip: rewrite
  // each resolved asset's `source` to its collision-free entry name.
  const exportedProtocol = manifest
    ? { ...document, assetManifest: rewriteManifest(manifest, resolved) }
    : document;

  zip.file('protocol.json', JSON.stringify(exportedProtocol, null, 2));

  if (resolved.length > 0) {
    const assetsFolder = zip.folder('assets');
    if (assetsFolder) {
      for (const asset of resolved) {
        if (asset.data) assetsFolder.file(asset.entryName, asset.data);
      }
    }
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
  });
};

/** Writes the `.netcanvas` file of a protocol, or refuses with a typed error. */
export const bundleProtocol = async (
  protocol: CurrentProtocol,
  lookup: AssetLookup,
): Promise<Blob> => {
  const problem = findDownloadRefusal(protocol);
  if (problem !== null) {
    throw new DownloadRefusedError(problem);
  }

  return zipProtocol(protocol, protocol.assetManifest, lookup);
};
