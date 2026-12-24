/**
 * Names the Resource Library shows for resources whose stored names collide.
 *
 * Two files with the same filename are legitimately different data, so an
 * import stores whatever the researcher called their file and nothing is ever
 * renamed on disk. That leaves a library holding two cards nobody can tell
 * apart — same heading, same badges, same action labels, same typeahead key.
 * This derives a name that is unique within the protocol, for DISPLAY only, by
 * inserting a counter before the extension (`people.csv` → `people (2).csv`).
 *
 * DISPLAY ONLY, deliberately:
 * - the manifest keeps the researcher's own `name` and `source`, so a protocol
 *   that is saved, exported, or read by Interviewer/Fresco carries the names
 *   they chose, and nothing an author never typed reaches their file;
 * - a manifest that ALREADY holds duplicates — authored before this change, or
 *   imported from a colleague — is disambiguated on screen without its file
 *   being rewritten when it is merely opened.
 *
 * ORDER. Names are assigned in manifest key order. That is insertion order for
 * every manifest this app builds, the document order `JSON.parse` preserves for
 * one read from a protocol file, and the very order a resource library lays the cards
 * out in — so the numbering always matches the library's reading order, and
 * importing another file only ever appends, which is what makes it impossible
 * for a new import to renumber a card already on screen. Both properties are
 * pinned by tests in `__tests__/assets.test.ts`.
 */

import type { Asset } from '@codaco/protocol-validation';
import { toCanonicalText } from '@codaco/shared-consts';

import { memoizeByProtocol } from './memoizeByProtocol.ts';

/**
 * Splits a filename into the part a counter is inserted after, and its
 * extension. A leading dot is part of the name (`.gitignore`), not an
 * extension, and a name with no dot has no extension.
 */
const splitExtension = (name: string): [stem: string, extension: string] => {
  const index = name.lastIndexOf('.');
  if (index <= 0) return [name, ''];
  return [name.slice(0, index), name.slice(index)];
};

/**
 * The key two stored names are "the same name" under, for collision purposes.
 *
 * Canonical form ONLY — `toCanonicalText` is NFC, never `normalizeForComparison`.
 * The defect this closes is canonical equivalence: `Café.csv` with a precomposed
 * U+00E9 and `Café.csv` written `e` + U+0301 are byte-different, render
 * identically in every font, and are produced interchangeably by different
 * sources (macOS filesystems hand back decomposed names where most other
 * sources produce precomposed). Keyed raw, each counts as unique, both keep
 * their stored name, and the library shows two cards nothing distinguishes —
 * exactly what this module exists to prevent.
 *
 * DELIBERATELY NOT CASE-FOLDED. `normalizeForComparison` — the sibling helper
 * used for uniqueness checks on researcher-authored names — also lowercases.
 * That is wrong here: `People.csv` and `people.csv` are two names a researcher
 * CAN tell apart on the card, so folding them would renumber one for no reason
 * the researcher can see. Do not "upgrade" this to `normalizeForComparison`;
 * `__tests__/assets.test.ts` pins the case-sensitivity on purpose.
 */
const collisionKey = (name: string): string => toCanonicalText(name);

/** `people.csv` + 2 → `people (2).csv`. */
export const suffixAssetName = (name: string, counter: number): string => {
  const [stem, extension] = splitExtension(name);
  return `${stem} (${counter})${extension}`;
};

/**
 * Maps each asset id to the name the researcher should see for it.
 *
 * A resource whose stored name is already unique in the protocol ALWAYS keeps
 * it — that is the first pass, and it is what stops a derived name from
 * evicting a real filename. Only the members of a colliding group are
 * numbered, in manifest key order: the first keeps the shared name, and each
 * later one counts up until it reaches something nothing else holds. So a
 * manifest of `people.csv`, `people.csv`, `people (2).csv` displays as
 * `people.csv`, `people (3).csv`, `people (2).csv` — the researcher's own
 * `people (2).csv` is still called what they called it, and no two cards share
 * a name.
 *
 * KEYED THROUGH A MAP, not an object accumulator. An asset id is an arbitrary
 * manifest key — the schema is `z.record(z.string(), …)` — and `JSON.parse`
 * gives a `.netcanvas` an own `__proto__` key if its author wrote one. Writing
 * `displayNames.__proto__ = name` on an ordinary object hits `Object.prototype`
 *'s setter instead: the string is silently dropped, `id in displayNames` is
 * already true so pass 2 skips the id as well, and the selector reads
 * `Object.prototype` back as that resource's name and hands React an object to
 * render. `Object.fromEntries` defines own properties, so the returned map is
 * still an ordinary object every caller can index.
 */
export const deriveAssetDisplayNames = (
  assetManifest: Record<string, { name: string }>,
): Record<string, string> => {
  const entries = Object.entries(assetManifest);

  const occurrences = new Map<string, number>();
  for (const [, asset] of entries) {
    const key = collisionKey(asset.name);
    occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
  }

  const displayNames = new Map<string, string>();
  const taken = new Set<string>();

  // Pass 1: every stored name that nothing else shares is reserved as-is.
  // Reserved under its collision key, but DISPLAYED as the researcher wrote it.
  for (const [id, asset] of entries) {
    if (occurrences.get(collisionKey(asset.name)) !== 1) continue;
    displayNames.set(id, asset.name);
    taken.add(collisionKey(asset.name));
  }

  // Pass 2: the colliding groups, in the order their cards render.
  for (const [id, asset] of entries) {
    if (displayNames.has(id)) continue;

    let candidate = asset.name;
    let counter = 1;
    // Generated candidates are checked in the same canonical space as the
    // stored names they compete with: `people (2).csv` must collide with a
    // decomposed `people (2).csv` a researcher already has, or the loop hands
    // out a name that is indistinguishable from one already on screen.
    while (taken.has(collisionKey(candidate))) {
      counter += 1;
      candidate = suffixAssetName(asset.name, counter);
    }

    taken.add(collisionKey(candidate));
    displayNames.set(id, candidate);
  }

  return Object.fromEntries(displayNames);
};

/**
 * The asset manifest with every `name` replaced by one that is unique within
 * the protocol (see `deriveAssetDisplayNames`).
 *
 * NEVER PERSIST THIS. It is manifest-shaped so a display surface can swap it in
 * for the stored manifest without restructuring, but its names are derived for
 * reading, not for saving: writing them back would put a name the researcher
 * never chose into their protocol file.
 *
 * Entries whose stored name is already unique pass through by reference, so a
 * manifest with no collisions — every protocol we ship — is untouched and every
 * consumer keeps the memoisation it had.
 */
export const withDisplayNames = (
  assetManifest: Readonly<Record<string, Asset>>,
): Record<string, Asset> => {
  const displayNames = deriveAssetDisplayNames(assetManifest);
  return Object.fromEntries(
    Object.entries(assetManifest).map(([id, asset]) => [
      id,
      displayNames[id] === asset.name
        ? asset
        : { ...asset, name: displayNames[id] ?? asset.name },
    ]),
  );
};

/** The protocol's asset manifest `withDisplayNames`, for display only. */
export const displayAssetManifestOf = memoizeByProtocol(
  ({ assetManifest = {} }) => withDisplayNames(assetManifest),
);

/** Where a protocol file contains the file of a resource, if it has one. */
export const getAssetPath = (
  assetManifest: Readonly<Record<string, Asset>>,
  assetId: string,
): string | null => {
  const asset = Object.hasOwn(assetManifest, assetId)
    ? assetManifest[assetId]
    : undefined;
  return asset !== undefined && 'source' in asset
    ? `assets/${asset.source}`
    : null;
};
