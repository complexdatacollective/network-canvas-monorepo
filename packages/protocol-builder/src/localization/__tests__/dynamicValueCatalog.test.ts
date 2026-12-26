import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type DynamicValueSiteContext,
  dynamicValueContextFor,
  dynamicValueNameFor,
  dynamicValueRolesAt,
  type LabelledDynamicValueRole,
  labelValueContext,
  optionCaseKey,
  parseDynamicValueName,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '@codaco/protocol-validation/testing';

import { dynamicValueChoices, isFlagChoice } from '../dynamicValueCatalog';

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const LIKES = testTypeId('likes');
const NAME = testVariableId('name');
const SECRET = testVariableId('secret');
const PLACE = testVariableId('place');
const CHILDREN = testVariableId('children');
const SMOKES = testVariableId('smokes');
const VAPES = testVariableId('vapes');
const DRINKS = testVariableId('drinks');
const NODE_NAME = testVariableId('node-name');
const CLOSENESS = testVariableId('closeness');
const NAME_VAR = testVariableId('nameVar');
const NODE_SECRET = testVariableId('node-secret');
const VERY_CLOSE = testId('option/very-close');
const NOT_CLOSE = testId('option/not-close');
const IS_OLD = testId('condition/is-old');

/** Whose value `name` is: the role it names, if it names one. */
const roleOf = (name: string) => {
  const parsed = parseDynamicValueName(name);
  return parsed !== undefined && 'role' in parsed ? parsed.role : undefined;
};
const labelOf = (role: LabelledDynamicValueRole) =>
  dynamicValueNameFor({ kind: 'label', role });

const EGO = {
  [NAME]: { name: 'Name', type: 'text' },
  [SECRET]: { name: 'Secret', type: 'text', encrypted: true },
  [PLACE]: { name: 'Place', type: 'location' },
  [CHILDREN]: { name: 'Number of children', type: 'number' },
  [SMOKES]: { name: 'Smokes', type: 'boolean' },
  [VAPES]: { name: 'Vapes', type: 'boolean', component: 'Toggle' },
  [DRINKS]: {
    name: 'Drinks',
    type: 'boolean',
    component: 'Boolean',
    options: [
      { value: true, label: { en: 'Drinks' } },
      { value: false, label: { en: 'Does not drink' } },
    ],
  },
} as const;

const NODE = {
  [NODE_NAME]: { name: 'Name', type: 'text' },
  [CLOSENESS]: {
    name: 'Closeness',
    type: 'ordinal',
    options: [
      { id: VERY_CLOSE, value: 1, label: { en: 'Very close' } },
      { id: NOT_CLOSE, value: 'not close', label: { en: 'Not close' } },
    ],
  },
} as const;

const contextFor = (
  stageType: string,
  site: 'stageText' | 'prompt' | 'formField',
  withNode = false,
): DynamicValueSiteContext => ({
  roles: dynamicValueRolesAt(
    { type: stageType },
    site,
    withNode ? { entity: 'node', isStageSubject: true } : undefined,
  ),
  variablesFor: (role) =>
    role === 'ego'
      ? EGO
      : role === 'node' || role.startsWith('dyad')
        ? NODE
        : undefined,
});

const namesAt = (context: DynamicValueSiteContext) =>
  dynamicValueChoices(context).map((choice) => choice.name);

