import type { Codebook } from '../schemas/9/codebook/codebook.ts';
import { getStageNodeTypes } from '../schemas/9/stage-capabilities.ts';
import type { Stage } from '../schemas/9/stages/index.ts';
import { collectEntityAttributeReferences } from './collectEntityAttributeReferences.ts';
import { valueAt } from './protocolObjectIdRewrite.ts';

type LayoutAccess = 'sets' | 'reads';

type StageLayoutUse = {
  layoutId: string;
  access: LayoutAccess;
  nodeTypes: readonly string[];
  stageId: string;
  presetId?: string;
};

type LayoutProtocol = {
  codebook: Pick<Codebook, 'layouts'>;
  stages: readonly Stage[];
};

type LayoutUsage = {
  setBy: StageLayoutUse[];
  readBy: StageLayoutUse[];
  nodeTypes: readonly string[];
};

/**
 * The layouts a stage names, and whether it sets each (participants or the
 * automatic layout place nodes in it) or only reads it (shows positions
 * another stage set). A Sociogram sets its layout when it lays nodes out
 * automatically or some prompt lets participants position nodes, and
 * otherwise reads it; a Network Composer always sets it; a Narrative preset
 * reads.
 */
export const getStageLayoutUses = (stage: Stage): StageLayoutUse[] => {
  const nodeTypes = getStageNodeTypes(stage);
  if (stage.type === 'Sociogram') {
    const sets =
      stage.behaviours?.automaticLayout === true ||
      stage.prompts.some((prompt) => prompt.allowPositioning !== false);
    return [
      {
        layoutId: stage.layout,
        access: sets ? 'sets' : 'reads',
        nodeTypes,
        stageId: stage.id,
      },
    ];
  }
  if (stage.type === 'NetworkComposer') {
    return [
      { layoutId: stage.layout, access: 'sets', nodeTypes, stageId: stage.id },
    ];
  }
  if (stage.type === 'Narrative') {
    return stage.presets.map((preset) => ({
      layoutId: preset.layout,
      access: 'reads',
      nodeTypes,
      stageId: stage.id,
      presetId: preset.id,
    }));
  }
  return [];
};

/**
 * Every layout of the codebook with the stage uses that set and read it, and
 * the node types that have it: the types of the stages that set it. Reading
 * a layout gives no type a position in it.
 */
export const getLayoutUsage = (
  protocol: LayoutProtocol,
): Record<string, LayoutUsage> => {
  const usage: Record<string, LayoutUsage> = {};
  const entryFor = (layoutId: string): LayoutUsage => {
    const existing = Object.hasOwn(usage, layoutId)
      ? usage[layoutId]
      : undefined;
    if (existing) return existing;
    const created: LayoutUsage = { setBy: [], readBy: [], nodeTypes: [] };
    usage[layoutId] = created;
    return created;
  };
  for (const layoutId of Object.keys(protocol.codebook.layouts ?? {})) {
    entryFor(layoutId);
  }
  for (const stage of protocol.stages) {
    for (const use of getStageLayoutUses(stage)) {
      const entry = entryFor(use.layoutId);
      if (use.access === 'reads') {
        entry.readBy.push(use);
        continue;
      }
      entry.setBy.push(use);
      entry.nodeTypes = [...new Set([...entry.nodeTypes, ...use.nodeTypes])];
    }
  }
  return usage;
};

/** The node types that a stage setting `layoutId` places. */
export const getNodeTypesWithLayout = (
  protocol: LayoutProtocol,
  layoutId: string,
): readonly string[] => {
  const usage = getLayoutUsage(protocol);
  return Object.hasOwn(usage, layoutId)
    ? (usage[layoutId]?.nodeTypes ?? [])
    : [];
};

/** The layouts that a stage setting them places `nodeType` in, in codebook order. */
export const getLayoutsOfNodeType = (
  protocol: LayoutProtocol,
  nodeType: string,
): readonly string[] =>
  Object.entries(getLayoutUsage(protocol))
    .filter(([, usage]) => usage.nodeTypes.includes(nodeType))
    .map(([layoutId]) => layoutId);

/**
 * Every use that reads a layout for node types that no stage sets it for,
 * with those types. Nodes of those types have a position there only if a
 * roster supplies it.
 */
export const findUnreachableLayoutReads = (
  protocol: LayoutProtocol,
): Array<{
  stageId: string;
  presetId?: string;
  layoutId: string;
  nodeTypes: readonly string[];
}> => {
  const usage = getLayoutUsage(protocol);
  return protocol.stages.flatMap((stage) =>
    getStageLayoutUses(stage).flatMap((use) => {
      if (use.access !== 'reads') return [];
      const placed = Object.hasOwn(usage, use.layoutId)
        ? (usage[use.layoutId]?.nodeTypes ?? [])
        : [];
      const nodeTypes = use.nodeTypes.filter((type) => !placed.includes(type));
      if (nodeTypes.length === 0) return [];
      return [
        {
          stageId: use.stageId,
          ...(use.presetId === undefined ? {} : { presetId: use.presetId }),
          layoutId: use.layoutId,
          nodeTypes,
        },
      ];
    }),
  );
};

/**
 * Whether the first prompt of the Sociogram `stageId` starts with nodes that
 * are not placed and cannot be placed: the stage is in Manual mode, its first
 * prompt does not let participants position nodes, and some node type of the
 * stage is placed in its layout by no earlier stage. A stage that only reads
 * the layout places nothing, and a stage that sets it places only its own
 * node types.
 */
export const firstPromptStartsWithUnplacedNodes = (
  protocol: LayoutProtocol,
  stageId: string,
): boolean => {
  const index = protocol.stages.findIndex(({ id }) => id === stageId);
  const stage = protocol.stages[index];
  if (
    stage?.type !== 'Sociogram' ||
    stage.behaviours?.automaticLayout === true ||
    stage.prompts[0]?.allowPositioning !== false
  ) {
    return false;
  }
  const placed = new Set(
    protocol.stages
      .slice(0, index)
      .flatMap(getStageLayoutUses)
      .filter((use) => use.access === 'sets' && use.layoutId === stage.layout)
      .flatMap((use) => use.nodeTypes),
  );
  return getStageNodeTypes(stage).some((type) => !placed.has(type));
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Every node rule of a stage (its filter, skip logic, panel filters and
 * conditions) whose attribute is `layoutId`, with the path of the rule's
 * attribute. A rule naming a layout is a use of it, as a rule naming a
 * variable is a use of the variable.
 */
export const findRulesNamingLayout = (
  protocol: unknown,
  layoutId: string,
): Array<{ stageId: string; path: (string | number)[] }> => {
  if (!isRecord(protocol) || !Array.isArray(protocol.stages)) return [];
  const stages: unknown[] = protocol.stages;
  return collectEntityAttributeReferences(protocol).flatMap((hit) => {
    const { path } = hit;
    if (
      hit.variableId !== layoutId ||
      hit.subject !== undefined ||
      path[0] !== 'stages' ||
      path.at(-1) !== 'attribute' ||
      path.at(-2) !== 'options'
    ) {
      return [];
    }
    const rule = valueAt(protocol, path.slice(0, -2));
    if (!isRecord(rule) || rule.type !== 'node') return [];
    const stage = stages[Number(path[1])];
    const stageId = isRecord(stage) ? stage.id : undefined;
    return typeof stageId === 'string' ? [{ stageId, path }] : [];
  });
};
