import type {
  LocaleTag,
  ValuesCodebook,
  ValuesOwner,
  ValuesVariable,
} from '@codaco/protocol-validation';
import {
  dynamicValueNameFor,
  findAttributeCandidates,
  networkReadThrough,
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
} from './entityText.ts';
import { conditionMet } from './logicInputs.ts';
import type { NetworkIndex } from './networkIndex.ts';
import { ownerInRole, sourcesOfOwner } from './owners.ts';
import type {
  AttributeReading,
  InterviewValues,
  LogicSources,
} from './sources.ts';
import type { ValueCache } from './valueCache.ts';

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
   * The ids of the encrypted attributes whose answers it shows but whose
   * plaintext it does not have yet: it shows `encryptedValue` in their place.
   */
  waitingFor: readonly string[];
}>;

const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });

/** What the definitions of a node's type are read from, on that node. */
type NodeReads = Readonly<{
  node: NodeLabelInput;
  codebook: ValuesCodebook | undefined;
  networkIndex?: NetworkIndex | undefined;
  connectivity?: ConnectivityIndex | undefined;
  nodeNumber?: number | undefined;
  /** Today's date, as `YYYY-MM-DD`, for a definition that reads it. */
  today?: string | undefined;
  /** The interview's ID and the protocol's name, for a definition that reads them. */
  interviewValues?: InterviewValues | undefined;
  values?: ValueCache | undefined;
}>;

/** The sources in which `node` alone is on screen, in the role `node`. */
const nodeSources = ({
  node,
  codebook,
  networkIndex,
  connectivity,
  nodeNumber,
  today,
  interviewValues,
  values,
}: NodeReads): LogicSources => {
  const id = node[entityPrimaryKeyProperty];
  return {
    attributes: { node: node[entityAttributesProperty] },
    entityIds: id === undefined ? {} : { node: id },
    types: { node: node.type },
    codebook,
    networkIndex,
    connectivity,
    today,
    interviewValues,
    values,
    nodeNumbers: nodeNumber === undefined ? {} : { node: nodeNumber },
  };
};

/**
 * The node's Label, in `locale`: its type's Label (`codebook.node[type]
 * .label`, read by `nodeLabelDefinition`), which is the type's own text; a
 * type without a Label shows nothing. Its conditional text is resolved on the
 * node, as any text's is. The Label is one line of plain text, its spaces
 * closed up; one that comes out blank shows nothing, so `text` is empty.
 *
 * `networkIndex` gives Node number and Number of nodes, `connectivity` the edges
 * that rules ask about and Number of edges counts, `nodeNumber` the number of a
 * node that is not in the network yet, and `readAttribute` how an attribute that
 * may be encrypted is read. `values` keeps the values of the dynamic attributes
 * that it shows, for a caller that reads many Labels of one network (see
 * `ValueCache`). A Label never knows whether its node is the participant:
 * protocol validation refuses the rule "is the participant" in every codebook
 * entity type's conditions, so no Label or dynamic attribute uses it.
 */
export const evaluateNodeLabel = ({
  locale,
  formatters,
  readAttribute,
  wordsOf,
  ...reads
}: NodeReads &
  Readonly<{
    codebook: ValuesCodebook;
    locale: LocaleTag;
    formatters: DynamicValueFormatters;
    readAttribute?: (role: 'node', variableId: string) => AttributeReading;
    /**
     * The Label's resolved parts written as one line of plain text. Without
     * it, the Label's words, values and all (the parts' `text`). A reader that
     * shows the Label in a sentence of its own language gives one that sets
     * each value apart, such as the interview's bidi isolation.
     */
    wordsOf?: (parts: readonly DynamicTextPart[]) => string;
  }>): NodeLabelReading => {
  const sources: LogicSources = {
    ...nodeSources(reads),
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
      ...new Set(encrypted?.waitingFor.map(({ variableId }) => variableId)),
    ],
  };
};

/** What reading a node type's Label takes besides a node's own answers. */
export type LabelPlan = Readonly<{
  /**
   * The node type's own conditions that it reads, directly or through the
   * dynamic attributes and functions that it shows.
   */
  conditions: readonly string[];
  /**
   * The node types whose number of nodes it reads, through any owner: a
   * function of the node type, or a dynamic attribute of the interview or of an
   * edge type.
   */
  countedTypes: readonly string[];
  /**
   * The edge types whose number of edges it reads of a node, each once.
   * Undefined stands for the edges of every type.
   */
  countedEdgeTypes: readonly (string | undefined)[];
  /** Whether a condition or a function that it reads asks about edges. */
  readsEdges: boolean;
  /**
   * Whether it reads a node's position among the nodes of its type, through
   * Node number (as the starting Label does).
   */
  readsNodeOrder: boolean;
}>;

