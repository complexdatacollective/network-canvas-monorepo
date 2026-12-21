import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../../__tests__/testIds.ts';
import {
  DEFAULT_NODE_LABEL,
  withDefaultNodeLabel,
} from '../default-node-label.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import type { Functions } from '../functions.ts';
import {
  codebookDynamicAttributeStarts,
  type TextReadsCodebook,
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
const dynamic = (id: string) =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id });
const functionName = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });
const conditionName = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

const codebookWith = (
  person: NonNullable<TextReadsCodebook['node']>[string],
): TextReadsCodebook => ({ node: { [PERSON]: person } });

const STAGE = { kind: 'stage' } as const;
const PERSON_TEXT = { kind: 'codebook', entity: 'node', type: PERSON } as const;

const namesOf = (reads: ReturnType<typeof textReads>) =>
  reads.map(({ name }) => name);

describe('textReads', () => {
  it('reads the starting Label’s fixed definitions where a dynamic attribute shows the Label', () => {
    // A Dyad Census prompt "Regarding {node_label}", written as a dynamic
    // attribute of a type that has the starting Label.
    const codebook = codebookWith(
      withDefaultNodeLabel({
        dynamicAttributes: {
          [REGARDING]: { name: 'Regarding', text: { en: `{${nodeLabel}}` } },
        },
      }),
    );
    const reads = textReads(
      [{ name: dynamic(REGARDING), place: STAGE }],
      codebook,
    );
    const nodeNumber = reads.find(
      ({ parsed, functions }) =>
        parsed.kind === 'function' &&
        functions[parsed.id]?.function === 'nodeNumber',
    );
    expect(nodeNumber?.functions).toEqual(DEFAULT_NODE_LABEL.functions);
    expect(namesOf(reads)).toEqual(
      expect.arrayContaining([
        dynamic(REGARDING),
        nodeLabel,
        ...Object.values(DEFAULT_NODE_LABEL.argumentNames),
      ]),
    );
  });

  it('reads a researcher’s Label through its dynamic attributes and the values its functions take', () => {
    const functions: Functions = {
      [INITIALS]: { function: 'initials', from: { value: dynamic(TITLE) } },
    };
    const codebook = codebookWith({
      label: { en: `{${dynamic(PRONOUN)}}` },
      dynamicAttributes: {
        [PRONOUN]: {
          name: 'Pronoun',
          text: { fr: `{${functionName(INITIALS)}}` },
        },
        [TITLE]: { name: 'Title', text: { en: `Dear {${nickname}}` } },
      },
      functions,
    });
    const reads = textReads(
      [{ name: nodeLabel, place: PERSON_TEXT }],
      codebook,
    );
    expect(namesOf(reads)).toEqual([
      nodeLabel,
      dynamic(PRONOUN),
      functionName(INITIALS),
      dynamic(TITLE),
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
    const SEARCH = testId('search');
    const COUNTED = testId('counted');
    const ages = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: AGE,
    });
    const functions: Functions = {
      [INITIALS]: {
        function: 'firstLetters',
        from: { value: functionName(SEARCH) },
        count: { value: functionName(COUNTED) },
      },
      [SEARCH]: {
        function: 'findAttribute',
        about: 'node',
        search: { value: egoText },
      },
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
      functionName(SEARCH),
      functionName(COUNTED),
      egoText,
      nickname,
      ages,
    ]);
  });

  it('reads each name once, so a definition that shows itself ends', () => {
    const codebook = codebookWith({
      label: { en: `{${dynamic(TITLE)}}` },
      dynamicAttributes: {
        [TITLE]: {
          name: 'Title',
          text: { en: `{${nodeLabel}} {${nickname}}` },
        },
      },
    });
    expect(
      namesOf(textReads([{ name: nodeLabel, place: PERSON_TEXT }], codebook)),
    ).toEqual([nodeLabel, dynamic(TITLE), nickname]);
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

  it('reads a codebook entity type’s text only of its own entity', () => {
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
    const codebook: TextReadsCodebook = {
      node: {
        [PERSON]: {
          dynamicAttributes: {
            // Codebook text has no participant on screen, so the
            // participant's dynamic attribute reads as missing here.
            [TITLE]: {
              name: 'Title',
              text: { en: `{${egoPronoun}} {${nickname}}` },
            },
          },
        },
      },
      ego: {
        dynamicAttributes: {
          [PRONOUN]: { name: 'Pronoun', text: { en: `{${egoAge}}` } },
        },
      },
    };
    expect(
      namesOf(textReads([{ name: dynamic(TITLE), place: STAGE }], codebook)),
    ).toEqual([dynamic(TITLE), egoPronoun, nickname]);
  });
});

describe('codebookDynamicAttributeStarts', () => {
  it('starts at every dynamic attribute of every entity type, where its text is written', () => {
    const codebook: TextReadsCodebook = {
      ego: {
        dynamicAttributes: {
          [PRONOUN]: { name: 'Pronoun', text: { en: 'they' } },
        },
      },
      node: {
        [PERSON]: {
          label: { en: `{${nickname}}` },
          dynamicAttributes: {
            [TITLE]: { name: 'Title', text: { en: `{${AGE}}` } },
          },
        },
      },
    };
    expect(codebookDynamicAttributeStarts(codebook)).toEqual([
      {
        name: dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'ego',
          id: PRONOUN,
        }),
        place: { kind: 'codebook', entity: 'ego' },
      },
      { name: dynamic(TITLE), place: PERSON_TEXT },
    ]);
  });
});
