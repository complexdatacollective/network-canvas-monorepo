import { interfaceTextWithUpdates } from '@codaco/interview/supplied-wording';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  assembleProtocolSections,
  withPlaceholderAssetKeyEntries,
} from '@codaco/protocol-builder-core/sections/protocol-document';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  creationIndex,
  type InterfaceTextUpdate,
  withoutVersionsForRemovedOptions,
} from '@codaco/protocol-validation';

import {
  stageDocument,
  type StageFormDraft,
  type StageIdentity,
} from '../../stageDocument.ts';
import type { ProtocolSections } from '../../state/protocolContext.ts';
import {
  overlaySections,
  type StagedCodebook,
} from '../../state/stagedCodebook.ts';

/**
 * A file the open edit imported and has not saved yet: what a save promotes
 * into the protocol's resources with the stage (see `StagedResources`).
 */
export type StagedResourceEntry = Readonly<{
  id: string;
  kind: string;
  name: string;
}>;

/** Everything a save of the open stage would write, and the protocol it writes it into. */
export type StageDraftParts = Readonly<{
  /** The protocol as the host serves it, without the editor's codebook changes. */
  stored: ProtocolSections;
  identity: StageIdentity;
  /** The stage as a save would write it (`stageAsSaved`). */
  fields: StageFormDraft;
  /** The shared words a save would write with it. */
  wording: readonly InterfaceTextUpdate[];
  /** The codebook changes a save would write with it. */
  staged: StagedCodebook;
  /** Set for a stage being created: where it was asked for. */
  creation: Readonly<{ position?: number | undefined }> | undefined;
  /** The files the edit imported, which a save promotes with the stage. */
  resources?: readonly StagedResourceEntry[];
}>;

/** The protocol a save of the open stage would leave, not yet validated. */
export type StageDraftProtocol = Readonly<{
  protocol: Record<string, unknown>;
  /** Where the open stage is in `protocol.stages`. */
  stageIndex: number;
  /**
   * The stored order does not contain the open stage, so it was put in at
   * `stageIndex` (a stage being created): the stages after it are one place
   * later in `protocol` than in the stored order.
   */
  inserted: boolean;
}>;

/** What a staged file stands in for in the resources until a save names it. */
const STAGED_SOURCE = 'staged-resource';

const stageOrderOf = (sections: ProtocolSections): string[] => {
  const order = sections[STAGE_ORDER_SECTION]?.stages;
  return Array.isArray(order)
    ? order.filter((entry): entry is string => typeof entry === 'string')
    : [];
};

const stageTypeOf = (stage: SectionDoc | undefined): string =>
  typeof stage?.type === 'string' ? stage.type : '';

/**
 * The resources a save would leave: the stored ones, the files the edit
 * imported, and a placeholder for every API key whose value the host
 * withholds, which the schema would otherwise refuse.
 */
function resourcesWithDraft(
  assets: SectionDoc | undefined,
  resources: readonly StagedResourceEntry[],
): SectionDoc {
  const manifest: SectionDoc = { ...assets };
  for (const { id, kind, name } of resources) {
    if (Object.hasOwn(manifest, id)) continue;
    manifest[id] =
      kind === 'apikey'
        ? { name, type: kind }
        : { name, type: kind, source: STAGED_SOURCE };
  }
  return withPlaceholderAssetKeyEntries(manifest);
}

/**
 * The protocol a save of the open stage would leave, assembled from the
 * sections every host serves: the stored protocol with the editor's codebook
 * changes laid over it, the stage as the form holds it (placed where a host
 * would put it, for a stage being created: `creationIndex`), the shared words
 * it would write, and the files it would promote. A codebook change that
 * deletes an option takes the versions written for that option out of the
 * text of the whole protocol, as a host stores it
 * (`withoutVersionsForRemovedOptions`).
 *
 * Tolerant of a stored protocol that is not whole: a stage the order names
 * but the protocol does not hold, or one it holds but the order does not name,
 * is left out rather than refusing the protocol, so a broken order elsewhere
 * is judged as a problem of the protocol and not as a reason to judge nothing.
 * Throws `ProtocolAssemblyError` only when there are no settings to build on.
 *
 * Not validated: the stage editor's check validates it, and a rescue download
 * of unfinished work must not be refused for being unfinished.
 */
export function stageDraftProtocol({
  stored,
  identity,
  fields,
  wording,
  staged,
  creation,
  resources = [],
}: StageDraftParts): StageDraftProtocol {
  const overlaid = overlaySections(staged, stored);
  const sections: Record<string, SectionDoc> = { ...overlaid };
  const stage = stageDocument(identity, fields);
  const stageSectionId = sectionId({ kind: 'stage', stageId: identity.id });
  sections[stageSectionId] = stage;

  const order = stageOrderOf(sections).filter(
    (stageId) => sections[sectionId({ kind: 'stage', stageId })] !== undefined,
  );
  const inserted = !order.includes(identity.id);
  if (inserted) {
    const types = order.map((stageId) => ({
      type: stageTypeOf(sections[sectionId({ kind: 'stage', stageId })]),
    }));
    order.splice(
      creationIndex(types, { type: identity.type }, creation?.position),
      0,
      identity.id,
    );
  }
  sections[STAGE_ORDER_SECTION] = {
    ...sections[STAGE_ORDER_SECTION],
    stages: order,
  };

  const settings = sections[SETTINGS_SECTION];
  if (settings !== undefined && wording.length > 0) {
    sections[SETTINGS_SECTION] = {
      ...settings,
      interfaceText: interfaceTextWithUpdates(settings.interfaceText, wording),
    };
  }
  sections[ASSETS_SECTION] = resourcesWithDraft(
    sections[ASSETS_SECTION],
    resources,
  );

  // As every host stores a codebook change: the versions that the text of
  // the whole protocol writes for an option the change deletes go with it.
  const changed = Object.keys(staged);
  return {
    protocol: withoutVersionsForRemovedOptions(
      assembleTolerantly(sections),
      changed.map((id) => stored[id]),
      changed.map((id) => overlaid[id]),
    ),
    stageIndex: order.indexOf(identity.id),
    inserted,
  };
}

/**
 * The stored protocol itself, assembled as `stageDraftProtocol` assembles a
 * draft of it: the reading the editor's check compares a draft with.
 */
export function storedProtocol(
  stored: ProtocolSections,
): Record<string, unknown> {
  return assembleTolerantly({
    ...stored,
    [ASSETS_SECTION]: resourcesWithDraft(stored[ASSETS_SECTION], []),
  });
}

const assembleTolerantly = (
  sections: Readonly<Record<string, SectionDoc>>,
): Record<string, unknown> =>
  assembleProtocolSections(sections, { tolerateStageOrder: true });
