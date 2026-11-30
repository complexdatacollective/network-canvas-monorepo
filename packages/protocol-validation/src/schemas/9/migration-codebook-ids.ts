import {
  type CodebookIdRenames,
  rewriteCodebookIds,
} from '../../utils/codebookIdRewrite.ts';
import {
  createEntityTypeId,
  createVariableId,
  isEntityTypeId,
  isVariableId,
} from './codebook-ids.ts';
import { rosterSettingSites } from './data-file-column-migration.ts';
import { ProtocolStructureSchema } from './protocol-structure.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// LEGACY(W3-E): removed once a roster's card, sort and search settings are
// checked attribute references, which `rewriteCodebookIds` renames itself.
/**
 * Each roster stage whose card, sort and search settings name attributes of
 * its node type, with the id that the node type has before any renaming. A
 * roster names attributes there once it maps its data file's columns
 * (`columnMapping`); before, the settings name the file's headings, which no
 * renaming changes. The reference walker treats these settings as columns of
 * the file, so it does not rename them.
 */
const rostersNamingAttributes = (
  document: Record<string, unknown>,
): { stage: Record<string, unknown>; type: string }[] => {
  if (!Array.isArray(document.stages)) return [];
  return document.stages.flatMap((stage: unknown) => {
    if (
      !isRecord(stage) ||
      stage.type !== 'NameGeneratorRoster' ||
      !Array.isArray(stage.columnMapping) ||
      !isRecord(stage.subject) ||
      typeof stage.subject.type !== 'string'
    ) {
      return [];
    }
    return [{ stage, type: stage.subject.type }];
  });
};

/**
 * Gives the node types, edge types and variables of a schema 9 protocol
 * document the ids `renames` names, and points every reference to each at
 * its new id (see `rewriteCodebookIds`), including the attributes named by
 * the card, sort and search settings of a roster that maps its data file's
 * columns. For a host or a generator holding a document written with
 * readable keys. `document` is changed in place.
 */
export const renameCodebookIds = (
  document: Record<string, unknown>,
  renames: CodebookIdRenames,
): void => {
  const rosters = rostersNamingAttributes(document);
  // Each node type's variable renames, by the type's id before renaming.
  const nodeVariableRenames = new Map<string, Map<string, string>>();
  const renameVariable = renames.variableId;
  rewriteCodebookIds(ProtocolStructureSchema, document, {
    ...renames,
    ...(renameVariable !== undefined && {
      variableId: (variableId, owner) => {
        const renamed = renameVariable(variableId, owner);
        if (owner.entity === 'node') {
          const forType =
            nodeVariableRenames.get(owner.type) ?? new Map<string, string>();
          forType.set(variableId, renamed);
          nodeVariableRenames.set(owner.type, forType);
        }
        return renamed;
      },
    }),
  });

  for (const { stage, type } of rosters) {
    const forType = nodeVariableRenames.get(type);
    if (forType === undefined) continue;
    for (const site of rosterSettingSites(stage)) {
      const renamed = forType.get(site.value);
      if (renamed !== undefined) site.write(renamed);
    }
  }
};

/**
 * Gives each node type, edge type and variable in `document`'s codebook whose
 * key is not already a UUID a new random id, and points every reference to
 * each at its new id. A key that is a UUID is kept, because data the
 * migration cannot rewrite, such as a roster file bundled with the protocol,
 * may name a variable by it. Variable ids must be unique across the
 * codebook, so a UUID variable key used by more than one entity is kept by
 * the first in codebook order (node types, then edge types, then the ego)
 * and each other entity's variable gets a new id. A readable variable key
 * used by two entities gives each its own id. `document` is changed in
 * place.
 */
export const assignCodebookIds = (document: Record<string, unknown>) => {
  const keptVariableIds = new Set<string>();
  renameCodebookIds(document, {
    typeId: (typeId) =>
      isEntityTypeId(typeId) ? typeId : createEntityTypeId(),
    variableId: (variableId) => {
      if (!isVariableId(variableId) || keptVariableIds.has(variableId)) {
        return createVariableId();
      }
      keptVariableIds.add(variableId);
      return variableId;
    },
  });
};
