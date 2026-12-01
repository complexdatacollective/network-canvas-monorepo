import {
  type Codebook,
  codebookDefinitionsOf,
  type Conditions,
  defaultNodeLabelValueNames,
  dynamicValueNameFor,
  findAttributeCandidates,
  functionInputName,
  type Functions,
  type Label,
  type LocaleTag,
  nodeLabelDefinition,
  parseDynamicValueName,
  valueNamesReadThrough,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  readOwnProperty,
} from '@codaco/shared-consts';

import { conditionReads } from './conditions.ts';
import type { ConnectivityIndex } from './connectivity.ts';
import {
  type DynamicValueFormatters,
  encryptionOf,
  labelPartOf,
  type TextSources,
} from './entityText.ts';
import { functionReads } from './functions.ts';
import type { NetworkIndex } from './networkIndex.ts';
import type { AttributeReading } from './sources.ts';

/** What of a node type its Label is read from. */
type LabelOwner = Readonly<{
  label?: Label | undefined;
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
  dynamicAttributes?: unknown;
  variables?: Readonly<Record<string, Variable>> | undefined;
}>;

/**
 * A node, as its Label reads it: its type and answers and, once it is in the
 * network, its id. A roster item that has not been added yet has no id.
 */
export type NodeLabelInput = Readonly<{
  type: string;
  [entityAttributesProperty]: Readonly<Record<string, unknown>>;
  [entityPrimaryKeyProperty]?: string;
}>;

/** A node's Label, as it is shown. */
export type NodeLabelReading = Readonly<{
  /** The Label as one line of plain text; empty where it comes out blank. */
  text: string;
  /** Whether it shows the answer of an encrypted attribute. */
  showsEncrypted: boolean;
  /**
   * The encrypted attributes whose answers it shows but whose plaintext it
   * does not have yet: it shows `encryptedValue` in their place.
   */
  waitingFor: readonly Readonly<{ variableId: string }>[];
}>;

const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });

/**
 * The node's Label, in `locale`: its type's Label (`codebook.node[type]
 * .label`, read by `nodeLabelDefinition`), which is the type's own text or
 * the default Label (`formatters.defaultNodeLabel`); a type without a Label
 * has the default. Its inline logic is resolved on the node, as any text's
 * is. The Label is one line of plain text, its spaces closed up; one that
 * comes out blank shows nothing, so `text` is empty.
 *
 * `network` gives Node number and Number of nodes, `connectivity` the edges
 * that rules ask about, `nodeNumber` the number of a node that is not in the
 * network yet, `participant` whether the node is the participant (unknown,
 * the rule "is the participant" is false of it), and `readAttribute` how an
 * attribute that may be encrypted is read.
 */
export const evaluateNodeLabel = ({
  node,
  codebook,
  locale,
  formatters,
  network,
  connectivity,
  readAttribute,
  nodeNumber,
  participant,
  now,
}: Readonly<{
  node: NodeLabelInput;
  codebook: Codebook;
  locale: LocaleTag;
  formatters: DynamicValueFormatters;
  network?: NetworkIndex;
  connectivity?: ConnectivityIndex;
  readAttribute?: (role: 'node', variableId: string) => AttributeReading;
  nodeNumber?: number;
  participant?: boolean;
  /** Today's date, for a Label that shows it. */
  now?: Date;
}>): NodeLabelReading => {
  const id = node[entityPrimaryKeyProperty];
  const sources: TextSources = {
    attributes: { node: node[entityAttributesProperty] },
    entityIds: id === undefined ? {} : { node: id },
    nodeType: node.type,
    types: { node: node.type },
    codebook,
    network,
    connectivity,
    intrinsics: now === undefined ? {} : { now },
    nodeNumbers: nodeNumber === undefined ? {} : { node: nodeNumber },
    participants: participant === undefined ? {} : { node: participant },
    ...(readAttribute !== undefined && {
      readAttribute: (role, variableId) =>
        role === 'node'
          ? readAttribute(role, variableId)
          : { kind: 'value', value: undefined },
    }),
  };
  const part = labelPartOf('node', locale, sources, formatters);
  if (part === undefined) {
    return { text: '', showsEncrypted: false, waitingFor: [] };
  }
  const encrypted = encryptionOf(part.parts);
  return {
    text: part.text.replace(/\s+/g, ' ').trim(),
    showsEncrypted: encrypted !== undefined,
    waitingFor: (encrypted?.waitingFor ?? []).map((variableId) => ({
      variableId,
    })),
  };
};

/**
 * What a node type's Label reads (`nodeLabelDefinition`): the value names
 * that its text reads in any language, directly, through the dynamic
 * attributes it shows and through the parameters of the functions it shows
 * (`valueNamesReadThrough`), and the conditions and functions that those
 * names are read with. The default Label reads only its fixed definitions
 * (`defaultNodeLabelValueNames`).
 */
