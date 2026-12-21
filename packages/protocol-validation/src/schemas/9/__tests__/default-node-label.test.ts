import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { dynamicValueNamesIn } from '../../../localization/dynamicValueMessages.ts';
import { nodeTypeFixture } from '../../../testing/fixtures.ts';
import validateProtocol from '../../../validation/validate-protocol.ts';
import { NodeDefinitionSchema } from '../codebook/definitions.ts';
import {
  DEFAULT_NODE_LABEL,
  defaultNodeLabel,
  defaultNodeLabelText,
  defaultNodeLabelWording,
  englishNodeLabelWording,
  nodeLabelDefinition,
  withDefaultNodeLabel,
} from '../default-node-label.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import {
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';

const PERSON_TYPE = {
  name: 'Person',
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
} as const;

const OWN_CONDITION = testId('own-condition');
const OWN_FUNCTION = testId('own-function');
const NICKNAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('nickname'),
});

/** The wording of the starting Label, as the interview's catalogue words it. */
const DEFAULT_WORDING =
  '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Node {number}}}}}';
const FRENCH_WORDING =
  '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nœud {number}}}}}';
const MESSAGE_ID = 'interview.runtime.defaultNodeLabel';

/** Network Canvas's catalogues, for a test: English and French. */
const CATALOGUES = {
  en: { [MESSAGE_ID]: DEFAULT_WORDING },
  fr: { [MESSAGE_ID]: FRENCH_WORDING },
};

const { argumentNames } = DEFAULT_NODE_LABEL;

describe('withDefaultNodeLabel', () => {
  it('gives a node type the starting Label in English, and the fixed definitions that it reads', () => {
    const definition = withDefaultNodeLabel(PERSON_TYPE);
    expect(definition).toEqual({
      ...PERSON_TYPE,
      label: { en: defaultNodeLabelText(DEFAULT_WORDING) },
      conditions: DEFAULT_NODE_LABEL.conditions,
      functions: DEFAULT_NODE_LABEL.functions,
    });
    expect(NodeDefinitionSchema.parse(definition)).toEqual(definition);
  });

  it('words the starting Label in each language that it is given', () => {
    expect(
      withDefaultNodeLabel(PERSON_TYPE, {
        en: DEFAULT_WORDING,
        fr: FRENCH_WORDING,
      }).label,
    ).toEqual({
      en: defaultNodeLabelText(DEFAULT_WORDING),
      fr: defaultNodeLabelText(FRENCH_WORDING),
    });
  });

  it('replaces a Label of the node type’s own, and keeps everything else', () => {
    const own = {
      ...PERSON_TYPE,
      label: { en: `{${NICKNAME}}` },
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
    };
    expect(withDefaultNodeLabel(own)).toEqual({
      ...own,
      label: { en: defaultNodeLabelText(DEFAULT_WORDING) },
      conditions: { ...own.conditions, ...DEFAULT_NODE_LABEL.conditions },
      functions: { ...own.functions, ...DEFAULT_NODE_LABEL.functions },
    });
  });
});

describe('the fixed definitions of the starting Label', () => {
  it('bind each argument of its wording to a condition or a function about the node', () => {
    const { conditions, functions } = DEFAULT_NODE_LABEL;
    const comparedBy = (name: string) => {
      const condition = Object.entries(conditions).find(
        ([id]) =>
          dynamicValueNameFor({ kind: 'condition', conditionId: id }) === name,
      )?.[1];
      const rule = condition?.rules[0];
      return rule?.type === 'function'
        ? {
            about: condition?.about,
            operator: rule.options.operator,
            function: functions[rule.options.function],
          }
        : undefined;
    };
    const functionNamed = (name: string) =>
      Object.entries(functions).find(
        ([id]) => dynamicValueNameFor({ kind: 'function', id }) === name,
      )?.[1];
    const find = (search: string) => ({
      function: 'findAttribute',
      about: 'node',
      search: { text: search },
    });
    expect(comparedBy(argumentNames.hasName)).toEqual({
      about: 'node',
      operator: 'EXISTS',
      function: find('name'),
    });
    expect(functionNamed(argumentNames.name)).toEqual(find('name'));
    expect(comparedBy(argumentNames.hasLabel)).toEqual({
      about: 'node',
      operator: 'EXISTS',
      function: find('label'),
    });
    expect(functionNamed(argumentNames.label)).toEqual(find('label'));
    expect(functionNamed(argumentNames.number)).toEqual({
      function: 'nodeNumber',
      about: 'node',
    });
  });
});

