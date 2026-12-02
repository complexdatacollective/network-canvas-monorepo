import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import { dynamicValueNamesIn } from '../../../localization/dynamicValueMessages.ts';
import { nodeTypeFixture } from '../../../testing/fixtures.ts';
import validateProtocol from '../../../validation/validate-protocol.ts';
import { findBuiltInWordingProblems } from '../built-in-wording.ts';
import { NodeDefinitionSchema } from '../codebook/definitions.ts';
import {
  customNodeLabelFromDefault,
  DEFAULT_NODE_LABEL,
  defaultNodeLabelMessage,
  defaultNodeLabelText,
  defaultNodeLabelValueNames,
  isDefaultNodeLabel,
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

/** The wording of the default Label, as the interview's catalogue words it. */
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
  it('gives a node type the default Label, which stores nothing else', () => {
    const definition = withDefaultNodeLabel(PERSON_TYPE);
    expect(definition).toEqual({ ...PERSON_TYPE, label: 'default' });
    expect(NodeDefinitionSchema.parse(definition)).toEqual(definition);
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
    expect(withDefaultNodeLabel(own)).toEqual({ ...own, label: 'default' });
  });
});

describe('isDefaultNodeLabel', () => {
  it('is true of a node type whose Label is absent or the default', () => {
    expect(isDefaultNodeLabel(PERSON_TYPE)).toBe(true);
    expect(isDefaultNodeLabel(withDefaultNodeLabel(PERSON_TYPE))).toBe(true);
    expect(isDefaultNodeLabel(nodeTypeFixture())).toBe(true);
  });

  it('is false of a node type with a Label of its own', () => {
    expect(
      isDefaultNodeLabel({ ...PERSON_TYPE, label: { en: 'Someone' } }),
    ).toBe(false);
  });
});

describe('the fixed definitions of the default Label', () => {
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

  it('are what the default Label reads', () => {
    expect(defaultNodeLabelValueNames()).toEqual([
      argumentNames.hasName,
      argumentNames.name,
      argumentNames.hasLabel,
      argumentNames.label,
      argumentNames.number,
    ]);
  });
});

