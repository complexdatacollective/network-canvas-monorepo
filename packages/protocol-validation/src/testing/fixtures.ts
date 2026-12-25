/**
 * Builders for tests of protocols, published to the workspace only (the
 * package's source `exports`, not its npm `publishConfig`): every package's
 * tests build their fixtures with these, so that no test writes the grammar
 * of a protocol by hand.
 */

import { fieldBlockMarkdown } from '../localization/fieldBlock.ts';
import type { NodeDefinition } from '../schemas/9/codebook/definitions.ts';
import type { SkipLogic } from '../schemas/9/common/skipLogic.ts';
import { withDefaultNodeLabel } from '../schemas/9/default-node-label.ts';
import {
  type AttributeDynamicValueRole,
  dynamicValueNameFor,
} from '../schemas/9/dynamic-value-names.ts';
import type { Functions } from '../schemas/9/functions.ts';
import { createProtocolObjectId } from '../schemas/9/protocol-object-id.ts';

export { withDefaultNodeLabel } from '../schemas/9/default-node-label.ts';

/** The name by which text and functions read an attribute of `role`. */
export const attributeName = (
  role: AttributeDynamicValueRole,
  variableId: string,
) => dynamicValueNameFor({ kind: 'attribute', role, variableId });

/** The name of a dynamic attribute of `role`. */
export const dynamicAttributeName = (
  role: AttributeDynamicValueRole,
  id: string,
) => dynamicValueNameFor({ kind: 'dynamicAttribute', role, id });

/** The name of a dynamic attribute of the interview. */
export const interviewDynamicAttributeName = (id: string) =>
  dynamicValueNameFor({ kind: 'interviewDynamicAttribute', id });

/** The name of a use of a function. */
export const functionName = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });

/** The name of a condition. */
export const conditionName = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

/** The id of a field, read leniently: a field without one is not placed. */
const fieldIdOf = (field: object): string | undefined => {
  const id: unknown = Reflect.get(field, 'id');
  return typeof id === 'string' ? id : undefined;
};

/**
 * A form for a test: its `fields`, and a document in `locale` that places
 * each field that has an id, in order, after `before` (markdown, such as a
 * heading and a paragraph) and with nothing else.
 */
export const formOf = <Field extends object>(
  fields: readonly Field[],
  {
    before,
    locale = 'en',
  }: Readonly<{ before?: string; locale?: string }> = {},
) => ({
  content: {
    [locale]: [
      ...(before === undefined ? [] : [before]),
      ...fields.flatMap((field) => {
        const id = fieldIdOf(field);
        return id === undefined ? [] : [fieldBlockMarkdown(id)];
      }),
    ].join('\n\n'),
  },
  fields: [...fields],
});

/**
 * A node type for a test: `partial` over a type called "Person", drawn as a
 * circle in the first node colour, with the starting Label in English
 * (`withDefaultNodeLabel`).
 */
export const nodeTypeFixture = (
  // The fixture's Label is always the starting Label; a test that needs
  // another writes it over the fixture.
  partial: Partial<Omit<NodeDefinition, 'label'>> = {},
): NodeDefinition =>
  withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    ...partial,
  });

/**
 * The functions and the skip logic of a stage that only participants who are 18
 * or older see: it is skipped while fewer than 18 years have passed since the
 * date that the ego has in the attribute `born`.
 */
export const adultsOnly = (
  born: string,
): Readonly<{ functions: Functions; skipLogic: SkipLogic }> => {
  const years = createProtocolObjectId();
  return {
    functions: {
      [years]: {
        function: 'yearsSince',
        date: {
          value: attributeName('ego', born),
        },
      },
    },
    skipLogic: {
      action: 'SKIP',
      filter: {
        rules: [
          {
            type: 'function',
            id: createProtocolObjectId(),
            options: { function: years, operator: 'LESS_THAN', value: 18 },
          },
        ],
      },
    },
  };
};
