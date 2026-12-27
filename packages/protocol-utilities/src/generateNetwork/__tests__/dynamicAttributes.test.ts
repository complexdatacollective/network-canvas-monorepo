import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type ContentNodes,
  printContentDocument,
  type Stage,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import {
  attributeName,
  dynamicAttributeName,
  functionName,
} from '@codaco/protocol-validation/testing';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import { field } from '../../__tests__/formContent.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';

// The generator asks the rules of a protocol as the interview does: skip logic,
// filters, side panels and the logic of forms can all compare dynamic
// attributes, the interview's values and functions.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);
const LANGUAGES = ['en', 'es'] as const;
const PEOPLE_ADDED = 6;

const PERSON = 'person';
const KNOWS = 'knows';

const NAME = testId('name');
const CLOSE = testId('close');
const HOW_OFTEN = testId('how-often');
const NICKNAME = testId('nickname');
const AGE = testId('age');
const BORN = testId('born');

const NAME_COPY = testId('dynamic/name-copy');
const IS_CLOSE = testId('dynamic/is-close');
const CLOSE_CONDITION = testId('condition/close');
const NICKNAME_COPY = testId('dynamic/nickname-copy');
const SIZE = testId('dynamic/size');
const COUNT = testId('function/count');

const attributeOf = (role: 'node' | 'ego', variableId: string) => ({
  value: attributeName(role, variableId),
});

