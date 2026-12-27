import { isRecord } from '@codaco/shared-consts';

// Only types: this module loads no schema.
import type { DefinitionOwner } from '../schemas/9/codebook/owners.ts';
import type { VariableOwner } from './codebookIdRewrite.ts';

/**
 * Where an owner of definitions sits in the codebook: a node type
 * (`['codebook', 'node', type]`), an edge type (`['codebook', 'edge', type]`),
 * the participant (`['codebook', 'ego']`) or the interview
 * (`['codebook', 'interview']`). Its definitions (a node type's Label, and its
 * dynamic attributes) read the conditions and functions that it declares
 * beside them.
 */
export type CodebookOwnerPath =
  | readonly ['codebook', 'node' | 'edge', string]
  | readonly ['codebook', 'ego' | 'interview'];

/**
 * Where an owner of conditions and functions sits in a protocol: a stage
 * (`['stages', 2]`), or an owner in the codebook (`CodebookOwnerPath`). It
 * declares the conditions and functions that its text and its definitions use,
 * beside them.
 */
export type TextOwnerPath = readonly ['stages', number] | CodebookOwnerPath;

/** The keys of a codebook owner that contain its definitions. */
const DEFINITION_KEYS: ReadonlySet<unknown> = new Set([
  'dynamicAttributes',
  'conditions',
  'functions',
]);

/**
 * Whether the path `[key, id, within]` in the codebook owner `entity` is in one
 * of its definitions. Only a node type has a Label. The options of a dynamic
 * attribute are not among them: their labels cannot name a condition or a
 * function.
 */
const isInDefinition = (
  entity: 'node' | 'edge' | 'ego' | 'interview',
  [key, _id, within]: readonly (string | number)[],
): boolean =>
  key === 'label'
    ? entity === 'node'
    : DEFINITION_KEYS.has(key) &&
      !(key === 'dynamicAttributes' && within === 'options');

/**
 * The owner of the conditions, functions and dynamic attributes that the
 * text at `path` can use, or the owner that declares the definition at
 * `path`. Undefined for text that has none, such as an option's label.
 */
export const ownerOfTextPath = (
  path: readonly (string | number)[],
): TextOwnerPath | undefined => {
  const [root, second, third] = path;
  if (root === 'stages' && typeof second === 'number') return [root, second];
  if (root !== 'codebook') return undefined;
  if (second === 'ego' || second === 'interview') {
    return isInDefinition(second, path.slice(2)) ? [root, second] : undefined;
  }
  if ((second !== 'node' && second !== 'edge') || typeof third !== 'string') {
    return undefined;
  }
  return isInDefinition(second, path.slice(3))
    ? [root, second, third]
    : undefined;
};

/** An owner in a codebook that is read leniently, with its definition there. */
type CodebookOwner = Readonly<{
  owner: DefinitionOwner;
  definition: Record<string, unknown>;
}>;

/**
 * Every owner of definitions in `codebook`, read leniently: each node type,
 * each edge type, the ego and the interview. One whose definition is not a
 * record is left out. `definitionOwnersOf` lists those of a valid codebook.
 */
export const codebookOwnersIn = (codebook: unknown): CodebookOwner[] => {
  if (!isRecord(codebook)) return [];
  return [
    ...(['node', 'edge'] as const).flatMap((entity) => {
      const types = codebook[entity];
      return Object.entries(isRecord(types) ? types : {}).flatMap(
        ([type, definition]) =>
          isRecord(definition) ? [{ owner: { entity, type }, definition }] : [],
      );
    }),
    ...(['ego', 'interview'] as const).flatMap((entity) => {
      const definition = codebook[entity];
      return isRecord(definition) ? [{ owner: { entity }, definition }] : [];
    }),
  ];
};

type VariableRecord = Readonly<{
  owner: VariableOwner;
  variables: Record<string, unknown>;
}>;

/**
 * Every record of attributes in `codebook`, read leniently, with its owner:
 * each node type's, each edge type's and the ego's.
 */
export const variableRecordsIn = (codebook: unknown): VariableRecord[] =>
  codebookOwnersIn(codebook).flatMap(
    ({ owner, definition }): VariableRecord[] => {
      const { variables } = definition;
      if (!isRecord(variables)) return [];
      if ('type' in owner) return [{ owner, variables }];
      return owner.entity === 'ego'
        ? [{ owner: { entity: owner.entity }, variables }]
        : [];
    },
  );

/**
 * Every owner of text in `protocol` that can declare conditions and
 * functions: each stage, each node type (every one has a Label), each edge
 * type, the participant and the interview.
 */
export const textOwnersOf = (protocol: unknown): TextOwnerPath[] => {
  if (!isRecord(protocol)) return [];
  const stages = Array.isArray(protocol.stages) ? protocol.stages : [];
  return [
    ...stages.map((_stage, index): TextOwnerPath => ['stages', index]),
    ...codebookOwnersIn(protocol.codebook).map(({ owner }): TextOwnerPath =>
      'type' in owner
        ? ['codebook', owner.entity, owner.type]
        : ['codebook', owner.entity],
    ),
  ];
};
