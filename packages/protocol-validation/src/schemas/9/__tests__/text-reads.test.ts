import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import {
  conditionName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '../../../testing/fixtures.ts';
import type { ValuesCodebook } from '../codebook/values-codebook.ts';
import type { Conditions } from '../conditions.ts';
import {
  DEFAULT_NODE_LABEL,
  withDefaultNodeLabel,
} from '../default-node-label.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { asEntityAttributeReference } from '../entity-attribute-reference.ts';
import type { Functions } from '../functions.ts';
import {
  attributesReadBy,
  codebookDynamicAttributeStarts,
  networkReadThrough,
  type TextReadPlace,
  textReads,
} from '../text-reads.ts';

const PERSON = 'person';
const NICKNAME = testVariableId('nickname');
const AGE = testVariableId('age');
const REGARDING = testId('regarding');
const PRONOUN = testId('pronoun');
const TITLE = testId('title');
const INITIALS = testId('initials');
const ORDER = testId('order');
const ADULT = testId('adult');
const AGE_OF = testId('age of');

const nodeLabel = dynamicValueNameFor({ kind: 'label', role: 'node' });
const nickname = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NICKNAME,
});

const codebookWith = (
  person: NonNullable<ValuesCodebook['node']>[string],
): ValuesCodebook => ({ node: { [PERSON]: person } });

const STAGE = { kind: 'stage' } as const;
const PERSON_TEXT = { kind: 'codebook', entity: 'node', type: PERSON } as const;

const namesOf = (reads: ReturnType<typeof textReads>) =>
  reads.map(({ name }) => name);

const textAttribute = (name: string, value: string) =>
  ({ name, type: 'text', value: { value } }) as const;

