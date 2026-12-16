import type {
  Codebook,
  Conditions,
  Functions,
  Label,
  LocaleTag,
  TextRead,
  Variable,
} from '@codaco/protocol-validation';
import {
  dynamicValueNameFor,
  findAttributeCandidates,
  textReads,
} from '@codaco/protocol-validation/label-reading';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  readOwnProperty,
} from '@codaco/shared-consts';

import type { ConnectivityIndex } from './connectivity.ts';
import {
  type DynamicTextPart,
  type DynamicValueFormatters,
  encryptionOf,
  labelPartOf,
  type TextSources,
} from './entityText.ts';
import type { NetworkIndex } from './networkIndex.ts';
import type { AttributeReading } from './sources.ts';
import { networkReadThrough } from './textReads.ts';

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
 * network yet, and `readAttribute` how an attribute that may be encrypted is
 * read. A Label never knows whether its node is the participant: protocol
 * validation refuses the rule "is the participant" in every codebook
 * entity type's conditions, so no Label or dynamic attribute uses it.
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
  now,
  wordsOf,
}: Readonly<{
  node: NodeLabelInput;
  codebook: Codebook;
  locale: LocaleTag;
  formatters: DynamicValueFormatters;
  network?: NetworkIndex;
  connectivity?: ConnectivityIndex;
  readAttribute?: (role: 'node', variableId: string) => AttributeReading;
  nodeNumber?: number;
  /**
   * Today's date, for a Label that shows it: an instant, shown as the date
   * it is in the reader's time zone, or a calendar date (`2025-01-02`),
   * shown as that day wherever it is read.
   */
  now?: Date | string;
  /**
   * The Label's resolved parts written as one line of plain text. Without
   * it, the Label's words, values and all (the parts' `text`). A reader that
   * shows the Label in a sentence of its own language gives one that sets
   * each value apart, such as the interview's bidi isolation.
   */
  wordsOf?: (parts: readonly DynamicTextPart[]) => string;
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
    text: (wordsOf === undefined ? part.text : wordsOf(part.parts))
      .replace(/\s+/g, ' ')
      .trim(),
    showsEncrypted: encrypted !== undefined,
    // The Label reads one node, so its attributes are told apart by id.
    waitingFor: [
      ...new Set(
        (encrypted?.waitingFor ?? []).map(({ variableId }) => variableId),
      ),
    ].map((variableId) => ({ variableId })),
  };
};

/** The key under which `labelReads` gives a node type to `textReads`. */
const LABELLED_TYPE = 'labelled';

/**
 * Everything that a node type's Label reads (`textReads`): its own text, in
 * any language, or the default Label's fixed definitions, and everything
 * that those read in turn, each with the conditions and functions of the
 * definition that names it.
 */
const labelReads = (definition: LabelOwner): readonly TextRead[] =>
  textReads(
    [
      {
        name: NODE_LABEL,
        place: { kind: 'codebook', entity: 'node', type: LABELLED_TYPE },
      },
    ],
    { node: { [LABELLED_TYPE]: definition } },
  );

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
}>;

const plans = new WeakMap<object, LabelPlan>();

/**
 * What reading `definition`'s Label takes (`LabelPlan`), worked out once
 * for a node type and kept. A type without a Label reads as the default
 * Label does. Its conditions and functions are those of the Label
 * (`nodeLabelDefinition`): the node type's own, or the default Label's.
 */
export const labelPlan = (definition: LabelOwner): LabelPlan => {
  const known = plans.get(definition);
  if (known !== undefined) return known;

  const reads = labelReads(definition);
  const conditionIds: string[] = [];
  const functionIds: string[] = [];
  for (const { parsed, conditions, functions } of reads) {
    if (
      parsed.kind === 'condition' &&
      Object.hasOwn(conditions, parsed.conditionId)
    ) {
      conditionIds.push(parsed.conditionId);
    }
    if (parsed.kind === 'function' && Object.hasOwn(functions, parsed.id)) {
      functionIds.push(parsed.id);
    }
  }
  const { edges, nodeOrder, counts } = networkReadThrough(reads);
  const plan: LabelPlan = {
    conditions: conditionIds,
    functions: functionIds,
    readsEdges: edges,
    readsNodeOrder: nodeOrder,
    readsCounts: counts,
  };
  plans.set(definition, plan);
  return plan;
};

/**
 * The attributes, among `variables` (the node type's), whose answers
 * `definition`'s Label may show: those its text names in any language,
 * directly, through the dynamic attributes and functions it shows, and
 * through every value that those functions' parameters read; for Find
 * attribute, every text attribute it may find (`findAttributeCandidates`),
 * or every text attribute when its search is taken from an answer. For the default
 * Label, the text attributes that Find attribute (name) and Find attribute
 * (label) can return. Each once, in order.
 */
export const attributesLabelMayShow = (
  definition: LabelOwner,
  variables: Readonly<Record<string, Variable>>,
): readonly string[] => {
  const shown = new Set<string>();
  for (const { parsed, functions } of labelReads(definition)) {
    if (parsed.kind === 'attribute' && parsed.role === 'node') {
      if (Object.hasOwn(variables, parsed.variableId)) {
        shown.add(parsed.variableId);
      }
      continue;
    }
    if (parsed.kind !== 'function') continue;
    const use = readOwnProperty(functions, parsed.id);
    if (use?.function !== 'findAttribute' || use.about !== 'node') continue;
    const { search } = use;
    // A search taken from an answer may find any text attribute.
    const found =
      'value' in search
        ? Object.keys(variables).filter(
            (id) => readOwnProperty(variables, id)?.type === 'text',
          )
        : findAttributeCandidates(search, variables);
    for (const id of found) shown.add(id);
  }
  return [...shown];
};
