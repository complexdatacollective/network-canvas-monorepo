import { withInterfaceText } from '@codaco/interview/supplied-wording';

import type { SectionDoc } from './apply.ts';
import { parseSectionId } from './taxonomy.ts';

export class ProtocolAssemblyError extends Error {}

function stageOrderOf(doc: SectionDoc): string[] {
  const order = doc.stages;
  if (!isStringArray(order)) {
    throw new ProtocolAssemblyError(
      'stageOrder section is not a list of stage ids',
    );
  }
  return order;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((entry) => typeof entry === 'string')
  );
}

/** How `assembleProtocolSections` treats a stage order that does not match the stages. */
export type AssemblyOptions = Readonly<{
  /**
   * Leave out a stage the order names but the sections do not hold, and a
   * stage the order does not name, rather than refusing the protocol. For a
   * reader that has to judge a protocol whatever state it is in (the stage
   * editor's check), where a broken order is a problem of the protocol and
   * not a reason to judge nothing.
   */
  tolerateStageOrder?: boolean;
}>;

/**
 * Whether the interview's section has nothing in it. A protocol contains
 * `codebook.interview` only while the interview has definitions, so a write
 * that leaves its section empty removes it. A value that is `undefined` is one
 * that the section does not have.
 */
export const isEmptyInterviewSection = (doc: SectionDoc): boolean =>
  Object.values(doc).every(
    (definitions) =>
      definitions === undefined ||
      (typeof definitions === 'object' &&
        definitions !== null &&
        Object.keys(definitions).length === 0),
  );

/**
 * Assemble the client-safe section model into a protocol-shaped document.
 * Callers must run the canonical protocol schema before treating it as valid.
 */
export function assembleProtocolSections(
  sections: Readonly<Record<string, SectionDoc>>,
  { tolerateStageOrder = false }: AssemblyOptions = {},
): Record<string, unknown> {
  let settings: SectionDoc | undefined;
  let stageOrder: string[] | undefined;
  let ego: SectionDoc | undefined;
  let interview: SectionDoc | undefined;
  let assets: SectionDoc | undefined;
  const stageDocs = new Map<string, SectionDoc>();
  // Null prototypes preserve schema-valid `__proto__` entity ids.
  const node: Record<string, SectionDoc> = Object.create(null);
  const edge: Record<string, SectionDoc> = Object.create(null);
  const layouts: Record<string, SectionDoc> = Object.create(null);

  for (const [id, doc] of Object.entries(sections)) {
    const ref = parseSectionId(id);
    switch (ref.kind) {
      case 'settings':
        settings = doc;
        break;
      case 'stageOrder':
        stageOrder = stageOrderOf(doc);
        break;
      case 'stage':
        stageDocs.set(ref.stageId, doc);
        break;
      case 'codebookNode':
        node[ref.typeId] = doc;
        break;
      case 'codebookEdge':
        edge[ref.typeId] = doc;
        break;
      case 'codebookEgo':
        ego = doc;
        break;
      case 'codebookInterview':
        interview = doc;
        break;
      case 'codebookLayout':
        layouts[ref.layoutId] = doc;
        break;
      case 'assets':
        assets = doc;
        break;
    }
  }

  if (settings === undefined) {
    throw new ProtocolAssemblyError('missing settings section');
  }
  if (stageOrder === undefined) {
    throw new ProtocolAssemblyError('missing stageOrder section');
  }

  const stages = stageOrder.flatMap((stageId) => {
    const doc = stageDocs.get(stageId);
    if (doc === undefined) {
      if (tolerateStageOrder) return [];
      throw new ProtocolAssemblyError(
        `stageOrder names missing stage ${stageId}`,
      );
    }
    stageDocs.delete(stageId);
    return [doc];
  });
  if (stageDocs.size > 0 && !tolerateStageOrder) {
    throw new ProtocolAssemblyError(
      `stages missing from stageOrder: ${[...stageDocs.keys()].join(', ')}`,
    );
  }

  const codebook: Record<string, unknown> = {};
  if (Object.keys(node).length > 0) codebook.node = node;
  if (Object.keys(edge).length > 0) codebook.edge = edge;
  if (ego !== undefined) codebook.ego = ego;
  if (interview !== undefined && !isEmptyInterviewSection(interview)) {
    codebook.interview = interview;
  }
  if (Object.keys(layouts).length > 0) codebook.layouts = layouts;

  const protocol: Record<string, unknown> = { ...settings, codebook, stages };
  if (assets !== undefined && Object.keys(assets).length > 0) {
    protocol.assetManifest = assets;
  }
  // The interface text a protocol holds follows what its stages and codebook
  // show, but they are committed without the settings that hold it. So the
  // assembled protocol holds the researcher's wording only for what it shows
  // now: an entry the interview no longer shows is dropped, and nothing is
  // written for one it has come to show, which reads as Network Canvas words
  // it until the researcher changes it. A document without a language
  // declaration is left for the schema to refuse.
  const { localization } = settings;
  return isLocalizationDeclaration(localization)
    ? withInterfaceText({ ...protocol, localization })
    : protocol;
}

function isLocalizationDeclaration(
  value: unknown,
): value is { defaultLocale: string; locales: string[] } {
  if (typeof value !== 'object' || value === null) return false;
  if (!('defaultLocale' in value) || !('locales' in value)) return false;
  return (
    typeof value.defaultLocale === 'string' && isStringArray(value.locales)
  );
}

/**
 * What a document carries in place of an `apikey` asset's value while it is
 * validated.
 *
 * A host that keeps key values out of its section documents (Studio seals
 * them apart) serves an `apikey` entry with no `value`, and the schema
 * requires a non-empty one. What validation checks is the protocol's shape,
 * not the key's content, so it runs against a copy carrying this instead.
 */
export const ASSET_KEY_PLACEHOLDER = 'studio-asset-key';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * A bare `assets` section document with every withheld API key's value filled
 * in with the placeholder, for validation. Shallow copies only what it
 * rewrites, and returns the document unchanged when it has no withheld key —
 * so a document that never held one still hashes to what it did.
 *
 * Every path that validates a STORED assets section goes through here, the
 * stage editor's check included, because the shared `AssetsSectionSchema`
 * requires an `apikey` entry's `value` and a stored entry may have none. The
 * filled copy is never written anywhere.
 */
export function withPlaceholderAssetKeyEntries(
  assetsDoc: SectionDoc,
): SectionDoc {
  let filled: SectionDoc | undefined;
  for (const [assetId, entry] of Object.entries(assetsDoc)) {
    if (!isRecord(entry) || entry.type !== 'apikey') continue;
    if (typeof entry.value === 'string' && entry.value.length > 0) continue;
    filled ??= { ...assetsDoc };
    filled[assetId] = { ...entry, value: ASSET_KEY_PLACEHOLDER };
  }
  return filled ?? assetsDoc;
}
