import { isRecord } from '@codaco/shared-consts';

/**
 * Where a codebook entity type sits in a protocol: a node type
 * (`['codebook', 'node', type]`), an edge type (`['codebook', 'edge', type]`)
 * or the participant (`['codebook', 'ego']`). The text of its definitions (a
 * node type's own Label, its dynamic attributes) reads the conditions and
 * functions that it declares beside them.
 */
export type CodebookOwnerPath =
  | readonly ['codebook', 'node' | 'edge', string]
  | readonly ['codebook', 'ego'];

/**
 * Where an owner of text sits in a protocol: a stage (`['stages', 2]`), or a
 * codebook entity type (`CodebookOwnerPath`), whose text is the text of
 * its own Label and of its dynamic attributes. An owner declares the conditions and
 * functions that its text uses, beside that text.
 *
 * LEGACY(W3-E): a node type's own label
 * (`['codebook', 'node', type, 'dynamicLabel']`), which the Label replaces.
 */
export type TextOwnerPath =
  | readonly ['stages', number]
  | CodebookOwnerPath
  | readonly ['codebook', 'node', string, 'dynamicLabel'];

/** The keys of a codebook entity type that contain its definitions. */
const CODEBOOK_DEFINITION_KEYS: ReadonlySet<unknown> = new Set([
  'label',
  'dynamicAttributes',
  'conditions',
  'functions',
]);

/**
 * The owner of the conditions, functions and dynamic attributes that the
 * text at `path` can use, or the owner that declares the definition at
 * `path`. Undefined for text that has none, such as an option's label.
 */
export const ownerOfTextPath = (
  path: readonly (string | number)[],
): TextOwnerPath | undefined => {
  const [root, second, third, fourth] = path;
  if (root === 'stages' && typeof second === 'number') return [root, second];
  if (root !== 'codebook') return undefined;
  if (second === 'ego') {
    return CODEBOOK_DEFINITION_KEYS.has(third) ? [root, second] : undefined;
  }
  if ((second !== 'node' && second !== 'edge') || typeof third !== 'string') {
    return undefined;
  }
  // LEGACY(W3-E)
  if (second === 'node' && fourth === 'dynamicLabel') {
    return [root, second, third, fourth];
  }
  // Only a node type has a Label.
  if (second === 'edge' && fourth === 'label') return undefined;
  return CODEBOOK_DEFINITION_KEYS.has(fourth)
    ? [root, second, third]
    : undefined;
};

/**
 * The codebook entity type that an owner is, or undefined for a stage (and
 * LEGACY(W3-E), a node type's own label).
 */
export const codebookOwnerOf = (
  owner: readonly (string | number)[],
):
  | Readonly<{ entity: 'node' | 'edge'; type: string }>
  | Readonly<{ entity: 'ego'; type?: undefined }>
  | undefined => {
  const [root, entity, type, ...rest] = owner;
  if (root !== 'codebook' || rest.length > 0) return undefined;
  if (entity === 'ego' && type === undefined) return { entity };
  if ((entity === 'node' || entity === 'edge') && typeof type === 'string') {
    return { entity, type };
  }
  return undefined;
};

/**
 * Every owner of text in `protocol` that can declare conditions, functions
 * and dynamic attributes: each stage, each node type (every one has a
 * Label), each edge type, and the participant.
 *
 * LEGACY(W3-E): and each node type that has a label of its own
 * (`dynamicLabel`).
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
    // LEGACY(W3-E)
    ...Object.entries(nodeTypes).flatMap(
      ([type, definition]): TextOwnerPath[] =>
        isRecord(definition) && isRecord(definition.dynamicLabel)
          ? [['codebook', 'node', type, 'dynamicLabel']]
          : [],
    ),
  ];
};