describe('defaultNodeLabelText', () => {
  it('renames exactly the five arguments of the starting Label', () => {
    const text = defaultNodeLabelText(DEFAULT_WORDING);
    expect(text).toBe(
      `{${argumentNames.hasName}, select, true {{${argumentNames.name}}} other {{${argumentNames.hasLabel}, select, true {{${argumentNames.label}}} other {Node {${argumentNames.number}}}}}}`,
    );
    // Any other name, and the words, are kept as they are written.
    expect(
      defaultNodeLabelText(`**{name}** {other} and {${NICKNAME}} {numbers}`),
    ).toBe(`**{${argumentNames.name}}** {other} and {${NICKNAME}} {numbers}`);
    expect(defaultNodeLabelText('Node')).toBe('Node');
    expect(defaultNodeLabelText('{unclosed')).toBe('{unclosed');
  });

  it('names only what the starting Label reads', () => {
    expect(
      dynamicValueNamesIn(defaultNodeLabelText(DEFAULT_WORDING)).toSorted(),
    ).toEqual(Object.values(argumentNames).toSorted());
  });
});

describe('defaultNodeLabelWording', () => {
  it('is Network Canvas’s wording in each language that it supplies', () => {
    expect(defaultNodeLabelWording(CATALOGUES, ['en', 'fr', 'sw'])).toEqual({
      en: DEFAULT_WORDING,
      fr: FRENCH_WORDING,
    });
  });

  it('is the wording of the supplied language that a regional variant belongs to', () => {
    expect(defaultNodeLabelWording(CATALOGUES, ['en-GB'])).toEqual({
      'en-GB': DEFAULT_WORDING,
    });
  });
});

describe('nodeLabelDefinition', () => {
  it('reads the Label with the node type’s conditions and functions', () => {
    const functions = {
      [OWN_FUNCTION]: { function: 'nodeNumber', about: 'node' },
    } as const;
    expect(
      nodeLabelDefinition({ label: { en: 'Someone' }, functions }),
    ).toEqual({
      text: { en: 'Someone' },
      conditions: {},
      functions,
    });
  });

  it('reads the starting Label with its fixed definitions', () => {
    expect(nodeLabelDefinition(withDefaultNodeLabel(PERSON_TYPE))).toEqual({
      text: { en: defaultNodeLabelText(DEFAULT_WORDING) },
      conditions: DEFAULT_NODE_LABEL.conditions,
      functions: DEFAULT_NODE_LABEL.functions,
    });
  });

  it('reads a node type without a Label as having no text', () => {
    expect(nodeLabelDefinition({})).toEqual({
      text: {},
      conditions: {},
      functions: {},
    });
  });
});

describe('defaultNodeLabel', () => {
  it('copies the wording in each language, with its fixed definitions', () => {
    const label = defaultNodeLabel({
      en: DEFAULT_WORDING,
      fr: FRENCH_WORDING,
    });
    expect(label).toEqual({
      label: {
        en: defaultNodeLabelText(DEFAULT_WORDING),
        fr: defaultNodeLabelText(FRENCH_WORDING),
      },
      conditions: DEFAULT_NODE_LABEL.conditions,
      functions: DEFAULT_NODE_LABEL.functions,
    });
    // A copy, so that changing it changes no other.
    expect(label.conditions).not.toBe(DEFAULT_NODE_LABEL.conditions);
  });

  it('is a Label that the protocol accepts', () => {
    const { label, conditions, functions } = defaultNodeLabel(
      englishNodeLabelWording(),
    );
    expect(
      problemsOf(
        protocolWithDefinitions({ person: { label, conditions, functions } }),
      ),
    ).toEqual([]);
    // Without the definitions it reads, it is refused.
    expect(
      problemsOf(
        protocolWithDefinitions({
          person: { label, conditions: {}, functions: {} },
        }),
      ).map(({ path }) => path),
    ).toEqual([`codebook.node.${PERSON}.label.en`]);
  });
});

describe('the starting Label in a protocol', () => {
  it('is stored on the node type, and the protocol needs no other wording for it', async () => {
    const protocol = protocolWithDefinitions();
    expect(
      (protocol.codebook.node as Readonly<Record<string, unknown>>)[PERSON],
    ).toMatchObject(defaultNodeLabel(englishNodeLabelWording()));
    expect(protocol).not.toHaveProperty('interfaceText');
    expect(problemsOf(protocol)).toEqual([]);
    const result = await validateProtocol(protocol);
    expect(result.success ? [] : result.error.issues).toEqual([]);
  });
});

describe('nodeTypeFixture', () => {
  it('is a node type with the starting Label that the schema accepts, over what the test gives', () => {
    const fixture = nodeTypeFixture({ name: 'Place', icon: 'add-a-place' });
    expect(NodeDefinitionSchema.parse(fixture)).toEqual(fixture);
    expect(fixture).toMatchObject({
      name: 'Place',
      icon: 'add-a-place',
      ...defaultNodeLabel(englishNodeLabelWording()),
    });
  });
});
