import {
  collectEntityTypeReferences,
  messageWithoutNodeTypeVersions,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import { setAtPath } from '../operations/setAtPath.ts';
import type { SectionDoc } from '../sections/apply.ts';
import { fitRowsToNodeTypes } from '../sections/nodeTypeRows.ts';
import {
  assembledProtocol,
  sectionReferenceAt,
} from '../sections/references.ts';
import { sectionId, type ProtocolSectionId } from '../sections/taxonomy.ts';
import type { PlanContext, SectionWrite } from './types.ts';

/**
 * A stage whose sort rules no longer sort nodes of the type `typeId`. The nodes
 * that a Sociogram prompt sorts are of the types that the stage shows, and those
 * that a One-to-Many Dyad Census prompt sorts are of the types that the prompt
 * names. A list of rules that is left empty goes.
 */
const withoutNodeTypeInSortRules = (
  stage: SectionDoc,
  typeId: string,
): SectionDoc => {
  if (!Array.isArray(stage.prompts)) return stage;
  const stageTypes = isRecord(stage.subject) ? stage.subject.types : undefined;
  let changed = false;
  const prompts = stage.prompts.map((prompt: unknown) => {
    if (!isRecord(prompt)) return prompt;
    const next = { ...prompt };
    for (const [key, types] of [
      ['sortOrder', stageTypes],
      ['bucketSortOrder', prompt.focalTypes],
      ['binSortOrder', prompt.listedTypes],
    ] as const) {
      if (!Array.isArray(types) || !types.includes(typeId)) continue;
      const fitted = fitRowsToNodeTypes(
        prompt[key],
        [typeId],
        types.filter(
          (type): type is string => typeof type === 'string' && type !== typeId,
        ),
      );
      if (fitted === undefined) continue;
      changed = true;
      if (fitted.length === 0) delete next[key];
      else next[key] = fitted;
    }
    return next;
  });
  return changed ? { ...stage, prompts } : stage;
};

/**
 * The sections that mention the node type `typeId` inside a setting that can lose
 * the type without losing anything else, as they are without it: a string
 * loses the versions that it has for the type, and a stage loses the sort rules
 * that are about the type or that are left with one type to put in order.
 */
export const writesWithoutNodeType = (
  documents: PlanContext['documents'],
  typeId: string,
): SectionWrite[] => {
  const assembled = assembledProtocol(documents);
  const changed = new Map<ProtocolSectionId, SectionDoc>();
  for (const hit of collectEntityTypeReferences(assembled.protocol)) {
    if (hit.typeId !== typeId || hit.inMessage === undefined) continue;
    const { sectionId: section, path } = sectionReferenceAt(
      hit.path,
      assembled.stageIds,
    );
    const document = changed.get(section) ?? documents[section];
    if (document === undefined) continue;
    const next = structuredClone(document);
    const message = path.reduce<unknown>(
      (value, key) =>
        typeof value === 'object' && value !== null
          ? Reflect.get(value, key)
          : undefined,
      next,
    );
    if (typeof message !== 'string') continue;
    setAtPath(next, path, messageWithoutNodeTypeVersions(message, typeId));
    changed.set(section, next);
  }
  for (const stageId of assembled.stageIds) {
    const section = sectionId({ kind: 'stage', stageId });
    const document = changed.get(section) ?? documents[section];
    if (document === undefined) continue;
    const next = withoutNodeTypeInSortRules(document, typeId);
    if (next !== document) changed.set(section, next);
  }
  return [...changed];
};
