import type { Stage } from '@codaco/protocol-validation';

/**
 * `generateNetwork` runs on unvalidated, possibly in-progress protocol state —
 * Architect's live preview feeds it a draft protocol as it is being edited, and
 * the package's own tests construct stages via `as unknown as Stage` — so a
 * stage's `subject` can be absent, or carry the wrong `entity`, even though the
 * schema types mark it required. Every subject-bearing handler re-derives the
 * subject at runtime instead of trusting the static type, and skips
 * (returns `undefined`, never throws) on a mismatch or missing subject.
 */
const subjectOf = (stage: object): unknown =>
  'subject' in stage ? stage.subject : undefined;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The node types a stage's subject lists (a Network Composer's node entries'
 * types, in entry order), or `undefined` when the stage has no node subject
 * or its `types` is missing, empty or not a list of strings.
 */
export function getStageNodeTypes(stage: object): string[] | undefined {
  // A Network Composer lists its node types in its node entries; a draft's
  // malformed entry is skipped.
  if ('nodes' in stage && Array.isArray(stage.nodes)) {
    const types = stage.nodes.flatMap((entry: unknown) =>
      isRecord(entry) &&
      isRecord(entry.subject) &&
      entry.subject.entity === 'node' &&
      typeof entry.subject.type === 'string'
        ? [entry.subject.type]
        : [],
    );
    return types.length > 0 ? types : undefined;
  }
  const subject = subjectOf(stage);
  if (!isRecord(subject) || subject.entity !== 'node') return undefined;
  const { types } = subject;
  if (!Array.isArray(types) || types.length === 0) return undefined;
  const strings = types.filter(
    (type): type is string => typeof type === 'string',
  );
  return strings.length === types.length ? strings : undefined;
}

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

/**
 * The node types a census prompt asks about, each once: a Dyad Census or Tie
 * Strength Census prompt's `nodeTypes`, or a One-to-Many Dyad Census
 * prompt's focal types followed by its listed types. A draft's missing or
 * malformed list gives none.
 */
export function censusPromptNodeTypes(prompt: object): string[] {
  if ('nodeTypes' in prompt) return [...new Set(stringsOf(prompt.nodeTypes))];
  return [
    ...new Set([
      ...('focalTypes' in prompt ? stringsOf(prompt.focalTypes) : []),
      ...('listedTypes' in prompt ? stringsOf(prompt.listedTypes) : []),
    ]),
  ];
}

/** The stage's node type when its subject lists exactly one. */
export function getSingleStageNodeType(stage: object): string | undefined {
  const types = getStageNodeTypes(stage);
  return types?.length === 1 ? types[0] : undefined;
}

/** The edge type of a stage whose subject is an edge type. */
export function getEdgeSubjectType(stage: object): string | undefined {
  const subject = subjectOf(stage);
  if (
    !isRecord(subject) ||
    subject.entity !== 'edge' ||
    typeof subject.type !== 'string'
  ) {
    return undefined;
  }
  return subject.type;
}

type ComposerStage = Extract<Stage, { type: 'NetworkComposer' }>;

/**
 * A Network Composer's node entries, leaving out a draft's missing list and
 * any entry that has no subject yet.
 */
export function getComposerNodeEntries(
  stage: ComposerStage,
): ComposerStage['nodes'] {
  const entries: unknown = stage.nodes;
  if (!Array.isArray(entries)) return [];
  return stage.nodes.filter((entry) => {
    const subject: unknown = entry.subject;
    return isRecord(subject) && typeof subject.type === 'string';
  });
}
