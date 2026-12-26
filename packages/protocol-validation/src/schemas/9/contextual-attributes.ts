import type { VariableType } from './variables/types.ts';

// Contextual attributes: values that Network Canvas knows about a node or about
// the interview. This is a leaf module, so that the names of values
// (`dynamic-value-names.ts`), the schema, the interview and the editors can all
// read it.

/** What Network Canvas knows of one contextual attribute. */
export type ContextualAttributeDefinition = Readonly<{
  /** English name, for problems and as the default of the localized name. */
  name: string;
  /** The value, in the middle of a sentence; that of a node is "… of <node>". */
  description: string;
  about: 'node' | 'interview';
  type: Extract<VariableType, 'text' | 'number' | 'datetime' | 'categorical'>;
  /** Whether a host may not supply it, so that it can be missing. */
  optional: boolean;
  /** Whether an export can work out the value that the interview had. */
  recorded: boolean;
  /**
   * For one about a node, the word that follows the role in its name in text
   * (`node_type`). One about the interview is named by its key.
   */
  nameWord?: string;
  /** Whether only a sort rule can use it. It then has no name in text. */
  sortOnly?: true;
  /** Whether a row of a data file has it, as a node does. */
  inDataFile?: true;
}>;

/**
 * Every contextual attribute. A contextual attribute has a type and takes no
 * parameters, which is what tells it from a function. It is not in the codebook,
 * and nothing can be recorded in it.
 * - `nodeType`: the codebook node type of a node, by its id. It is exactly one
 *   value, never a list;
 * - `existingOrder`: the position of a node among all the nodes of the network,
 *   in the order in which they were added, or of a row in its data file;
 * - `nodeNumber`: the position of a node among the nodes of its type, in the
 *   order in which they were added (1, 2, 3…);
 * - `interviewId`, `protocolName`: the interview's ID and the protocol's name;
 * - `interviewLanguage`: the language of the interview, by its locale tag. It is
 *   exactly one value. It can change during the interview, and is not saved with
 *   it;
 * - `today`: today's date.
 *
 * The values that only one piece of built-in wording can show are contextual
 * attributes too. They are defined in `contextual-values.ts`.
 */
export const CONTEXTUAL_ATTRIBUTES = {
  nodeType: {
    name: 'Node type',
    description: 'the node type',
    about: 'node',
    type: 'categorical',
    optional: false,
    recorded: true,
    nameWord: 'type',
  },
  existingOrder: {
    name: 'Existing order',
    description: 'the existing order',
    about: 'node',
    type: 'number',
    optional: false,
    recorded: true,
    sortOnly: true,
    inDataFile: true,
  },
  nodeNumber: {
    name: 'Node number',
    description: 'the node number',
    about: 'node',
    type: 'number',
    optional: false,
    recorded: true,
    nameWord: 'number',
  },
  interviewId: {
    name: 'Interview ID',
    description: 'the interview’s ID',
    about: 'interview',
    type: 'text',
    optional: true,
    recorded: true,
  },
  protocolName: {
    name: 'Protocol name',
    description: 'the protocol’s name',
    about: 'interview',
    type: 'text',
    optional: true,
    recorded: true,
  },
  interviewLanguage: {
    name: 'Interview language',
    description: 'the interview’s language',
    about: 'interview',
    type: 'categorical',
    optional: true,
    recorded: false,
  },
  today: {
    name: 'Today’s date',
    description: 'today’s date',
    about: 'interview',
    type: 'datetime',
    optional: false,
    recorded: true,
  },
} as const satisfies Readonly<Record<string, ContextualAttributeDefinition>>;

type Definitions = typeof CONTEXTUAL_ATTRIBUTES;

export type ContextualAttribute = keyof Definitions;

/** The contextual attributes of the interview, each named in text by its key. */
export type InterviewContextualAttribute = {
  [K in ContextualAttribute]: Definitions[K]['about'] extends 'interview'
    ? K
    : never;
}[ContextualAttribute];

/** The contextual attributes of a node that have a name in text. */
export type NodeContextualAttribute = {
  [K in ContextualAttribute]: Definitions[K] extends { nameWord: string }
    ? K
    : never;
}[ContextualAttribute];

