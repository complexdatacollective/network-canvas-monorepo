import { isRecord } from '@codaco/shared-consts';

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

/**
 * Every owner of text in `protocol` that can declare conditions and
 * functions: each stage, each node type (every one has a Label), each edge
 * type, the participant and the interview.
 */
export const textOwnersOf = (protocol: unknown): TextOwnerPath[] => {
  if (!isRecord(protocol)) return [];
  const stages = Array.isArray(protocol.stages) ? protocol.stages : [];
  const codebook = isRecord(protocol.codebook) ? protocol.codebook : {};
  const nodeTypes = isRecord(codebook.node) ? codebook.node : {};
  const edgeTypes = isRecord(codebook.edge) ? codebook.edge : {};
  return [
    ...stages.map((_stage, index): TextOwnerPath => ['stages', index]),
    ...Object.entries(nodeTypes).flatMap(
      ([type, definition]): TextOwnerPath[] =>
        isRecord(definition) ? [['codebook', 'node', type]] : [],
    ),
    ...Object.entries(edgeTypes).flatMap(
      ([type, definition]): TextOwnerPath[] =>
        isRecord(definition) ? [['codebook', 'edge', type]] : [],
    ),
    ...(isRecord(codebook.ego) ? [['codebook', 'ego'] as const] : []),
    ...(isRecord(codebook.interview)
      ? [['codebook', 'interview'] as const]
      : []),
  ];
};
