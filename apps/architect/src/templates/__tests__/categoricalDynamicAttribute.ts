import { testId } from '@codaco/protocol-builder/testing/testId';
import type { InterviewDefinition } from '@codaco/protocol-validation';

type DynamicAttribute = NonNullable<
  InterviewDefinition['dynamicAttributes']
>[string];
type Option = Extract<
  DynamicAttribute,
  { type: 'categorical' }
>['options'][number];
type Condition = NonNullable<InterviewDefinition['conditions']>[string];

/**
 * What the owner of a dynamic attribute of type Categorical declares: the
 * attribute, and the condition that decides its value. Its value is the first
 * of `options` when `rule` is met, and the last one otherwise.
 */
export const categoricalDynamicAttribute = ({
  id,
  name,
  options,
  rule,
  about,
}: Readonly<{
  id: string;
  name: string;
  options: readonly [Option, ...Option[], Option];
  rule: Condition['rules'][number];
  about?: Condition['about'];
}>): Required<
  Pick<InterviewDefinition, 'dynamicAttributes' | 'conditions'>
> => {
  const conditionId = testId(`condition of ${id}`);
  const last = options.at(-1) ?? options[0];
  return {
    dynamicAttributes: {
      [id]: {
        name,
        type: 'categorical',
        options: [...options],
        value: {
          cases: [
            { conditionId, when: 'met', value: { option: options[0].id } },
          ],
          otherwise: { option: last.id },
        },
      },
    },
    conditions: {
      [conditionId]: {
        ...(about === undefined ? {} : { about }),
        rules: [rule],
      },
    },
  };
};

/**
 * As `categoricalDynamicAttribute`, for the interview, whose rules can compare
 * only its other dynamic attributes and the results of functions. Its value is
 * the first of `options` when there are more than two nodes of `nodeType`.
 */
export const interviewCategoricalAttribute = ({
  nodeType,
  ...attribute
}: Omit<Parameters<typeof categoricalDynamicAttribute>[0], 'rule' | 'about'> &
  Readonly<{ nodeType: string }>) => {
  const functionId = testId(`function of ${attribute.id}`);
  return {
    ...categoricalDynamicAttribute({
      ...attribute,
      rule: {
        id: testId(`rule of ${attribute.id}`),
        type: 'function',
        options: {
          function: functionId,
          operator: 'GREATER_THAN',
          value: 2,
        },
      },
    }),
    functions: {
      [functionId]: { function: 'numberOfNodes', nodeType },
    },
  } satisfies InterviewDefinition;
};
