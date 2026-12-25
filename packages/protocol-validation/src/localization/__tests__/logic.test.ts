import { describe, expect, it } from 'vitest';

import { testId, testVariableId } from '../../__tests__/testIds.ts';
import {
  dynamicValueNameFor,
  optionCaseKey,
} from '../../schemas/9/dynamic-value-names.ts';
import {
  type ContentLogic,
  printContentDocument,
  readContentDocument,
} from '../contentDocument.ts';
import { type Logic, logicReads, logicVersions } from '../logic.ts';

const CONDITION_A = testId('condition-a');
const CONDITION_B = testId('condition-b');
const FRIEND = optionCaseKey(testId('friend'));
const FAMILY = optionCaseKey(testId('family'));

const A = dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION_A });
const B = dynamicValueNameFor({ kind: 'condition', conditionId: CONDITION_B });
const KIND = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('kind'),
});
const COUNT = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: testVariableId('children'),
});

const blockOf = (message: string): ContentLogic => {
  const [block] = readContentDocument(message).nodes;
  if (block?.kind !== 'logic') throw new Error('Not a conditional section');
  return block.logic;
};

/** Each version of a conditional section: its role, key and text. */
const blockVersions = (message: string) =>
  logicVersions(blockOf(message)).map(({ role, key, content }) => [
    role,
    key,
    printContentDocument(content),
  ]);

describe('logicVersions', () => {
  it('lists the versions of a conditions logic, each with its condition, then otherwise', () => {
    expect(
      blockVersions(
        `{${A}, select, true {First.} other {{${B}, select, false {Second.} other {Third.}}}}`,
      ),
    ).toEqual([
      ['condition', CONDITION_A, 'First.'],
      ['condition', CONDITION_B, 'Second.'],
      ['otherwise', undefined, 'Third.'],
    ]);
  });

  it('lists the versions of an answers logic: no answer, each answer, any other answer', () => {
    expect(
      blockVersions(
        `{${KIND}, select, missing {None.} ${FRIEND} {Friend.} other {Other.}}`,
      ),
    ).toEqual([
      ['missing', undefined, 'None.'],
      ['answer', FRIEND, 'Friend.'],
      ['other', undefined, 'Other.'],
    ]);
  });

  it('lists a number block’s version for each plural category, other last', () => {
    expect(
      blockVersions(
        `{${COUNT}, select, missing {None.} other {{${COUNT}, plural, other {# children} one {# child}}}}`,
      ),
    ).toEqual([
      ['missing', undefined, 'None.'],
      ['number', 'one', `{${COUNT}} child`],
      ['other', undefined, `{${COUNT}} children`],
    ]);
  });
});

describe('logicReads', () => {
  it('reads each condition once, in order, and no other value', () => {
    const logic: Logic<string> = {
      kind: 'conditions',
      versions: [
        { conditionId: CONDITION_A, when: 'met', content: 'a' },
        { conditionId: CONDITION_B, when: 'notMet', content: 'b' },
        { conditionId: CONDITION_A, when: 'notMet', content: 'c' },
      ],
      otherwise: 'd',
    };
    expect(logicReads(logic)).toEqual({
      conditionIds: [CONDITION_A, CONDITION_B],
      values: [],
    });
  });

  it('reads the attribute of an answers logic, with each case key it gives a version once', () => {
    const logic: Logic<string> = {
      kind: 'answers',
      value: KIND,
      missing: '',
      versions: [
        { caseKey: FRIEND, content: 'a' },
        { caseKey: FAMILY, content: 'b' },
        { caseKey: FRIEND, content: 'c' },
      ],
      other: '',
    };
    expect(logicReads(logic)).toEqual({
      conditionIds: [],
      values: [{ name: KIND, caseKeys: [FRIEND, FAMILY] }],
    });
  });

  it('reads the attribute of a number logic without case keys', () => {
    expect(
      logicReads(
        blockOf(
          `{${COUNT}, select, missing {} other {{${COUNT}, plural, one {x} other {y}}}}`,
        ),
      ),
    ).toEqual({
      conditionIds: [],
      values: [{ name: COUNT, caseKeys: [] }],
    });
  });
});