describe('defaultNodeLabelText', () => {
  it('renames exactly the five arguments of the default Label', () => {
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

  it('names only what the default Label reads', () => {
    expect(
      dynamicValueNamesIn(defaultNodeLabelText(DEFAULT_WORDING)).toSorted(),
    ).toEqual([...defaultNodeLabelValueNames()].toSorted());
  });
});

describe('defaultNodeLabelMessage', () => {
  const english = { defaultLocale: 'en', locales: ['en', 'fr'] };
  const rewording = { en: 'Someone {number}' };

  it('is the protocol’s rewording first', () => {
    expect(
      defaultNodeLabelMessage({
        interfaceText: { messages: { defaultNodeLabel: rewording } },
        localization: english,
        suppliedWording: CATALOGUES,
        locale: 'en',
      }),
    ).toEqual({
      message: `Someone {${argumentNames.number}}`,
      locale: 'en',
    });
  });

  it('is Network Canvas’s wording in a language that the protocol does not reword', () => {
    expect(
      defaultNodeLabelMessage({
        interfaceText: { messages: { defaultNodeLabel: rewording } },
        localization: english,
        suppliedWording: CATALOGUES,
        locale: 'fr',
      }),
    ).toEqual({ message: defaultNodeLabelText(FRENCH_WORDING), locale: 'fr' });
  });

  it('is Network Canvas’s wording in the protocol’s fallback language where it has none', () => {
    expect(
      defaultNodeLabelMessage({
        interfaceText: undefined,
        localization: {
          defaultLocale: 'sw',
          locales: ['sw'],
          fallbackLocale: 'fr',
        },
        suppliedWording: CATALOGUES,
        locale: 'sw',
      }),
    ).toEqual({ message: defaultNodeLabelText(FRENCH_WORDING), locale: 'fr' });
  });

  it('is the protocol’s rewording before the fallback language', () => {
    expect(
      defaultNodeLabelMessage({
        interfaceText: {
          messages: { defaultNodeLabel: { sw: 'Mtu {number}' } },
        },
        localization: {
          defaultLocale: 'sw',
          locales: ['sw'],
          fallbackLocale: 'fr',
        },
        suppliedWording: CATALOGUES,
        locale: 'sw',
      }),
    ).toEqual({ message: `Mtu {${argumentNames.number}}`, locale: 'sw' });
  });

  it('is only the protocol’s rewording with no catalogues to hand, and none without one', () => {
    expect(
      defaultNodeLabelMessage({
        interfaceText: { messages: { defaultNodeLabel: rewording } },
        localization: english,
        suppliedWording: undefined,
        locale: 'fr',
      }),
    ).toEqual({ message: `Someone {${argumentNames.number}}`, locale: 'en' });
    expect(
      defaultNodeLabelMessage({
        interfaceText: undefined,
        localization: english,
        suppliedWording: undefined,
        locale: 'en',
      }),
    ).toBeUndefined();
  });
});

describe('nodeLabelDefinition', () => {
  it('reads an absent or default Label as the default, with its fixed definitions', () => {
    // A node type without a Label of any kind has none of these keys.
    for (const definition of [{}, withDefaultNodeLabel(PERSON_TYPE)]) {
      expect(nodeLabelDefinition(definition)).toEqual({
        kind: 'default',
        conditions: DEFAULT_NODE_LABEL.conditions,
        functions: DEFAULT_NODE_LABEL.functions,
      });
    }
    // A copy, so that changing it changes no other.
    expect(nodeLabelDefinition({}).conditions).not.toBe(
      DEFAULT_NODE_LABEL.conditions,
    );
  });

  it('reads a Label of the node type’s own with the node type’s conditions and functions', () => {
    const functions = {
      [OWN_FUNCTION]: { function: 'nodeNumber', about: 'node' },
    } as const;
    expect(
      nodeLabelDefinition({ label: { en: 'Someone' }, functions }),
    ).toEqual({
      kind: 'custom',
      text: { en: 'Someone' },
      conditions: {},
      functions,
    });
  });
});

describe('customNodeLabelFromDefault', () => {
  it('copies the default’s wording in each language, with its fixed definitions', () => {
    const custom = customNodeLabelFromDefault({
      en: DEFAULT_WORDING,
      fr: FRENCH_WORDING,
    });
    expect(custom).toEqual({
      label: {
        en: defaultNodeLabelText(DEFAULT_WORDING),
        fr: defaultNodeLabelText(FRENCH_WORDING),
      },
      conditions: DEFAULT_NODE_LABEL.conditions,
      functions: DEFAULT_NODE_LABEL.functions,
    });
  });

  it('is a Label of the node type’s own that the protocol accepts', () => {
    const { label, conditions, functions } = customNodeLabelFromDefault({
      en: DEFAULT_WORDING,
    });
    expect(
      problemsOf(
        protocolWithDefinitions({ person: { label, conditions, functions } }),
      ),
    ).toEqual([]);
    // Without the definitions it reads, it is refused.
    expect(
      problemsOf(protocolWithDefinitions({ person: { label } })).map(
        ({ path }) => path,
      ),
    ).toEqual([`codebook.node.${PERSON}.label.en`]);
  });
});

describe('the default Label in a protocol', () => {
  const swahili = {
    defaultLocale: 'sw',
    locales: ['sw'],
    fallbackLocale: 'en',
  };
  const protocolIn = (
    localization: Readonly<{
      defaultLocale: string;
      locales: string[];
      fallbackLocale?: string;
    }>,
    interfaceText?: unknown,
  ) => ({
    ...protocolWithDefinitions(),
    localization,
    ...(interfaceText === undefined ? {} : { interfaceText }),
  });
  const defaultLabelMissing = {
    path: ['interfaceText', 'messages', 'defaultNodeLabel'],
    locale: 'sw',
  };

  it('stores nothing, and needs nothing where Network Canvas words the default language', async () => {
    const protocol = protocolWithDefinitions();
    expect(
      (protocol.codebook.node as Readonly<Record<string, unknown>>)[PERSON],
    ).toMatchObject({ label: 'default' });
    expect(protocol).not.toHaveProperty('interfaceText');
    expect(problemsOf(protocol)).toEqual([]);
    const result = await validateProtocol(protocol);
    expect(result.success ? [] : result.error.issues).toEqual([]);
  });

  it('must be worded in a default language that Network Canvas does not word', () => {
    expect(findBuiltInWordingProblems(protocolIn(swahili))).toContainEqual(
      defaultLabelMissing,
    );
  });

  it('is accepted reworded in that language', () => {
    expect(
      findBuiltInWordingProblems(
        protocolIn(swahili, {
          messages: {
            defaultNodeLabel: {
              sw: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Mtu {number}}}}}',
            },
          },
        }),
      ),
    ).not.toContainEqual(defaultLabelMissing);
  });

  it('is not needed where no node type uses it', () => {
    const protocol = protocolIn(swahili);
    const withLabels = (label: unknown) => ({
      ...protocol,
      codebook: {
        ...protocol.codebook,
        node: Object.fromEntries(
          Object.entries(protocol.codebook.node).map(([id, type]) => [
            id,
            { ...type, label },
          ]),
        ),
      },
    });
    expect(
      findBuiltInWordingProblems(withLabels({ sw: 'Mtu' })),
    ).not.toContainEqual(defaultLabelMissing);
    expect(findBuiltInWordingProblems(withLabels('default'))).toContainEqual(
      defaultLabelMissing,
    );
  });

  it('refuses a rewording that does not show what each version is for', () => {
    expect(
      problemsOf(
        protocolIn(
          { defaultLocale: 'en', locales: ['en'] },
          {
            messages: {
              defaultNodeLabel: {
                en: '{hasName, select, true {Someone} other {Node {number}}}',
              },
            },
          },
        ),
      ),
    ).toEqual([
      {
        path: 'interfaceText.messages.defaultNodeLabel.en',
        message:
          'This wording must show the name of the node where the node has a name.',
      },
    ]);
  });

  it('refuses a rewording that shows a value it cannot know', () => {
    expect(
      problemsOf(
        protocolIn(
          { defaultLocale: 'en', locales: ['en'] },
          {
            messages: {
              defaultNodeLabel: {
                en: '{hasName, select, true {{name} in {protocolName}} other {Node {number}}}',
              },
            },
          },
        ),
      ),
    ).toEqual([
      {
        path: 'interfaceText.messages.defaultNodeLabel.en',
        message: 'This wording cannot use the protocol’s name in this wording.',
      },
    ]);
  });
});

describe('nodeTypeFixture', () => {
  it('is a node type with the default Label that the schema accepts, over what the test gives', () => {
    const fixture = nodeTypeFixture({ name: 'Place', icon: 'add-a-place' });
    expect(NodeDefinitionSchema.parse(fixture)).toEqual(fixture);
    expect(fixture).toMatchObject({
      name: 'Place',
      icon: 'add-a-place',
      label: 'default',
    });
  });
});