describe('textReads', () => {
  it('reads the starting label’s fixed definitions', () => {
    const reads = textReads(
      [{ name: nodeLabel, place: PERSON_TEXT }],
      codebookWith(withDefaultNodeLabel({})),
    );
    const nodeNumber = reads.find(
      ({ parsed, functions }) =>
        parsed.kind === 'function' &&
        functions[parsed.id]?.function === 'nodeNumber',
    );
    expect(nodeNumber?.functions).toEqual(DEFAULT_NODE_LABEL.functions);
    expect(namesOf(reads)).toEqual(
      expect.arrayContaining([
        nodeLabel,
        ...Object.values(DEFAULT_NODE_LABEL.argumentNames),
      ]),
    );
  });

  it('reads a researcher’s label through its dynamic attributes and the values that its functions take', () => {
    const functions: Functions = {
      [INITIALS]: {
        function: 'initials',
        from: { value: dynamicAttributeName('node', TITLE) },
      },
    };
    const codebook = codebookWith({
      label: {
        en: 'Someone',
        fr: `{${dynamicAttributeName('node', PRONOUN)}}`,
      },
      dynamicAttributes: {
        [PRONOUN]: textAttribute('Pronoun', functionName(INITIALS)),
        [TITLE]: textAttribute('Title', nickname),
      },
      functions,
    });
    const reads = textReads(
      [{ name: nodeLabel, place: PERSON_TEXT }],
      codebook,
    );
    expect(namesOf(reads)).toEqual([
      nodeLabel,
      dynamicAttributeName('node', PRONOUN),
      functionName(INITIALS),
      dynamicAttributeName('node', TITLE),
      nickname,
    ]);
    // Every one is read with the node type's own definitions.
    expect(reads.every((read) => read.functions === functions)).toBe(true);
  });

  it('reads every value that a function’s parameters read, at any depth', () => {
    const EGO_TEXT = testVariableId('ego-text');
    const egoText = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: EGO_TEXT,
    });
    const NESTED = testId('nested');
    const COUNTED = testId('counted');
    const ages = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: AGE,
    });
    const functions: Functions = {
      [INITIALS]: {
        function: 'firstLetters',
        from: { value: functionName(NESTED) },
        count: { value: functionName(COUNTED) },
      },
      [NESTED]: { function: 'initials', from: { value: egoText } },
      [COUNTED]: {
        function: 'firstLetters',
        from: { value: nickname },
        count: { value: ages },
      },
    };
    expect(
      namesOf(
        textReads(
          [
            {
              name: functionName(INITIALS),
              place: { kind: 'stage', functions },
            },
          ],
          {},
        ),
      ),
    ).toEqual([
      functionName(INITIALS),
      functionName(NESTED),
      functionName(COUNTED),
      egoText,
      nickname,
      ages,
    ]);
  });

  it('reads each name once, so a definition that reads itself ends', () => {
    const codebook = codebookWith({
      label: { en: `{${dynamicAttributeName('node', TITLE)}}` },
      dynamicAttributes: {
        [TITLE]: textAttribute('Title', dynamicAttributeName('node', PRONOUN)),
        [PRONOUN]: textAttribute(
          'Pronoun',
          dynamicAttributeName('node', TITLE),
        ),
      },
    });
    expect(
      namesOf(textReads([{ name: nodeLabel, place: PERSON_TEXT }], codebook)),
    ).toEqual([
      nodeLabel,
      dynamicAttributeName('node', TITLE),
      dynamicAttributeName('node', PRONOUN),
    ]);
  });

  it('follows a condition to the functions that its rules compare, and on to their own', () => {
    const functions: Functions = {
      [AGE_OF]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'age' },
      },
      [ORDER]: { function: 'nodeNumber', about: 'node' },
    };
    const reads = textReads(
      [
        {
          name: conditionName(ADULT),
          place: {
            kind: 'stage',
            functions,
            conditions: {
              [ADULT]: {
                about: 'node',
                rules: [
                  {
                    type: 'function',
                    id: testId('rule'),
                    options: { function: AGE_OF, operator: 'EXISTS' },
                  },
                ],
              },
            },
          },
        },
      ],
      undefined,
    );
    expect(namesOf(reads)).toEqual([
      conditionName(ADULT),
      functionName(AGE_OF),
    ]);
  });

  it('reads each stage’s names with that stage’s own definitions, although two stages give one id to different functions', () => {
    const counts = (nodeType: string): Functions => ({
      [ORDER]: { function: 'numberOfNodes', nodeType },
    });
    const first = { kind: 'stage', functions: counts('person') } as const;
    const second = { kind: 'stage', functions: counts('place') } as const;
    const reads = textReads(
      [
        { name: functionName(ORDER), place: first },
        { name: functionName(ORDER), place: second },
      ],
      undefined,
    );
    expect(
      reads.map(({ parsed, functions }) =>
        parsed.kind === 'function' ? functions[parsed.id] : undefined,
      ),
    ).toEqual([
      { function: 'numberOfNodes', nodeType: 'person' },
      { function: 'numberOfNodes', nodeType: 'place' },
    ]);
  });

  it('reads nothing of the codebook for a label that a stage’s text shows, which is given', () => {
    const codebook = codebookWith(withDefaultNodeLabel({}));
    expect(
      namesOf(textReads([{ name: nodeLabel, place: STAGE }], codebook)),
    ).toEqual([nodeLabel]);
  });

  it('reads a definition only of its own entity, and of the interview', () => {
    const egoPronoun = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'ego',
      id: PRONOUN,
    });
    const egoAge = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: AGE,
    });
    const wave = dynamicValueNameFor({
      kind: 'interviewDynamicAttribute',
      id: REGARDING,
    });
    const start = dynamicValueNameFor({
      kind: 'interviewDynamicAttribute',
      id: ORDER,
    });
    const codebook: ValuesCodebook = {
      node: {
        [PERSON]: {
          dynamicAttributes: {
            // A node type's definitions have no participant, so the
            // participant's dynamic attribute reads as missing here.
            [TITLE]: {
              name: 'Title',
              type: 'text',
              value: {
                cases: [
                  {
                    conditionId: ADULT,
                    when: 'met',
                    value: { value: egoPronoun },
                  },
                  {
                    conditionId: ADULT,
                    when: 'notMet',
                    value: { value: wave },
                  },
                ],
                otherwise: { value: nickname },
              },
            },
          },
        },
      },
      ego: {
        dynamicAttributes: { [PRONOUN]: textAttribute('Pronoun', egoAge) },
      },
      interview: {
        dynamicAttributes: {
          [REGARDING]: textAttribute('Wave', start),
          [ORDER]: textAttribute('Start', 'protocolName'),
        },
      },
    };
    const names = namesOf(
      textReads(
        [{ name: dynamicAttributeName('node', TITLE), place: STAGE }],
        codebook,
      ),
    );
    expect(names).not.toContain(egoAge);
    expect(names).toEqual(expect.arrayContaining([wave, start, nickname]));
  });
});

