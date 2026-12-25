import { useMemo } from 'react';

import { useStageValue } from '../form/stageFormHooks.ts';
import type { AttributeSubject } from '../protocol-context.ts';

/** Which part of the network a section's codebook reads belong to. */
export type SubjectEntity = 'node' | 'edge' | 'ego';

const fieldOf = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null
    ? Reflect.get(value, key)
    : undefined;

/**
 * The node types a draft subject lists, or `undefined` while the stage has no
 * node subject or its list is empty or holds anything but type ids.
 */
export function draftSubjectNodeTypes(
  subject: unknown,
): readonly string[] | undefined {
  if (fieldOf(subject, 'entity') !== 'node') return undefined;
  const types = fieldOf(subject, 'types');
  if (!Array.isArray(types) || types.length === 0) return undefined;
  const ids = types.filter(
    (type): type is string => typeof type === 'string' && type !== '',
  );
  return ids.length === types.length ? ids : undefined;
}

/**
 * The node types a draft Network Composer's node entries name, in entry
 * order, or `undefined` while it lists none. An entry with no type yet is
 * skipped.
 */
export function draftComposerNodeTypes(
  nodes: unknown,
): readonly string[] | undefined {
  if (!Array.isArray(nodes)) return undefined;
  const types = nodes.flatMap((entry: unknown) => {
    const type = fieldOf(fieldOf(entry, 'subject'), 'type');
    return typeof type === 'string' && type !== '' ? [type] : [];
  });
  return types.length === 0 ? undefined : types;
}

const CENSUS_TYPES: ReadonlySet<string> = new Set([
  'DyadCensus',
  'TieStrengthCensus',
  'OneToManyDyadCensus',
]);

const CENSUS_PROMPT_TYPE_KEYS = ['nodeTypes', 'focalTypes', 'listedTypes'];

/**
 * The node types that the prompts of a draft census stage ask about, each
 * once in prompt order, or `undefined` on any other stage or while its
 * prompts name none. A census has no subject: each prompt names its own.
 */
export function draftCensusNodeTypes(
  stageType: string,
  prompts: unknown,
): readonly string[] | undefined {
  if (!CENSUS_TYPES.has(stageType) || !Array.isArray(prompts)) {
    return undefined;
  }
  const types = new Set(
    prompts.flatMap((prompt: unknown) =>
      CENSUS_PROMPT_TYPE_KEYS.flatMap((key) => {
        const listed = fieldOf(prompt, key);
        return Array.isArray(listed)
          ? listed.filter(
              (type): type is string => typeof type === 'string' && type !== '',
            )
          : [];
      }),
    ),
  );
  return types.size === 0 ? undefined : [...types];
}

const NO_NODE_TYPES: readonly string[] = [];

/**
 * The node types this stage is currently configured against, read from the
 * live draft: its subject's, or a Network Composer's node entries'. Empty
 * while none is chosen.
 */
export function useStageNodeTypes(): readonly string[] {
  const subject = useStageValue('subject');
  const nodes = useStageValue('nodes');
  return useMemo(
    () =>
      draftSubjectNodeTypes(subject) ??
      draftComposerNodeTypes(nodes) ??
      NO_NODE_TYPES,
    [nodes, subject],
  );
}

/**
 * The stage's node type when its draft subject lists exactly one. A stage that
 * shows several node types (a Sociogram) has none.
 */
function useSingleStageNodeType(): string | undefined {
  const types = useStageNodeTypes();
  return types.length === 1 ? types[0] : undefined;
}

/**
 * The codebook subject this stage is currently configured against.
 *
 * `undefined` means "not chosen yet", which is a real state a section has to
 * render: a form-fields list on a brand-new Name Generator has no codebook to
 * draw attributes from, and offering an empty picker would suggest the
 * protocol has no attributes rather than that the stage has no type.
 *
 * Ego is never undefined. An ego stage's subject is fixed by the interface
 * rather than authored, so there is nothing to wait for — see the schema's
 * `withStageSubjectResolution({ from: 'ego' })`.
 *
 * A node stage resolves to its single node type (`useSingleStageNodeType`).
 *
 * Read from the live draft rather than the committed stage, so a type the
 * researcher has just chosen (or just created) takes effect without saving.
 */
export function useStageSubject(
  entity: SubjectEntity,
): AttributeSubject | undefined {
  const value = useStageValue('subject');
  const nodeType = useSingleStageNodeType();

  return useMemo(() => {
    if (entity === 'ego') return { entity: 'ego' };
    if (entity === 'node') {
      return nodeType === undefined
        ? undefined
        : { entity: 'node', type: nodeType };
    }
    const type = fieldOf(value, 'type');
    if (typeof type !== 'string' || type === '') return undefined;
    return { entity: 'edge', type };
  }, [entity, nodeType, value]);
}
