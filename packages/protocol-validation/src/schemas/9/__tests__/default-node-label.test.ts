import { describe, expect, it } from 'vitest';

import { testId } from '../../../__tests__/testIds.ts';
import { logicVersions } from '../../../localization/logic.ts';
import { nodeTypeFixture } from '../../../testing/fixtures.ts';
import { NodeDefinitionSchema } from '../codebook/definitions.ts';
import {
  defaultNodeLabelParts,
  isDefaultNodeLabel,
  withDefaultNodeLabel,
} from '../default-node-label.ts';
import {
  dynamicAttributeValueNames,
  readDynamicAttributeLogic,
} from '../dynamic-attributes.ts';
import { parseDynamicValueName } from '../dynamic-value-names.ts';

const PERSON = {
  name: 'Person',
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
} as const;

const OWN_CONDITION = testId('own-condition');
const OWN_FUNCTION = testId('own-function');

describe('the default Label', () => {
  it('is a node type definition that the schema accepts', () => {
    const definition = withDefaultNodeLabel(PERSON);
    expect(NodeDefinitionSchema.parse(definition)).toEqual(definition);
  });

  it('shows Find attribute (name), then Find attribute (label), then Network Canvas’s wording for the node’s number', () => {
    const { label, conditions, functions } = defaultNodeLabelParts();
    if (label.logic !== 'conditions') throw new Error('Not a conditions logic');
    const [first, second] = label.cases.map(({ condition, when, wording }) => {
      const rule = conditions[condition]?.rules[0];
      const shown =
        'everyLanguage' in wording
          ? parseDynamicValueName(wording.everyLanguage.slice(1, -1))
          : undefined;
      return {
        when,
        rule:
          rule?.type === 'function'
            ? {
                operator: rule.options.operator,
                function: functions[rule.options.function],
              }
            : undefined,
        shows: shown?.kind === 'function' ? functions[shown.id] : undefined,
        sameFunction:
          shown?.kind === 'function' &&
          rule?.type === 'function' &&
          shown.id === rule.options.function,
      };
    });
    const find = (search: string) => ({
      function: 'findAttribute',
      about: 'node',
      search,
    });
    expect(first).toEqual({
      when: 'met',
      rule: { operator: 'EXISTS', function: find('name') },
      shows: find('name'),
      sameFunction: true,
    });
    expect(second).toEqual({
      when: 'met',
      rule: { operator: 'EXISTS', function: find('label') },
      shows: find('label'),
      sameFunction: true,
    });
    expect(label.otherwise).toEqual({ interfaceText: 'nodeNumberLabel' });
  });

  it('names only its own conditions and functions', () => {
    const { label, conditions, functions } = defaultNodeLabelParts();
    const logic = readDynamicAttributeLogic(label);
    expect(logic).toBeDefined();
    const conditionIds =
      logic?.kind === 'conditions'
        ? logic.versions.map(({ conditionId }) => conditionId)
        : [];
    expect(conditionIds.toSorted()).toEqual(Object.keys(conditions).toSorted());
    const named = dynamicAttributeValueNames(label).map(parseDynamicValueName);
    const functionIds = new Set([
      ...named.flatMap((name) => (name?.kind === 'function' ? [name.id] : [])),
      ...Object.values(conditions).flatMap((condition) =>
        condition.rules.flatMap((rule) =>
          rule.type === 'function' ? [rule.options.function] : [],
        ),
      ),
    ]);
    expect([...functionIds].toSorted()).toEqual(
      Object.keys(functions).toSorted(),
    );
    // It shows nothing else: no attribute, and no other dynamic attribute.
    expect(
      named.filter(
        (name) => name?.kind !== 'function' && name?.kind !== 'condition',
      ),
    ).toEqual([]);
    expect(logic === undefined ? [] : logicVersions(logic)).toHaveLength(3);
  });

  it('is newly made each time, so that changing one changes no other', () => {
    const first = defaultNodeLabelParts();
    const second = defaultNodeLabelParts();
    expect(first).toEqual(second);
    expect(first.label).not.toBe(second.label);
    expect(first.conditions).not.toBe(second.conditions);
  });

  it('keeps a node type’s own conditions and functions, and replaces its Label', () => {
    const definition = withDefaultNodeLabel({
      ...PERSON,
      label: { logic: 'same', wording: { en: 'Someone' } },
      conditions: {
        [OWN_CONDITION]: {
          rules: [
            {
              type: 'function',
              id: testId('own-rule'),
              options: { function: OWN_FUNCTION, operator: 'EXISTS' },
            },
          ],
        },
      },
      functions: {
        [OWN_FUNCTION]: { function: 'nodeNumber', about: 'node' },
      },
    });
    const parts = defaultNodeLabelParts();
    expect(definition.label).toEqual(parts.label);
    expect(Object.keys(definition.conditions).toSorted()).toEqual(
      [OWN_CONDITION, ...Object.keys(parts.conditions)].toSorted(),
    );
    expect(definition.functions[OWN_FUNCTION]).toEqual({
      function: 'nodeNumber',
      about: 'node',
    });
    expect(Object.keys(definition.functions)).toHaveLength(3);
    expect(definition.name).toBe('Person');
    expect(NodeDefinitionSchema.safeParse(definition).success).toBe(true);
  });

  it('puts back the parts of a default Label that were edited in place', () => {
    const base = withDefaultNodeLabel(PERSON);
    const [nameFunction] = Object.keys(base.functions);
    const [nameCondition] = Object.keys(base.conditions);
    if (nameFunction === undefined || nameCondition === undefined) {
      throw new Error('The default Label reads a function and a condition.');
    }
    const edited = {
      ...base,
      conditions: {
        ...base.conditions,
        [nameCondition]: {
          about: 'node' as const,
          rules: [
            {
              type: 'function' as const,
              id: testId('edited-rule'),
              options: {
                function: nameFunction,
                operator: 'NOT_EXISTS' as const,
              },
            },
          ],
        },
      },
      functions: {
        ...base.functions,
        [nameFunction]: {
          function: 'findAttribute' as const,
          about: 'node' as const,
          search: 'nickname',
        },
      },
    };
    expect(isDefaultNodeLabel(edited)).toBe(false);
    const reset = withDefaultNodeLabel(edited);
    expect(isDefaultNodeLabel(reset)).toBe(true);
    expect(reset.functions[nameFunction]).toEqual(
      defaultNodeLabelParts().functions[nameFunction],
    );
  });
});