describe('networkReadThrough', () => {
  const place = (about: 'node' | 'edge'): TextReadPlace => ({
    kind: 'stage',
    functions: {
      [ORDER]: { function: 'nodeNumber', about: 'node' },
      [AGE_OF]: { function: 'numberOfNodes', nodeType: PERSON },
      [INITIALS]: { function: 'numberOfNodes', nodeType: PERSON },
    },
    conditions: {
      [ADULT]: {
        about,
        rules: [
          {
            type: 'edge',
            id: testId('rule'),
            options: { type: 'friend', operator: 'EXISTS' },
          },
        ],
      },
    },
  });
  const readBy = (names: readonly string[], about: 'node' | 'edge' = 'node') =>
    networkReadThrough(
      textReads(
        names.map((name) => ({ name, place: place(about) })),
        undefined,
      ),
    );

  it('lists each node type that is counted once', () => {
    expect(readBy([functionName(AGE_OF), functionName(INITIALS)])).toEqual({
      edges: false,
      nodeOrder: false,
      countedTypes: [PERSON],
      countedEdgeTypes: [],
    });
  });

  it('says that Node number reads the order of the nodes', () => {
    expect(readBy([functionName(ORDER)])).toEqual({
      edges: false,
      nodeOrder: true,
      countedTypes: [],
      countedEdgeTypes: [],
    });
  });

  it('says that a rule about the edges of a node reads edges, and one about an edge on screen does not', () => {
    expect(readBy([conditionName(ADULT)]).edges).toBe(true);
    expect(readBy([conditionName(ADULT)], 'edge').edges).toBe(false);
  });
});

describe('networkReadThrough of Number of edges', () => {
  const KNOWS = 'knows';
  const KNOWN = testId('known');
  const EVERY = testId('every');
  const KNOWN_AGAIN = testId('known again');
  const functions: Functions = {
    [KNOWN]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
    [KNOWN_AGAIN]: {
      function: 'numberOfEdges',
      about: 'node',
      edgeType: KNOWS,
    },
    [EVERY]: { function: 'numberOfEdges', about: 'node' },
    [AGE_OF]: {
      function: 'add',
      values: [{ number: 1 }, { value: functionName(KNOWN) }],
    },
  };
  const conditions: Conditions = {
    [ADULT]: {
      rules: [
        {
          type: 'function',
          id: testId('rule'),
          options: { function: KNOWN, operator: 'MOST' },
        },
      ],
    },
  };
  const readsOf = (
    names: readonly string[],
    place: TextReadPlace,
    codebook?: ValuesCodebook,
  ) =>
    networkReadThrough(
      textReads(
        names.map((name) => ({ name, place })),
        codebook,
      ),
    );
  const stage: TextReadPlace = { kind: 'stage', functions, conditions };
  const counting = {
    edges: true,
    nodeOrder: false,
    countedTypes: [],
    countedEdgeTypes: [KNOWS],
  };

  it.each([
    ['a string', functionName(KNOWN)],
    ['a parameter of another function', functionName(AGE_OF)],
    ['a rule', conditionName(ADULT)],
  ])('says that edges are read through %s', (_, name) => {
    expect(readsOf([name], stage)).toEqual(counting);
  });

  it('says that edges are read through a dynamic attribute and a Label', () => {
    const codebook = codebookWith({
      label: { en: `{${dynamicAttributeName('node', TITLE)}}` },
      dynamicAttributes: {
        [TITLE]: {
          name: 'Friends',
          type: 'number',
          value: { value: functionName(KNOWN) },
        },
        [PRONOUN]: { name: 'Popular', type: 'boolean', conditionId: ADULT },
      },
      functions,
      conditions,
    });
    expect(readsOf([nodeLabel], PERSON_TEXT, codebook)).toEqual(counting);
    for (const id of [TITLE, PRONOUN]) {
      expect(
        readsOf([dynamicAttributeName('node', id)], STAGE, codebook),
      ).toEqual(counting);
    }
  });

  it('lists each edge type that is counted once, and a count of every type as undefined', () => {
    expect(
      readsOf([KNOWN, EVERY, KNOWN_AGAIN].map(functionName), stage),
    ).toEqual({ ...counting, countedEdgeTypes: [KNOWS, undefined] });
  });
});

