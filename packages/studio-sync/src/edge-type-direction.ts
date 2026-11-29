import { collapseUndirectedEndpointRules } from '@codaco/protocol-validation/edge-type-rules';

import type { SectionDoc } from './apply.ts';
import type { SectionReference } from './section-references.ts';
import { sectionId, type ProtocolSectionId } from './taxonomy.ts';

type EndpointRule = Parameters<
  typeof collapseUndirectedEndpointRules
>[0][number];

export type EdgeTypeDirectionPlan =
  | Readonly<{ status: 'notFound'; sectionId: ProtocolSectionId }>
  | Readonly<{ status: 'referenced'; remaining: SectionReference[] }>
  | Readonly<{
      status: 'ok';
      writes: (readonly [ProtocolSectionId, SectionDoc])[];
    }>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEndpointRule(value: unknown): value is EndpointRule {
  return (
    isRecord(value) &&
    typeof value.sourceType === 'string' &&
    typeof value.targetType === 'string'
  );
}

function stageSections(
  sections: Readonly<Record<string, SectionDoc>>,
): (readonly [ProtocolSectionId, SectionDoc])[] {
  const order = sections[sectionId({ kind: 'stageOrder' })]?.stages;
  if (!Array.isArray(order)) return [];
  return order.flatMap((stageId) => {
    if (typeof stageId !== 'string') return [];
    const id = sectionId({ kind: 'stage', stageId });
    const document = sections[id];
    return document === undefined ? [] : [[id, document] as const];
  });
}

function edgeTypeWithDirection(
  document: SectionDoc,
  directed: boolean,
): SectionDoc {
  const { directed: _previous, endpointRules, ...rest } = document;
  const rules = Array.isArray(endpointRules)
    ? endpointRules.filter(isEndpointRule)
    : undefined;
  return {
    ...rest,
    ...(directed ? { directed: true } : {}),
    ...(rules === undefined
      ? {}
      : {
          endpointRules: directed
            ? rules
            : collapseUndirectedEndpointRules(rules),
        }),
  };
}

/**
 * A One-to-Many census stage without the focal role on each prompt creating
 * `edgeTypeId`, which only a directed edge type can carry. `undefined` when
 * no prompt carries one.
 */
function stageWithoutFocalRole(
  document: SectionDoc,
  edgeTypeId: string,
): SectionDoc | undefined {
  if (document.type !== 'OneToManyDyadCensus') return undefined;
  const { prompts } = document;
  if (!Array.isArray(prompts)) return undefined;
  let changed = false;
  const nextPrompts = prompts.map((prompt: unknown) => {
    if (
      !isRecord(prompt) ||
      prompt.createEdge !== edgeTypeId ||
      !('focalRole' in prompt)
    ) {
      return prompt;
    }
    changed = true;
    const { focalRole: _focalRole, ...rest } = prompt;
    return rest;
  });
  return changed ? { ...document, prompts: nextPrompts } : undefined;
}

/**
 * The sections that make the edge type `edgeTypeId` directed or undirected,
 * as one write.
 *
 * Making it undirected merges the rules that then name the same pair of node
 * types, keeping the first, and removes the focal role from the One-to-Many
 * census prompts that create it. A Family Pedigree's edge type is never
 * directed, so making one directed is refused with the stages that use it.
 */
export function planEdgeTypeDirection(
  sections: Readonly<Record<string, SectionDoc>>,
  change: Readonly<{ edgeTypeId: string; directed: boolean }>,
): EdgeTypeDirectionPlan {
  const { edgeTypeId, directed } = change;
  const edgeSection = sectionId({ kind: 'codebookEdge', typeId: edgeTypeId });
  const edgeDocument = sections[edgeSection];
  if (edgeDocument === undefined) {
    return { status: 'notFound', sectionId: edgeSection };
  }
  const stages = stageSections(sections);
  if (directed) {
    const remaining = stages.flatMap(([id, document]) =>
      document.type === 'FamilyPedigree' &&
      isRecord(document.edgeConfiguration) &&
      document.edgeConfiguration.type === edgeTypeId
        ? [{ sectionId: id, path: ['edgeConfiguration', 'type'] }]
        : [],
    );
    if (remaining.length > 0) return { status: 'referenced', remaining };
  }
  const stageWrites = directed
    ? []
    : stages.flatMap(([id, document]) => {
        const next = stageWithoutFocalRole(document, edgeTypeId);
        return next === undefined ? [] : [[id, next] as const];
      });
  return {
    status: 'ok',
    writes: [
      [edgeSection, edgeTypeWithDirection(edgeDocument, directed)],
      ...stageWrites,
    ],
  };
}