const READS_NOTHING: LabelPlan = {
  conditions: [],
  countedTypes: [],
  countedEdgeTypes: [],
  readsEdges: false,
  readsNodeOrder: false,
};

const plans = new WeakMap<ValuesCodebook, Map<string, LabelPlan>>();

const planOf = (codebook: ValuesCodebook, type: string): LabelPlan => {
  const own = readOwnProperty(codebook.node, type)?.conditions;
  const reads = textReads(
    [
      {
        name: NODE_LABEL,
        place: { kind: 'codebook', entity: 'node', type },
      },
    ],
    codebook,
  );
  const { edges, nodeOrder, countedTypes, countedEdgeTypes } =
    networkReadThrough(reads);
  return {
    conditions: reads.flatMap(({ parsed, conditions }) =>
      parsed.kind === 'condition' &&
      conditions === own &&
      Object.hasOwn(conditions, parsed.conditionId)
        ? [parsed.conditionId]
        : [],
    ),
    countedTypes,
    countedEdgeTypes,
    readsEdges: edges,
    readsNodeOrder: nodeOrder,
  };
};

/**
 * What reading the Label of a node of `type` takes (`LabelPlan`), worked out
 * once for each node type of a codebook and kept. It needs the whole codebook,
 * because a Label reads the dynamic attributes of the interview, and its
 * conditions can compare those of an edge type.
 */
export const labelPlan = (
  codebook: ValuesCodebook | undefined,
  type: string,
): LabelPlan => {
  if (codebook === undefined) return READS_NOTHING;
  let known = plans.get(codebook);
  if (known === undefined) {
    known = new Map();
    plans.set(codebook, known);
  }
  let plan = known.get(type);
  if (plan === undefined) {
    plan = planOf(codebook, type);
    known.set(type, plan);
  }
  return plan;
};

/**
 * Whether each condition that the Label of `node` reads (`LabelPlan`'s
 * `conditions`, in the same order) is met on the node, read as every definition
 * of its type is (`sourcesOfOwner`). It needs no plaintext, because conditions
 * ask only whether an encrypted attribute has an answer.
 */
export const labelConditionsMet = (reads: NodeReads): readonly boolean[] => {
  const sources = nodeSources(reads);
  const owner = ownerInRole('node', sources);
  if (owner === undefined) return [];
  const own = sourcesOfOwner(owner, 'node', sources);
  return labelPlan(reads.codebook, reads.node.type).conditions.map(
    (conditionId) => conditionMet(conditionId, own) === true,
  );
};

/** The key under which `attributesLabelMayShow` gives a node type to `textReads`. */
const LABELLED_TYPE = 'labelled';

/**
 * The attributes, among `variables` (the node type's), whose answers
 * `definition`'s Label may show: those its text names in any language,
 * directly, through the dynamic attributes and functions that it shows, and
 * through every value that those functions' parameters read; for Find
 * attribute, every text attribute that it finds (`findAttributeCandidates`). For the
 * starting Label, the text attributes that Find attribute (name) and Find
 * attribute (label) can return. Each once, in order. The interview's dynamic
 * attributes read no attributes.
 */
export const attributesLabelMayShow = (
  definition: ValuesOwner,
  variables: Readonly<Record<string, ValuesVariable>>,
): readonly string[] => {
  const reads = textReads(
    [
      {
        name: NODE_LABEL,
        place: { kind: 'codebook', entity: 'node', type: LABELLED_TYPE },
      },
    ],
    { node: { [LABELLED_TYPE]: definition } },
  );
  const shown = new Set<string>();
  for (const { parsed, functions } of reads) {
    if (parsed.kind === 'attribute' && parsed.role === 'node') {
      if (Object.hasOwn(variables, parsed.variableId)) {
        shown.add(parsed.variableId);
      }
      continue;
    }
    if (parsed.kind !== 'function') continue;
    const use = readOwnProperty(functions, parsed.id);
    if (use?.function !== 'findAttribute' || use.about !== 'node') continue;
    for (const id of findAttributeCandidates(use.search, variables)) {
      shown.add(id);
    }
  }
  return [...shown];
};