const labelReads = (
  definition: LabelOwner,
): Readonly<{
  names: readonly string[];
  conditions: Conditions;
  functions: Functions;
}> => {
  const label = nodeLabelDefinition(definition);
  const { conditions, functions } = label;
  return {
    names:
      label.kind === 'default'
        ? defaultNodeLabelValueNames()
        : valueNamesReadThrough(
            [NODE_LABEL],
            codebookDefinitionsOf(definition),
            { self: 'node', functions },
          ),
    conditions,
    functions,
  };
};

/**
 * The ids of the functions that `functionIds` name, with those whose results
 * they take, each once, in order.
 */
const withInputFunctions = (
  functionIds: readonly string[],
  functions: Functions,
): string[] => {
  const found: string[] = [];
  const pending = [...functionIds];
  while (pending.length > 0) {
    const id = pending.shift();
    if (id === undefined || found.includes(id)) continue;
    found.push(id);
    const use = readOwnProperty(functions, id);
    const input = use === undefined ? undefined : functionInputName(use);
    const parsed =
      input === undefined ? undefined : parseDynamicValueName(input);
    if (parsed?.kind === 'function') pending.push(parsed.id);
  }
  return found;
};

/** What reading a node type's Label takes besides a node's own answers. */
export type LabelPlan = Readonly<{
  /**
   * The conditions it reads, directly or through the dynamic attributes and
   * functions it shows.
   */
  conditions: readonly string[];
  /**
   * The functions it reads: those it shows, those its conditions' rules
   * compare, and those whose results they take.
   */
  functions: readonly string[];
  /** Whether a condition it reads asks about edges. */
  readsEdges: boolean;
  /**
   * Whether it reads a node's position among the nodes of its type, through
   * Node number (as the default Label does).
   */
  readsNodeOrder: boolean;
  /** Whether it reads how many nodes of a type there are. */
  readsCounts: boolean;
  /** The attributes whose answers it may show (`attributesLabelMayShow`). */
  attributes: readonly string[];
}>;

const plans = new WeakMap<object, LabelPlan>();

/**
 * What reading `definition`'s Label takes (`LabelPlan`), worked out once
 * for a node type and kept. A type without a Label reads as the default
 * Label does.
 */
export const labelPlan = (definition: LabelOwner): LabelPlan => {
  const known = plans.get(definition);
  if (known !== undefined) return known;

  const { names, conditions, functions } = labelReads(definition);
  const conditionIds: string[] = [];
  const shownFunctionIds: string[] = [];
  for (const name of names) {
    const parsed = parseDynamicValueName(name);
    if (parsed?.kind === 'condition') conditionIds.push(parsed.conditionId);
    if (parsed?.kind === 'function') shownFunctionIds.push(parsed.id);
  }
  let readsEdges = false;
  const ruleFunctionIds: string[] = [];
  for (const conditionId of conditionIds) {
    const condition = readOwnProperty(conditions, conditionId);
    if (condition === undefined) continue;
    if (conditionReads(condition, functions).edges) readsEdges = true;
    for (const rule of condition.rules) {
      if (rule.type === 'function') ruleFunctionIds.push(rule.options.function);
    }
  }
  const functionIds = withInputFunctions(
    [...shownFunctionIds, ...ruleFunctionIds],
    functions,
  );
  let readsNodeOrder = false;
  let readsCounts = false;
  for (const id of functionIds) {
    const reads = functionReads(id, functions);
    readsNodeOrder ||= reads.nodeOrder;
    readsCounts ||= reads.counts;
  }

  const plan: LabelPlan = {
    conditions: conditionIds,
    functions: functionIds,
    readsEdges,
    readsNodeOrder,
    readsCounts,
    attributes: attributesLabelMayShow(definition, definition.variables ?? {}),
  };
  plans.set(definition, plan);
  return plan;
};

/**
 * The attributes, among `variables` (the node type's), whose answers
 * `definition`'s Label may show: those its text names in any language,
 * directly, through the dynamic attributes and functions it shows, and
 * through the functions whose results those take; for Find attribute, every
 * text attribute it may find (`findAttributeCandidates`). For the default
 * Label, the text attributes that Find attribute (name) and Find attribute
 * (label) can return. Each once, in order.
 */
export const attributesLabelMayShow = (
  definition: LabelOwner,
  variables: Readonly<Record<string, Variable>>,
): readonly string[] => {
  const { names, functions } = labelReads(definition);
  const shown = new Set<string>();
  for (const name of names) {
    const parsed = parseDynamicValueName(name);
    if (parsed?.kind === 'attribute' && parsed.role === 'node') {
      if (Object.hasOwn(variables, parsed.variableId)) {
        shown.add(parsed.variableId);
      }
      continue;
    }
    if (parsed?.kind !== 'function') continue;
    const use = readOwnProperty(functions, parsed.id);
    if (use?.function !== 'findAttribute' || use.about !== 'node') continue;
    for (const id of findAttributeCandidates(use.search, variables)) {
      shown.add(id);
    }
  }
  return [...shown];
};
