import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { CurrentProtocol } from '@codaco/protocol-validation';

/** @public */
export class SectionizeError extends Error {}

export function sectionizeProtocol(
  protocol: CurrentProtocol,
): Record<string, SectionDoc> {
  const sections: Record<string, SectionDoc> = {};

  const settings: SectionDoc = {
    name: protocol.name,
    schemaVersion: protocol.schemaVersion,
    localization: protocol.localization,
  };
  if (protocol.description !== undefined) {
    settings.description = protocol.description;
  }
  if (protocol.experiments !== undefined) {
    settings.experiments = protocol.experiments;
  }
  if (protocol.interfaceText !== undefined) {
    settings.interfaceText = protocol.interfaceText;
  }
  if (protocol.lastModified !== undefined) {
    settings.lastModified = protocol.lastModified;
  }
  sections[sectionId({ kind: 'settings' })] = settings;

  const stageIds: string[] = [];
  for (const stage of protocol.stages) {
    if (stage.id === '') {
      throw new SectionizeError('stage id must be non-empty');
    }
    const id = sectionId({ kind: 'stage', stageId: stage.id });
    if (id in sections) {
      throw new SectionizeError(`duplicate stage id ${stage.id}`);
    }
    sections[id] = stage;
    stageIds.push(stage.id);
  }
  sections[sectionId({ kind: 'stageOrder' })] = { stages: stageIds };

  for (const [typeId, definition] of Object.entries(
    protocol.codebook.node ?? {},
  )) {
    sections[sectionId({ kind: 'codebookNode', typeId })] = definition;
  }
  for (const [typeId, definition] of Object.entries(
    protocol.codebook.edge ?? {},
  )) {
    sections[sectionId({ kind: 'codebookEdge', typeId })] = definition;
  }
  if (protocol.codebook.ego !== undefined) {
    sections[sectionId({ kind: 'codebookEgo' })] = protocol.codebook.ego;
  }
  for (const [layoutId, definition] of Object.entries(
    protocol.codebook.layouts ?? {},
  )) {
    sections[sectionId({ kind: 'codebookLayout', layoutId })] = definition;
  }

  // Present even when empty: the sync engine refuses commits to section ids
  // absent from the head manifest, so a protocol created without assets could
  // never gain its first one. Assembly normalizes empty back to absent.
  sections[sectionId({ kind: 'assets' })] = protocol.assetManifest ?? {};

  return sections;
}
