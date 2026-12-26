import {
  entityTypeWithAttributes,
  withoutRosterLayoutNamesOf,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { AttributeSubject } from '../contract/schemas.ts';
import type { SectionDoc } from '../sections/apply.ts';
import {
  planEdgeTypeDirection,
  type EdgeTypeDirectionChange,
} from '../sections/edgeTypeDirection.ts';
import {
  assembledProtocol,
  entityTypeReferences,
  layoutReferences,
  type SectionReference,
  sweepReferences,
  variableReferences,
} from '../sections/references.ts';
import { sectionId, type ProtocolSectionId } from '../sections/taxonomy.ts';
import { documentsAfter } from './documentsAfter.ts';
import { nodeTypeWrites } from './nodeTypeWrites.ts';
import type {
  Blocked,
  InvalidSection,
  NotFound,
  PlanContext,
  PlannedWrites,
  Referenced,
  SectionWrite,
} from './types.ts';
import { NOTHING_OWNED, unlessBlocked } from './unlessBlocked.ts';
import { writesWithoutNodeType } from './writesWithoutNodeType.ts';

type RemovalPlan = PlannedWrites | NotFound | Referenced | Blocked;

/**
 * Removes a layout, with the roster names that node types give it and the
 * filter rules that name it.
 *
 * A stage that stores or shows positions in the layout refuses the change.
 * That is asked first, so that the sweep never drops a preset. A layout is
 * never open in a dialog of its own, so even the caller's lock on it blocks
 * the change.
 */
export function planDeleteLayout(
  context: PlanContext,
  layoutId: string,
): RemovalPlan {
  const { documents } = context;
  const target = sectionId({ kind: 'codebookLayout', layoutId });
  if (documents[target] === undefined) {
    return { status: 'notFound', sectionId: target };
  }
  const renamed = nodeTypeWrites(documents, (nodeType) =>
    withoutRosterLayoutNamesOf(nodeType, layoutId),
  );
  const seed: SectionWrite[] = [[target, undefined], ...renamed];
  const { stages } = layoutReferences(
    assembledProtocol(documentsAfter(documents, seed)),
    layoutId,
  );
  if (stages.length > 0) return { status: 'referenced', remaining: stages };
  return planRemoval(
    context,
    seed,
    (after) => layoutReferences(assembledProtocol(after), layoutId).rules,
    NOTHING_OWNED,
  );
}

/** Removes a codebook variable and the references that can go with it. */
export function planDeleteVariable(
  context: PlanContext,
  subject: AttributeSubject,
  variableId: string,
): RemovalPlan {
  const owner = subjectSectionId(subject);
  const document = context.documents[owner];
  if (document === undefined) return { status: 'notFound', sectionId: owner };
  const variables = isRecord(document.variables) ? document.variables : {};
  const { [variableId]: _removed, ...others } = variables;
  return planRemoval(
    context,
    [[owner, { ...document, variables: others }]],
    (after) =>
      variableReferences(assembledProtocol(after), subject, variableId),
    new Set([owner]),
  );
}

/**
 * Removes a node or edge type and the references that can go with it. The
 * wording that a string has for a node type, and the sort rules that no longer apply
 * without it, are removed first, so that the sweep never drops the prompt or the
 * form field that contains them.
 */
export function planDeleteEntityType(
  context: PlanContext,
  entity: 'node' | 'edge',
  typeId: string,
): RemovalPlan {
  const owner = subjectSectionId({ entity, type: typeId });
  const document = context.documents[owner];
  if (document === undefined) return { status: 'notFound', sectionId: owner };
  const type = entityTypeWithAttributes(entity, typeId, document);
  return planRemoval(
    context,
    [
      [owner, undefined],
      ...(entity === 'node'
        ? writesWithoutNodeType(context.documents, typeId)
        : []),
    ],
    (after) => entityTypeReferences(assembledProtocol(after), type),
    new Set([owner]),
  );
}

/**
 * Makes an edge type directed or undirected. The caller changes the edge type
 * under its own lock. Every stage that changes with it must be free.
 */
export function planSetEdgeTypeDirection(
  { documents, access }: PlanContext,
  change: EdgeTypeDirectionChange,
): RemovalPlan | InvalidSection {
  const plan = planEdgeTypeDirection(documents, change);
  if (plan.status !== 'ok') return plan;
  return unlessBlocked(
    access,
    plan.writes,
    new Set([sectionId({ kind: 'codebookEdge', typeId: change.edgeTypeId })]),
  );
}

/**
 * `seed`, and every section that stops naming what it removes. A reference
 * that the sweep cannot remove refuses the whole change, which would
 * otherwise leave the protocol naming something that no longer exists.
 */
function planRemoval(
  { documents, access }: PlanContext,
  seed: readonly SectionWrite[],
  referencesTo: (after: PlanContext['documents']) => SectionReference[],
  owned: ReadonlySet<ProtocolSectionId>,
): RemovalPlan {
  const { rewritten, remaining } = sweepReferences(
    documentsAfter(documents, seed),
    referencesTo,
  );
  if (remaining.length > 0) return { status: 'referenced', remaining };
  // The sweep can rewrite a section that `seed` already changes.
  return unlessBlocked(
    access,
    [
      ...new Map<ProtocolSectionId, SectionDoc | undefined>([
        ...seed,
        ...rewritten,
      ]),
    ],
    owned,
  );
}

function subjectSectionId(subject: AttributeSubject): ProtocolSectionId {
  if (subject.entity === 'ego') return sectionId({ kind: 'codebookEgo' });
  return subject.entity === 'node'
    ? sectionId({ kind: 'codebookNode', typeId: subject.type })
    : sectionId({ kind: 'codebookEdge', typeId: subject.type });
}