/** Every contextual attribute, in the order in which lists show them. */
export const CONTEXTUAL_ATTRIBUTE_KEYS: readonly ContextualAttribute[] =
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys of a const object are exactly ContextualAttribute, which is defined as keyof it
  Object.keys(CONTEXTUAL_ATTRIBUTES) as ContextualAttribute[];

/** The definition of a contextual attribute, with the fields that it may lack. */
export const contextualAttributeDefinition = (
  attribute: ContextualAttribute,
): ContextualAttributeDefinition => CONTEXTUAL_ATTRIBUTES[attribute];

export const isContextualAttribute = (
  value: unknown,
): value is ContextualAttribute =>
  CONTEXTUAL_ATTRIBUTE_KEYS.some((attribute) => attribute === value);

export const isInterviewContextualAttribute = (
  value: unknown,
): value is InterviewContextualAttribute =>
  isContextualAttribute(value) &&
  CONTEXTUAL_ATTRIBUTES[value].about === 'interview';

/** The contextual attribute of a node that `word` names after a role, if any. */
export const nodeContextualAttributeNamed = (
  word: string,
): NodeContextualAttribute | undefined =>
  CONTEXTUAL_ATTRIBUTE_KEYS.find(
    (attribute): attribute is NodeContextualAttribute =>
      contextualAttributeDefinition(attribute).nameWord === word,
  );

/**
 * Why a contextual attribute cannot be used in a place:
 * - `sortOnly`, only a sort rule can use it;
 * - `aboutNode`, it is about a node, and the place is not about one node;
 * - `sameForAll`, it is about the interview, so it is the same for everything
 *   that the place compares;
 * - `typeIsKnown`, the node type is already known there: a rule about a node
 *   names it, or every node there is of one type;
 * - `notInDataFile`, a data file does not contain it;
 * - `notRecorded`, an export cannot work it out.
 */
export type ContextualAttributeRefusal =
  | 'sortOnly'
  | 'aboutNode'
  | 'sameForAll'
  | 'typeIsKnown'
  | 'notInDataFile'
  | 'notRecorded';

/** The refusals that the definitions of the codebook can meet. */
type DefinitionContextualRefusal = Exclude<
  ContextualAttributeRefusal,
  'sameForAll' | 'notInDataFile'
>;

/** Each refusal of `definitionContextualRefusal`, as the end of a sentence. */
export const DEFINITION_REFUSAL_REASONS: Readonly<
  Record<DefinitionContextualRefusal, string>
> = {
  sortOnly: 'because only a sort rule can use it',
  aboutNode: 'because it is a value of a node',
  typeIsKnown: 'because it is the same for every node of a node type',
  notRecorded:
    'because it can change during the interview and is not saved with it',
};

/**
 * Why the definitions of a codebook owner (the dynamic attributes of a node
 * type, an edge type, the ego or the interview, the functions that they use, and
 * the Label of a node type) cannot read a contextual attribute, or undefined when
 * they can. They read only what an export can work out again, and only of their
 * own entity.
 */
export const definitionContextualRefusal = (
  entity: 'node' | 'edge' | 'ego' | 'interview',
  attribute: ContextualAttribute,
): DefinitionContextualRefusal | undefined => {
  const { about, recorded, sortOnly } =
    contextualAttributeDefinition(attribute);
  if (sortOnly === true) return 'sortOnly';
  if (!recorded) return 'notRecorded';
  if (about === 'interview') return undefined;
  if (entity !== 'node') return 'aboutNode';
  return attribute === 'nodeType' ? 'typeIsKnown' : undefined;
};

/**
 * The contextual attributes that the definitions of a codebook owner can read
 * (`definitionContextualRefusal`).
 */
export const definitionContextualAttributes = (
  entity: 'node' | 'edge' | 'ego' | 'interview',
): ReadonlySet<ContextualAttribute> =>
  new Set(
    CONTEXTUAL_ATTRIBUTE_KEYS.filter(
      (attribute) =>
        definitionContextualRefusal(entity, attribute) === undefined,
    ),
  );