describe('isDefaultNodeLabel', () => {
  it('is true of a node type with the default Label, whatever else it has', () => {
    expect(isDefaultNodeLabel(withDefaultNodeLabel(PERSON))).toBe(true);
    expect(
      isDefaultNodeLabel(
        withDefaultNodeLabel({
          ...PERSON,
          functions: {
            [OWN_FUNCTION]: { function: 'nodeNumber', about: 'node' },
          },
        }),
      ),
    ).toBe(true);
    // Read from a protocol file, with its keys in any order.
    expect(
      isDefaultNodeLabel(
        JSON.parse(JSON.stringify(withDefaultNodeLabel(PERSON))),
      ),
    ).toBe(true);
  });

  it('is false of a node type whose Label, or what it reads, was changed', () => {
    const base = withDefaultNodeLabel(PERSON);
    const { label } = base;
    if (label.logic !== 'conditions') throw new Error('Not a conditions logic');
    const [firstFunction] = Object.keys(base.functions);
    const [firstCondition] = Object.keys(base.conditions);
    if (firstFunction === undefined || firstCondition === undefined) {
      throw new Error('No parts');
    }
    expect(isDefaultNodeLabel(PERSON)).toBe(false);
    expect(
      isDefaultNodeLabel({
        ...base,
        label: { ...label, otherwise: { en: 'Someone' } },
      }),
    ).toBe(false);
    expect(
      isDefaultNodeLabel({
        ...base,
        functions: {
          ...base.functions,
          [firstFunction]: {
            function: 'findAttribute',
            about: 'node',
            search: 'nickname',
          },
        },
      }),
    ).toBe(false);
    expect(
      isDefaultNodeLabel({
        ...base,
        conditions: { ...base.conditions, [firstCondition]: undefined },
      }),
    ).toBe(false);
    expect(isDefaultNodeLabel(undefined)).toBe(false);
  });
});

describe('nodeTypeFixture', () => {
  it('is a node type with the default Label that the schema accepts, over what the test gives', () => {
    const fixture = nodeTypeFixture({ name: 'Place', icon: 'add-a-place' });
    expect(NodeDefinitionSchema.parse(fixture)).toEqual(fixture);
    expect(fixture.name).toBe('Place');
    expect(fixture.icon).toBe('add-a-place');
    expect(isDefaultNodeLabel(fixture)).toBe(true);
    expect(isDefaultNodeLabel(nodeTypeFixture())).toBe(true);
  });

  it('does not take a Label, which would be replaced by the default', () => {
    const fixture = nodeTypeFixture({
      // @ts-expect-error -- the fixture's Label is always the default
      label: { logic: 'same', wording: { en: 'Someone' } },
    });
    expect(isDefaultNodeLabel(fixture)).toBe(true);
  });
});