const codebook = {
  ego: {
    variables: {
      [NICKNAME]: { name: 'nickname', type: 'text' },
      [AGE]: { name: 'age', type: 'number' },
      [BORN]: { name: 'born', type: 'datetime', component: 'DatePicker' },
    },
    dynamicAttributes: {
      [NICKNAME_COPY]: {
        name: 'nickname copy',
        type: 'text',
        value: attributeOf('ego', NICKNAME),
      },
    },
  },
  node: {
    [PERSON]: {
      color: 'node-color-seq-1',
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [CLOSE]: { name: 'close', type: 'boolean' },
        [HOW_OFTEN]: { name: 'how_often', type: 'number' },
      },
      conditions: {
        [CLOSE_CONDITION]: {
          about: 'node',
          rules: [
            {
              type: 'node',
              id: testId('rule/close'),
              options: {
                type: PERSON,
                attribute: CLOSE,
                operator: 'EXACTLY',
                value: true,
              },
            },
          ],
        },
      },
      dynamicAttributes: {
        [NAME_COPY]: {
          name: 'name copy',
          type: 'text',
          value: attributeOf('node', NAME),
        },
        [IS_CLOSE]: {
          name: 'is close',
          type: 'boolean',
          conditionId: CLOSE_CONDITION,
        },
      },
    },
  },
  edge: { [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' } },
  interview: {
    functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
    dynamicAttributes: {
      [SIZE]: {
        name: 'size',
        type: 'number',
        value: { value: functionName(COUNT) },
      },
    },
  },
} as unknown as Codebook;

const inBothLanguages = (text: string) => ({ en: text, es: text });

const form = (
  variables: string[],
  content: ContentNodes = variables.map(field),
) => ({
  title: inBothLanguages('Form'),
  content: inBothLanguages(printContentDocument(content)),
  fields: variables.map((variable) => ({
    id: `field-${variable}`,
    variable,
    prompt: inBothLanguages('Question'),
  })),
});

const stageWith = (id: string, stage: Record<string, unknown>): Stage =>
  ({ id: testId(id), label: id, ...stage }) as unknown as Stage;

const egoForm = (
  id: string,
  variables: string[],
  extra: Record<string, unknown> = {},
) => stageWith(id, { type: 'EgoForm', form: form(variables), ...extra });

const nameGenerator = (extra: Record<string, unknown> = {}) =>
  stageWith('name-generator', {
    type: 'NameGenerator',
    subject: { entity: 'node', types: [PERSON] },
    form: form([NAME, CLOSE]),
    prompts: [
      { id: testId('name-generator-prompt'), text: inBothLanguages('Who?') },
    ],
    behaviours: { minNodes: PEOPLE_ADDED, maxNodes: PEOPLE_ADDED },
    ...extra,
  });

const alterForm = (extra: Record<string, unknown> = {}) =>
  stageWith('alter-form', {
    type: 'AlterForm',
    subject: { entity: 'node', types: [PERSON] },
    form: form([HOW_OFTEN]),
    ...extra,
  });

const rule = (
  type: 'node' | 'edge' | 'ego' | 'interview' | 'function' | 'contextual',
  options: Record<string, unknown>,
) => ({
  rules: [{ type, id: testId(`rule/${JSON.stringify(options)}`), options }],
});

const run = (
  stages: Stage[],
  seed: number,
  {
    formLanguage = 'en',
    ...config
  }: {
    formLanguage?: string;
    today?: string;
    censusEdgeProbability?: { min: number; max: number };
  } = {},
) =>
  generateNetwork({
    interviewId: 'interview-1',
    protocolName: 'Study',
    codebook,
    stages,
    seed,
    formLanguage,
    localization: { defaultLocale: 'en', locales: [...LANGUAGES] },
    respectSkipLogicAndFiltering: true,
    config: { ...config, networkPanelAddProbability: 1 },
  }).network;

const hasAnA = (answer: unknown) =>
  typeof answer === 'string' && answer.includes('a');

const answers = ({ [entityAttributesProperty]: attributes }: NcNode) =>
  attributes;

describe('generateNetwork with rules about dynamic attributes', () => {
  it('reads a Text one of the participant in skip logic, the same in each language', () => {
    const containsA = rule('ego', {
      attribute: NICKNAME_COPY,
      operator: 'CONTAINS',
      value: 'a',
    });
    for (const formLanguage of LANGUAGES) {
      const outcomes = SEEDS.map((seed) => {
        const { ego } = run(
          [
            egoForm('nickname', [NICKNAME]),
            egoForm('age', [AGE], {
              skipLogic: { action: 'SHOW', filter: containsA },
            }),
          ],
          seed,
          { formLanguage },
        );
        const { [NICKNAME]: nickname, [AGE]: age } =
          ego[entityAttributesProperty];
        const matches = hasAnA(nickname);
        expect(age !== undefined).toBe(matches);
        return matches;
      });
      expect(new Set(outcomes)).toEqual(new Set([true, false]));
    }
  });

  it('reads a Text one of each node in a stage filter, the same in each language', () => {
    const filter = rule('node', {
      type: PERSON,
      attribute: NAME_COPY,
      operator: 'CONTAINS',
      value: 'a',
    });
    for (const formLanguage of LANGUAGES) {
      const outcomes = SEEDS.flatMap((seed) =>
        run([nameGenerator(), alterForm({ filter })], seed, {
          formLanguage,
        }).nodes.map((node) => {
          const { [NAME]: name, [HOW_OFTEN]: howOften } = answers(node);
          const matches = hasAnA(name);
          expect(howOften !== undefined).toBe(matches);
          return matches;
        }),
      );
      expect(new Set(outcomes)).toEqual(new Set([true, false]));
    }
  });

  it.each([
    ['interviewId', 'interview-1'],
    ['protocolName', 'Study'],
    ['interviewLanguage', 'es'],
  ])('compares %s in skip logic', (attribute, value) => {
    const showWhen = (compared: string) => ({
      action: 'SHOW',
      filter: rule('contextual', {
        attribute,
        operator: 'EXACTLY',
        value: compared,
      }),
    });
    const { ego } = run(
      [
        egoForm('same', [NICKNAME], { skipLogic: showWhen(value) }),
        egoForm('other', [AGE], { skipLogic: showWhen('other') }),
      ],
      1,
      { formLanguage: 'es' },
    );
    expect(ego[entityAttributesProperty]).toHaveProperty(NICKNAME);
    expect(ego[entityAttributesProperty]).not.toHaveProperty(AGE);
  });

  it('works out an interview value from the network as it is at each stage', () => {
    const sizeIs = (value: number) => ({
      action: 'SHOW',
      filter: rule('interview', {
        attribute: SIZE,
        operator: 'EXACTLY',
        value,
      }),
    });
    const { ego, nodes } = run(
      [
        egoForm('before', [NICKNAME], { skipLogic: sizeIs(0) }),
        nameGenerator(),
        alterForm({ skipLogic: sizeIs(PEOPLE_ADDED) }),
        egoForm('after', [AGE], { skipLogic: sizeIs(0) }),
      ],
      1,
    );
    expect(ego[entityAttributesProperty]).toHaveProperty(NICKNAME);
    expect(ego[entityAttributesProperty]).not.toHaveProperty(AGE);
    expect(nodes).toHaveLength(PEOPLE_ADDED);
    for (const node of nodes) expect(answers(node)).toHaveProperty(HOW_OFTEN);
  });

  it('works one out again after a form changes the answer that it reads', () => {
    // The same form asks the answer, then shows a field by the dynamic
    // attribute that reads it.
    const whenClose: ContentNodes = [
      field(CLOSE),
      {
        kind: 'logic',
        logic: {
          kind: 'answers',
          value: dynamicAttributeName('node', IS_CLOSE),
          missing: [],
          versions: [{ caseKey: TRUE_CASE, content: [field(HOW_OFTEN)] }],
          other: [],
        },
      },
    ];
    const outcomes = SEEDS.flatMap((seed) =>
      run(
        [
          nameGenerator({ form: form([NAME]) }),
          alterForm({ form: form([CLOSE, HOW_OFTEN], whenClose) }),
        ],
        seed,
      ).nodes.map((node) => {
        const { [CLOSE]: close, [HOW_OFTEN]: howOften } = answers(node);
        expect(howOften !== undefined).toBe(close);
        return close;
      }),
    );
    expect(new Set(outcomes)).toEqual(new Set([true, false]));
  });

  it('counts the people added so far while a name generator adds people', () => {
    const fromTheFourth: ContentNodes = [
      field(NAME),
      {
        kind: 'logic',
        logic: {
          kind: 'conditions',
          versions: [
            {
              conditionId: testId('condition/three-people'),
              when: 'met',
              content: [field(HOW_OFTEN)],
            },
          ],
          otherwise: [],
        },
      },
    ];
    const { nodes } = run(
      [
        nameGenerator({
          form: form([NAME, HOW_OFTEN], fromTheFourth),
          conditions: {
            [testId('condition/three-people')]: rule('interview', {
              attribute: SIZE,
              operator: 'GREATER_THAN_OR_EQUAL',
              value: 3,
            }),
          },
        }),
      ],
      1,
    );
    expect(nodes.map((node) => answers(node)[HOW_OFTEN] !== undefined)).toEqual(
      [false, false, false, true, true, true],
    );
  });
});

describe('generateNetwork with rules about edges', () => {
  const census = stageWith('census', {
    type: 'DyadCensus',
    prompts: [
      {
        id: testId('census-prompt'),
        text: inBothLanguages('Do they know each other?'),
        createEdge: KNOWS,
        nodeTypes: [PERSON],
      },
    ],
  });
  const knowsSomeone = rule('edge', { type: KNOWS, operator: 'EXISTS' });
  const EDGES = testId('function/edges');
  const counting = {
    [EDGES]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
  };

  it('reads them in skip logic, as the network is at the stage', () => {
    const age = egoForm('age', [AGE], {
      skipLogic: { action: 'SHOW', filter: knowsSomeone },
    });
    const ageAfter = (stages: Stage[]) =>
      run([...stages, age], 1, { censusEdgeProbability: { min: 1, max: 1 } })
        .ego[entityAttributesProperty][AGE];
    expect(ageAfter([nameGenerator()])).toBeUndefined();
    expect(ageAfter([nameGenerator(), census])).toBeTypeOf('number');
  });

  it.each([
    ['a rule about edges', { about: 'node', ...knowsSomeone }, {}],
    [
      'Number of edges',
      rule('function', {
        function: EDGES,
        operator: 'GREATER_THAN',
        value: 0,
      }),
      { functions: counting },
    ],
  ])(
    'reads the edges of each person in the logic of a form, by %s',
    (_name, knows, extra) => {
      const condition = testId('condition/knows-someone');
      const whenKnowsSomeone: ContentNodes = [
        {
          kind: 'logic',
          logic: {
            kind: 'conditions',
            versions: [
              {
                conditionId: condition,
                when: 'met',
                content: [field(HOW_OFTEN)],
              },
            ],
            otherwise: [],
          },
        },
      ];
      const outcomes = SEEDS.flatMap((seed) => {
        const { nodes, edges } = run(
          [
            nameGenerator(),
            census,
            alterForm({
              form: form([HOW_OFTEN], whenKnowsSomeone),
              conditions: { [condition]: knows },
              ...extra,
            }),
          ],
          seed,
          { censusEdgeProbability: { min: 0.2, max: 0.2 } },
        );
        return nodes.map((node) => {
          const matches = edges.some(
            ({ from, to }) => from === node._uid || to === node._uid,
          );
          expect(answers(node)[HOW_OFTEN] !== undefined).toBe(matches);
          return matches;
        });
      });
      expect(new Set(outcomes)).toEqual(new Set([true, false]));
    },
  );

  it('keeps the people with the most edges in a stage filter', () => {
    const { nodes, edges } = run(
      [
        nameGenerator(),
        census,
        alterForm({
          filter: rule('function', { function: EDGES, operator: 'MOST' }),
          functions: counting,
        }),
      ],
      1,
      { censusEdgeProbability: { min: 0.4, max: 0.4 } },
    );
    const degrees = nodes.map(
      ({ _uid }) =>
        edges.filter(({ from, to }) => from === _uid || to === _uid).length,
    );
    const most = Math.max(...degrees);
    expect(Math.min(...degrees)).toBeLessThan(most);
    expect(nodes.map((node) => answers(node)[HOW_OFTEN] !== undefined)).toEqual(
      degrees.map((degree) => degree === most),
    );
  });
});

describe('generateNetwork with rules about functions of the stage', () => {
  const TWICE_NUMBER = testId('function/twice-node-number');
  const YEARS = testId('function/years');
  const firstTwo = rule('function', {
    function: TWICE_NUMBER,
    operator: 'LESS_THAN',
    value: 6,
  });
  const functions = {
    [TWICE_NUMBER]: {
      function: 'multiply',
      values: [{ value: 'node_number' }, { number: 2 }],
    },
  };

  it('reads them in a stage filter', () => {
    const { nodes } = run(
      [nameGenerator(), alterForm({ filter: firstTwo, functions })],
      1,
    );
    expect(nodes.map((node) => answers(node)[HOW_OFTEN] !== undefined)).toEqual(
      [true, true, false, false, false, false],
    );
  });

  it('reads them in the filter of a side panel', () => {
    const prompt = testId('panel-prompt');
    const { nodes } = run(
      [
        nameGenerator(),
        stageWith('panel-stage', {
          type: 'NameGenerator',
          subject: { entity: 'node', types: [PERSON] },
          form: form([NAME]),
          functions,
          prompts: [{ id: prompt, text: inBothLanguages('Who else?') }],
          panels: [
            {
              id: testId('panel'),
              title: inBothLanguages('People'),
              dataSource: 'existing',
              filter: firstTwo,
            },
          ],
        }),
      ],
      1,
    );
    expect(
      nodes
        .slice(0, PEOPLE_ADDED)
        .map((node) => (node.promptIDs ?? []).includes(prompt)),
    ).toEqual([true, true, false, false, false, false]);
  });

  /** A form for an adult, by the date of birth 15 June 2000. */
  const adult = egoForm('age', [AGE], {
    functions: {
      [YEARS]: { function: 'yearsSince', date: { date: '2000-06-15' } },
    },
    skipLogic: {
      action: 'SHOW',
      filter: rule('function', {
        function: YEARS,
        operator: 'GREATER_THAN_OR_EQUAL',
        value: 18,
      }),
    },
  });
  const ageOn = (today?: string) =>
    run([adult], 1, { today }).ego[entityAttributesProperty][AGE];

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('reads today’s date as the configuration gives it', () => {
    expect(ageOn('2018-06-14')).toBeUndefined();
    expect(ageOn('2018-06-15')).toBeTypeOf('number');
  });

  it.each([
    // It is 15 June in UTC, and still 14 June in Chicago.
    ['America/Chicago', '2018-06-15T02:00:00Z', false],
    // It is 14 June in UTC, and already 15 June in Auckland.
    ['Pacific/Auckland', '2018-06-14T20:00:00Z', true],
  ])(
    'reads today’s date as the date of the device in %s',
    (timeZone, now, isAdult) => {
      vi.stubEnv('TZ', timeZone);
      vi.useFakeTimers({ now: new Date(now) });
      expect(ageOn() !== undefined).toBe(isAdult);
    },
  );
});
