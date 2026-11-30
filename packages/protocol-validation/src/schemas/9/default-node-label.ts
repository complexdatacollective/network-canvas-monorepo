import type { Conditions } from './conditions.ts';
import type { Label } from './dynamic-attributes.ts';
import { dynamicValueNameFor } from './dynamic-value-names.ts';
import type { Functions } from './functions.ts';

/**
 * The Label that every node type starts with, written when the type is
 * created and by the 8→9 migration:
 *
 * > If Find attribute (name) has an answer, show it; if Find attribute
 * > (label) has an answer, show it; otherwise `Node {Node number}`.
 *
 * It names no attribute, so it never needs updating as attributes are
 * created, renamed or deleted. "Node {number}" is Network Canvas's wording
 * (`nodeNumberLabel`), supplied in every language it supplies.
 *
 * Its two functions, two conditions and their rules have fixed ids, so every
 * default Label is the same: condition and function ids need be unique only
 * within their owner, as `freshenProtocolFragmentIds` treats them. Every
 * creator of a node type writes it with `withDefaultNodeLabel`, and never
 * spells it out.
 */

const FIND_NAME_FUNCTION = '5ead36f2-d87a-4c92-8a4b-4f3ddd9ba7a9';
const FIND_LABEL_FUNCTION = '1fdce1b9-755c-4e44-8766-5fdab4358d52';
const NAME_CONDITION = '2f8fb62e-c5d3-4d41-9a63-81824f89a0c6';
const LABEL_CONDITION = 'b27f13a1-9d95-439c-b264-496862833946';
const NAME_RULE = 'b0ee20b4-aecc-4ef7-a29b-7d74015764cf';
const LABEL_RULE = '7a177bee-d650-4c2b-a359-0d49c4da18b7';

/** The default Label, and the conditions and functions that it reads. */
export type DefaultNodeLabelParts = Readonly<{
  label: Label;
  conditions: Conditions;
  functions: Functions;
}>;

/** The version that shows the answer of a use of a function. */
const showFunction = (id: string) => ({
  everyLanguage: `{${dynamicValueNameFor({ kind: 'function', id })}}`,
});

/** The parts of the default Label, newly made each time. */
export const defaultNodeLabelParts = (): DefaultNodeLabelParts => ({
  label: {
    logic: 'conditions',
    cases: [
      {
        condition: NAME_CONDITION,
        when: 'met',
        wording: showFunction(FIND_NAME_FUNCTION),
      },
      {
        condition: LABEL_CONDITION,
        when: 'met',
        wording: showFunction(FIND_LABEL_FUNCTION),
      },
    ],
    otherwise: { interfaceText: 'nodeNumberLabel' },
  },
  conditions: {
    [NAME_CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'function',
          id: NAME_RULE,
          options: { function: FIND_NAME_FUNCTION, operator: 'EXISTS' },
        },
      ],
    },
    [LABEL_CONDITION]: {
      about: 'node',
      rules: [
        {
          type: 'function',
          id: LABEL_RULE,
          options: { function: FIND_LABEL_FUNCTION, operator: 'EXISTS' },
        },
      ],
    },
  },
  functions: {
    [FIND_NAME_FUNCTION]: {
      function: 'findAttribute',
      about: 'node',
      search: 'name',
    },
    [FIND_LABEL_FUNCTION]: {
      function: 'findAttribute',
      about: 'node',
      search: 'label',
    },
  },
});

/** What of a node type the default Label is written into. */
type NodeLabelOwner = Readonly<{
  label?: unknown;
  conditions?: Conditions;
  functions?: Functions;
}>;

/**
 * `definition` with the default Label, and with the conditions and functions
 * that it reads added to its own. Its other conditions and functions are
 * kept; those under the default's own ids are put back as the default has
 * them, so that a Label whose parts were edited becomes the default again.
 */
export const withDefaultNodeLabel = <D extends object>(
  definition: D & NodeLabelOwner,
): D & DefaultNodeLabelParts => {
  const parts = defaultNodeLabelParts();
  return {
    ...definition,
    label: parts.label,
    conditions: { ...definition.conditions, ...parts.conditions },
    functions: { ...definition.functions, ...parts.functions },
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether two values of a protocol (JSON) are the same. */
const isSameValue = (left: unknown, right: unknown): boolean => {
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => isSameValue(item, right[index]))
    );
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = Object.keys(left);
    return (
      keys.length === Object.keys(right).length &&
      keys.every(
        (key) =>
          Object.hasOwn(right, key) && isSameValue(left[key], right[key]),
      )
    );
  }
  return Object.is(left, right);
};

/** The entry `key` of the record `value`, read as an own property. */
const entryOf = (value: unknown, key: string): unknown =>
  isRecord(value) && Object.hasOwn(value, key) ? value[key] : undefined;

/**
 * Whether a node type's Label is the default Label, read leniently: the same
 * Label, with the same conditions and functions under the ids that it reads.
 * Its other conditions and functions are not read.
 */
export const isDefaultNodeLabel = (definition: unknown): boolean => {
  const parts = defaultNodeLabelParts();
  return (
    isSameValue(entryOf(definition, 'label'), parts.label) &&
    Object.entries(parts.conditions).every(([id, condition]) =>
      isSameValue(entryOf(entryOf(definition, 'conditions'), id), condition),
    ) &&
    Object.entries(parts.functions).every(([id, use]) =>
      isSameValue(entryOf(entryOf(definition, 'functions'), id), use),
    )
  );
};