describe('attributesReadBy', () => {
  const PLACE_NAME = testVariableId('place-name');
  const ageValue = dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: AGE,
  });
  const codebook: ValuesCodebook = {
    node: {
      [PERSON]: {
        variables: {
          [NICKNAME]: { name: 'Nickname', type: 'text' },
          [AGE]: { name: 'Age', type: 'number' },
        },
        dynamicAttributes: {
          [TITLE]: { name: 'Title', type: 'boolean', conditionId: ADULT },
        },
        conditions: {
          [ADULT]: {
            about: 'node',
            rules: [
              {
                type: 'node',
                id: testId('rule'),
                options: {
                  type: PERSON,
                  attribute: asEntityAttributeReference(NICKNAME),
                  operator: 'EXISTS',
                },
              },
            ],
          },
        },
      },
      place: { variables: { [PLACE_NAME]: { name: 'Place', type: 'text' } } },
    },
  };
  const readBy = (
    name: string,
    functions: Functions = {},
    typesOf?: () => readonly string[],
  ) =>
    attributesReadBy(
      [
        {
          name,
          place: {
            kind: 'stage',
            functions,
            ...(typesOf !== undefined && { typesOf }),
          },
        },
      ],
      codebook,
    ).map(({ role, variableId, certain, presenceOnly }) => ({
      role,
      variableId,
      certain,
      presenceOnly,
    }));

  it('reads each attribute that a search finds, not certainly, in every type that the node can be of', () => {
    const functions: Functions = {
      [INITIALS]: {
        function: 'findAttribute',
        about: 'node',
        search: { pattern: '.' },
      },
    };
    const looked = (variableId: string) => ({
      role: 'node',
      variableId,
      certain: false,
      presenceOnly: false,
    });
    expect(readBy(functionName(INITIALS), functions)).toEqual([
      looked(NICKNAME),
      looked(PLACE_NAME),
    ]);
    expect(readBy(functionName(INITIALS), functions, () => [PERSON])).toEqual([
      looked(NICKNAME),
    ]);
  });

  it('follows every parameter, and gives a value of a dynamic attribute the role that text read it by', () => {
    const functions: Functions = {
      [INITIALS]: {
        function: 'add',
        values: [{ value: functionName(ORDER) }, { number: 2 }],
      },
      [ORDER]: {
        function: 'multiply',
        values: [{ number: 2 }, { value: ageValue }],
      },
    };
    expect(readBy(functionName(INITIALS), functions)).toEqual([
      { role: 'node', variableId: AGE, certain: true, presenceOnly: false },
    ]);
  });

  it('tells an answer that is only tested for whether there is one from one that is read', () => {
    const ofSource = (kind: 'dynamicAttribute') =>
      dynamicValueNameFor({ kind, role: 'dyadSource', id: TITLE });
    expect(readBy(ofSource('dynamicAttribute'))).toEqual([
      {
        role: 'dyadSource',
        variableId: NICKNAME,
        certain: true,
        presenceOnly: true,
      },
    ]);
    // Read by one of two starts, it is read.
    expect(
      attributesReadBy(
        [
          { name: dynamicAttributeName('node', TITLE), place: STAGE },
          { name: nickname, place: STAGE },
        ],
        codebook,
      ).map(({ presenceOnly }) => presenceOnly),
    ).toEqual([false]);
  });
});

describe('codebookDynamicAttributeStarts', () => {
  it('starts at every dynamic attribute of every owner, where its value is defined', () => {
    const codebook: ValuesCodebook = {
      ego: {
        dynamicAttributes: {
          [PRONOUN]: textAttribute('Pronoun', nickname),
        },
      },
      node: {
        [PERSON]: {
          label: { en: `{${nickname}}` },
          dynamicAttributes: {
            [TITLE]: textAttribute('Title', nickname),
          },
        },
      },
      interview: {
        dynamicAttributes: { [REGARDING]: textAttribute('Wave', nickname) },
      },
    };
    expect(codebookDynamicAttributeStarts(codebook)).toEqual([
      { name: dynamicAttributeName('node', TITLE), place: PERSON_TEXT },
      {
        name: dynamicAttributeName('ego', PRONOUN),
        place: { kind: 'codebook', entity: 'ego' },
      },
      {
        name: interviewDynamicAttributeName(REGARDING),
        place: { kind: 'codebook', entity: 'interview' },
      },
    ]);
  });
});