describe('dynamicValueChoices', () => {
  it('offers the attributes text can show and the interview’s own values, and nothing else', () => {
    expect(namesAt(contextFor('Information', 'stageText'))).toEqual([
      attributeName('ego', NAME),
      attributeName('ego', CHILDREN),
      attributeName('ego', SMOKES),
      attributeName('ego', VAPES),
      attributeName('ego', DRINKS),
      'interviewId',
      'protocolName',
      'interviewLanguage',
      'today',
    ]);
  });

  it('names each value as the text writes it, by its id', () => {
    expect(parseDynamicValueName(attributeName('ego', NAME))).toEqual({
      kind: 'attribute',
      role: 'ego',
      variableId: NAME,
    });
    expect(namesAt(contextFor('Information', 'stageText'))).toContain(
      attributeName('ego', NAME),
    );
  });

  it('lists what the text is about first, then the participant, then the interview', () => {
    const names = namesAt(contextFor('DyadCensus', 'prompt'));
    const firstEgo = names.findIndex((name) => roleOf(name) === 'ego');
    expect(
      names
        .slice(0, firstEgo)
        .every((name) => roleOf(name)?.startsWith('dyad') === true),
    ).toBe(true);
    const firstInterview = names.indexOf('interviewId');
    expect(
      names
        .slice(firstEgo, firstInterview)
        .every((name) => roleOf(name) === 'ego'),
    ).toBe(true);
    expect(names.slice(firstInterview)).toEqual([
      'interviewId',
      'protocolName',
      'interviewLanguage',
      'today',
    ]);
  });

  it('offers a node type’s dynamic attributes after its attributes, by name', () => {
    const SHORT = testId('dynamic/short');
    const ALIAS = testId('dynamic/alias');
    const context: DynamicValueSiteContext = {
      ...contextFor('DyadCensus', 'prompt'),
      dynamicAttributesFor: (role) =>
        role === 'dyadSource' || role === 'dyadTarget'
          ? {
              [SHORT]: { name: 'Short name', type: 'number' },
              [ALIAS]: { name: 'Alias', type: 'text' },
            }
          : undefined,
    };
    const choices = dynamicValueChoices(context).filter(
      (choice) => choice.role === 'dyadSource',
    );
    expect(choices.map((choice) => choice.name)).toEqual([
      labelOf('dyadSource'),
      attributeName('dyadSource', NODE_NAME),
      attributeName('dyadSource', CLOSENESS),
      dynamicAttributeName('dyadSource', ALIAS),
      dynamicAttributeName('dyadSource', SHORT),
      'dyadSource_type',
      'dyadSource_number',
    ]);
    expect(
      choices.find(({ variableId }) => variableId === SHORT),
    ).toMatchObject({
      kind: 'dynamicAttribute',
      variableName: 'Short name',
      variableType: 'number',
    });
  });

  it('offers the interview’s dynamic attributes after the entities’ values, and its Boolean ones only to Logic', () => {
    const TOTAL = testId('dynamic/total');
    const ADULTS = testId('dynamic/adults-only');
    const context: DynamicValueSiteContext = {
      ...contextFor('Information', 'stageText'),
      interviewDynamicAttributes: {
        [TOTAL]: { name: 'Total', type: 'number' },
        [ADULTS]: { name: 'Adults only', type: 'boolean' },
      },
    };
    const choices = dynamicValueChoices(context);
    const names = choices.map((choice) => choice.name);
    expect(
      names.slice(names.indexOf(attributeName('ego', DRINKS)) + 1),
    ).toEqual([
      interviewDynamicAttributeName(ADULTS),
      interviewDynamicAttributeName(TOTAL),
      'interviewId',
      'protocolName',
      'interviewLanguage',
      'today',
    ]);
    expect(
      choices.find(({ name }) => name === interviewDynamicAttributeName(TOTAL)),
    ).toMatchObject({
      kind: 'dynamicAttribute',
      role: undefined,
      variableType: 'number',
      unshowable: undefined,
    });
    expect(
      choices.find(({ name }) => name === interviewDynamicAttributeName(ADULTS))
        ?.unshowable,
    ).toBe('chooses');
  });

  it('offers each use of a function declared beside the text, on the entity that it reads', () => {
    const NUMBER = testId('function/number');
    const LETTERS = testId('function/letters');
    const COUNT = testId('function/count');
    const context: DynamicValueSiteContext = {
      ...contextFor('DyadCensus', 'prompt'),
      functions: {
        [NUMBER]: { function: 'numberOfEdges', about: 'dyadTarget' },
        [LETTERS]: {
          function: 'firstLetters',
          from: {
            value: functionName(NUMBER),
          },
          count: { number: 2 },
        },
        [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
      },
    };
    const functions = dynamicValueChoices(context).filter(
      (choice) => choice.kind === 'function',
    );
    expect(
      functions.map(({ name, role, variableType }) => ({
        name,
        role,
        variableType,
      })),
    ).toEqual([
      {
        name: functionName(NUMBER),
        role: 'dyadTarget',
        variableType: 'number',
      },
      // Read on the node that the function whose result it takes is about.
      {
        name: functionName(LETTERS),
        role: 'dyadTarget',
        variableType: 'text',
      },
      // About no entity.
      {
        name: functionName(COUNT),
        role: undefined,
        variableType: 'number',
      },
    ]);
  });

  it('offers each node on screen by its label, before its attributes', () => {
    const names = namesAt(contextFor('DyadCensus', 'prompt'));
    expect(
      names.filter((name) => roleOf(name)?.startsWith('dyad') === true),
    ).toEqual([
      labelOf('dyadSource'),
      attributeName('dyadSource', NODE_NAME),
      attributeName('dyadSource', CLOSENESS),
      'dyadSource_type',
      'dyadSource_number',
      labelOf('dyadTarget'),
      attributeName('dyadTarget', NODE_NAME),
      attributeName('dyadTarget', CLOSENESS),
      'dyadTarget_type',
      'dyadTarget_number',
    ]);
    const label = dynamicValueChoices(contextFor('DyadCensus', 'prompt')).find(
      (choice) => choice.name === labelOf('dyadSource'),
    );
    expect(label).toMatchObject({ kind: 'label', optional: false });
  });

  it('offers only the label and the contextual attributes for census roles on a two-type stage', () => {
    const VENUE = testTypeId('venue');
    const codebook = {
      node: {
        [PERSON]: { name: 'Person', variables: NODE },
        [VENUE]: { name: 'Venue', variables: NODE },
      },
    };
    const censusNames = (types: string[]) =>
      namesAt(
        dynamicValueContextFor({
          codebook,
          stage: {
            type: 'DyadCensus',
            subject: { entity: 'node', types },
          },
          sitePath: ['prompts', 0, 'text'],
          site: 'prompt',
        }),
      ).filter((name) => name.startsWith('dyad'));

    expect(censusNames([PERSON, VENUE])).toEqual([
      labelOf('dyadSource'),
      'dyadSource_type',
      'dyadSource_number',
      labelOf('dyadTarget'),
      'dyadTarget_type',
      'dyadTarget_number',
    ]);
    expect(censusNames([PERSON])).toContain(
      attributeName('dyadSource', NODE_NAME),
    );
  });

  it('offers an edge form both ends of its edge by label alone', () => {
    const context: DynamicValueSiteContext = {
      roles: dynamicValueRolesAt({ type: 'AlterEdgeForm' }, 'formField', {
        entity: 'edge',
        isStageSubject: true,
      }),
      variablesFor: (role) => (role === 'ego' ? EGO : undefined),
    };
    const names = namesAt(context);
    expect(names).toContain(labelOf('edgeFrom'));
    expect(names).toContain(labelOf('edgeTo'));
    expect(names.some((name) => name.startsWith('node_'))).toBe(false);
  });

  it('offers a bin prompt in tap-to-place mode the node being placed, whose label can be missing', () => {
    const context = dynamicValueContextFor({
      codebook: {
        ego: { variables: EGO },
        node: { [PERSON]: { variables: NODE } },
      },
      stage: {
        type: 'OrdinalBin',
        subject: { entity: 'node', types: [PERSON] },
        behaviours: { interactionMode: 'select' },
      },
      sitePath: ['prompts', 0, 'text'],
      site: 'prompt',
    });
    const label = dynamicValueChoices(context).find(
      (choice) => choice.name === 'node_label',
    );
    expect(label).toMatchObject({ kind: 'label', optional: true });
  });

  it('offers no label where no single node is on screen', () => {
    expect(
      namesAt(contextFor('Sociogram', 'prompt')).some((name) =>
        name.endsWith('_label'),
      ),
    ).toBe(false);
  });

  it('chooses an option of a categorical or ordinal attribute by its id', () => {
    const closeness = dynamicValueChoices(
      contextFor('DyadCensus', 'prompt'),
    ).find((choice) => choice.name === attributeName('dyadSource', CLOSENESS));
    expect(closeness?.options).toEqual([
      {
        caseKey: optionCaseKey(VERY_CLOSE),
        value: 1,
        label: { en: 'Very close' },
      },
      {
        caseKey: optionCaseKey(NOT_CLOSE),
        value: 'not close',
        label: { en: 'Not close' },
      },
    ]);
  });

  it('gives a yes-or-no attribute its two answers, labelled where its options label them', () => {
    const choices = dynamicValueChoices(contextFor('Information', 'stageText'));
    const smokes = choices.find(
      (choice) => choice.name === attributeName('ego', SMOKES),
    );
    expect(smokes?.options).toEqual([
      { caseKey: 'true', value: true, label: undefined },
      { caseKey: 'false', value: false, label: undefined },
    ]);
    const drinks = choices.find(
      (choice) => choice.name === attributeName('ego', DRINKS),
    );
    expect(drinks?.options).toEqual([
      { caseKey: 'true', value: true, label: { en: 'Drinks' } },
      { caseKey: 'false', value: false, label: { en: 'Does not drink' } },
    ]);
  });

  it('offers a yes-or-no attribute as words only once both answers have labels', () => {
    const unshowable = Object.fromEntries(
      dynamicValueChoices(contextFor('Information', 'stageText')).map(
        (choice) => [choice.name, choice.unshowable],
      ),
    );
    expect(unshowable).toEqual({
      [attributeName('ego', NAME)]: undefined,
      [attributeName('ego', CHILDREN)]: undefined,
      [attributeName('ego', SMOKES)]: 'needsLabels',
      [attributeName('ego', VAPES)]: 'switch',
      [attributeName('ego', DRINKS)]: undefined,
    });
  });
});

describe('the node type of a node', () => {
  it('has one answer for each node type that the node can be of, by its id', () => {
    const VENUE = testTypeId('venue');
    const context: DynamicValueSiteContext = {
      ...contextFor('DyadCensus', 'prompt'),
      nodeTypesOf: () => [PERSON, VENUE],
    };
    const choices = dynamicValueChoices(context);
    expect(
      choices.find(({ name }) => name === 'dyadSource_type'),
    ).toMatchObject({
      kind: 'contextualAttribute',
      variableType: 'categorical',
      optional: false,
      numeric: false,
      options: [
        { caseKey: optionCaseKey(PERSON), value: PERSON },
        { caseKey: optionCaseKey(VENUE), value: VENUE },
      ],
    });
    // Each language has its own string, so text needs no cases by language.
    expect(
      choices.find(({ name }) => name === 'interviewLanguage')?.options,
    ).toEqual([]);
  });
});

describe('what the text of a node type’s label can show', () => {
  const context = labelValueContext({
    codebook: {
      node: {
        [PERSON]: {
          name: 'Person',
          variables: {
            [NAME_VAR]: { name: 'name', type: 'text' },
            [NODE_SECRET]: { name: 'secret', type: 'text', encrypted: true },
          },
          conditions: {
            [IS_OLD]: {
              about: 'node',
              rules: [
                {
                  id: testId('rule/is-old'),
                  type: 'node',
                  options: {
                    type: PERSON,
                    attribute: NAME_VAR,
                    operator: 'EXISTS',
                  },
                },
              ],
            },
          },
        },
      },
      edge: { [KNOWS]: { name: 'Knows' }, [LIKES]: { name: 'Likes a lot' } },
    },
    type: PERSON,
  });
  const choices = dynamicValueChoices(context);

  it('offers the node’s label and its attributes, encrypted ones included, but no ego attribute', () => {
    expect(
      choices
        .filter(
          (choice) => choice.kind === 'label' || choice.kind === 'attribute',
        )
        .map((choice) => choice.name),
    ).toEqual([
      'node_label',
      attributeName('node', NAME_VAR),
      attributeName('node', NODE_SECRET),
    ]);
    expect(choices.some((choice) => choice.role === 'ego')).toBe(false);
  });

  it('offers each condition the label declares, to be tested and never shown', () => {
    const conditions = choices.filter((choice) => choice.kind === 'condition');
    expect(conditions.map((choice) => choice.name)).toEqual([
      conditionName(IS_OLD),
    ]);
    expect(conditions.every(isFlagChoice)).toBe(true);
    expect(conditions[0]?.unshowable).toBe('switch');
  });
});
