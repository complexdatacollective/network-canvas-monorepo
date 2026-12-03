import { collapseUndirectedEndpointRules } from '@codaco/protocol-validation/edge-type-rules';

import type { SectionDoc } from './apply.ts';
import type { SectionReference } from './section-references.ts';
import { sectionShapeIssues, type SectionIssue } from './section-validation.ts';
import { sectionId, type ProtocolSectionId } from './taxonomy.ts';

type EndpointRule = Parameters<
  typeof collapseUndirectedEndpointRules
>[0][number];

/**
 * Making an edge type directed or undirected, with the rest of the edge type
 * (`properties`: its name, colour and endpoint rules) when the editor saves
 * those in the same change.
 */
export type EdgeTypeDirectionChange = Readonly<{
  edgeTypeId: string;
  directed: boolean;
  properties?: SectionDoc;
}>;

type EdgeTypeDirectionPlan =
  | Readonly<{ status: 'notFound'; sectionId: ProtocolSectionId }>
  | Readonly<{ status: 'referenced'; remaining: SectionReference[] }>
  | Readonly<{
      status: 'invalidShape';
      sectionId: ProtocolSectionId;
      issues: SectionIssue[];
    }>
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

/**
 * The stored edge type `stored` as the change leaves it: `properties` laid
 * over it, its attributes kept as stored and endpoint rules that `properties`
 * leaves out removed, then made directed or undirected. Making it undirected
 * merges the rules that then name the same pair of node types, keeping the
 * first.
 */
export function edgeTypeAfterDirectionChange(
  stored: SectionDoc,
  { directed, properties }: EdgeTypeDirectionChange,
): SectionDoc {
  const document = edgeTypeWithProperties(stored, properties);
  const { directed: _previous, ...rest } = document;
  const { endpointRules } = rest;
  // Rules that are not all shaped as rules are left for the shape check to
  // refuse, rather than dropped without a word.
  const merged =
    !directed &&
    Array.isArray(endpointRules) &&
    endpointRules.every(isEndpointRule)
      ? { endpointRules: collapseUndirectedEndpointRules(endpointRules) }
      : {};
  return { ...rest, ...merged, ...(directed ? { directed: true } : {}) };
}

function edgeTypeWithProperties(
  stored: SectionDoc,
  properties: SectionDoc | undefined,
): SectionDoc {
  if (properties === undefined) return stored;
  const { endpointRules: _replaced, ...kept } = stored;
  const { variables: _notWritten, ...given } = properties;
  return { ...kept, ...given };
}

/**
 * Whether `stage` is a Family Pedigree that draws `edgeTypeId`. A family
 * tree's relationships have no direction, so such a type must stay
 * undirected. Read from a stage of any shape.
 */
export function pedigreeDrawsEdgeType(
  stage: unknown,
  edgeTypeId: string,
): boolean {
  return (
    isRecord(stage) &&
    stage.type === 'FamilyPedigree' &&
    isRecord(stage.edgeConfiguration) &&
    stage.edgeConfiguration.type === edgeTypeId
  );
}

/**
 * Whether making `edgeTypeId` undirected removes the focal role of the
 * One-to-Many census prompt `prompt`: only a directed edge type can carry one.
 */
export function promptLosesFocalRole(
  prompt: unknown,
  edgeTypeId: string,
): boolean {
  return (
    isRecord(prompt) &&
    prompt.createEdge === edgeTypeId &&
    prompt.focalRole !== undefined
  );
}

/**
 * Whether making `edgeTypeId` undirected removes a focal role from a prompt
 * of `stage`, a One-to-Many census. Read from a stage of any shape.
 */
export function stageLosesFocalRole(
  stage: unknown,
  edgeTypeId: string,
): boolean {
  return (
    isRecord(stage) &&
    stage.type === 'OneToManyDyadCensus' &&
    Array.isArray(stage.prompts) &&
    stage.prompts.some((prompt: unknown) =>
      promptLosesFocalRole(prompt, edgeTypeId),
    )
  );
}

/**
 * A One-to-Many census stage without the focal role on each prompt creating
 * `edgeTypeId`. `undefined` when no prompt carries one.
 */
function stageWithoutFocalRole(
  document: SectionDoc,
  edgeTypeId: string,
): SectionDoc | undefined {
  const { prompts } = document;
  if (!stageLosesFocalRole(document, edgeTypeId) || !Array.isArray(prompts)) {
    return undefined;
  }
  const nextPrompts = prompts.map((prompt: unknown) => {
    if (!isRecord(prompt) || !promptLosesFocalRole(prompt, edgeTypeId)) {
      return prompt;
    }
    const { focalRole: _focalRole, ...rest } = prompt;
    return rest;
  });
  return { ...document, prompts: nextPrompts };
}

/**
 * The sections that make the edge type `edgeTypeId` directed or undirected,
 * as one write.
 *
 * Making it undirected merges the rules that then name the same pair of node
 * types, keeping the first, and removes the focal role from the One-to-Many
 * census prompts that create it. A Family Pedigree's edge type is never
 * directed, so making one directed is refused with the stages that use it.
 * The edge type the change leaves is judged as a submitted section is.
 */
export function planEdgeTypeDirection(
  sections: Readonly<Record<string, SectionDoc>>,
  change: EdgeTypeDirectionChange,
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
      pedigreeDrawsEdgeType(document, edgeTypeId)
        ? [{ sectionId: id, path: ['edgeConfiguration', 'type'] }]
        : [],
    );
    if (remaining.length > 0) return { status: 'referenced', remaining };
  }
  const edgeType = edgeTypeAfterDirectionChange(edgeDocument, change);
  const issues = sectionShapeIssues(edgeSection, edgeType);
  if (issues.length > 0) {
    return { status: 'invalidShape', sectionId: edgeSection, issues };
  }
  const stageWrites = directed
    ? []
    : stages.flatMap(([id, document]) => {
        const next = stageWithoutFocalRole(document, edgeTypeId);
        return next === undefined ? [] : [[id, next] as const];
      });
  return {
    status: 'ok',
    writes: [[edgeSection, edgeType], ...stageWrites],
  };
}
