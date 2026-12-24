import { describe, expect, it } from 'vitest';

import { formDocumentReading } from '@codaco/network-query';
import {
  type Conditions,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  type Functions,
  type LogicInputs,
  shownFieldIds,
  type ValuesCodebook,
  type Variable,
} from '@codaco/protocol-validation';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { type FormLogicPlace, settleLockedLogic } from '../lockedLogic';

const NAME = testVariableId('name');
const AGE = testVariableId('age');
const NOTE = testVariableId('note');
const MORE = testVariableId('more');
const OTHER = testVariableId('other');

const variables: Record<string, Variable> = {
  [NAME]: { name: 'name', type: 'text', component: 'Text', encrypted: true },
  [AGE]: { name: 'age', type: 'number', component: 'Number' },
  [NOTE]: { name: 'note', type: 'text', component: 'Text' },
  [MORE]: { name: 'more', type: 'text', component: 'Text' },
  [OTHER]: { name: 'other', type: 'text', component: 'Text' },
};

const fieldId = (variable: string) => testId(`field ${variable}`);
const field = (variable: string) => fieldBlockMarkdown(fieldId(variable));

const nodeRule = (attribute: string, operator: string, value?: unknown) => ({
  type: 'node',
  id: testId(`rule ${attribute} ${operator}`),
  options: {
    type: testTypeId('person'),
    attribute,
    operator,
    ...(value !== undefined && { value }),
  },
});

const NAMED = testId('named');
const ADULT_NAMED = testId('adult and named');
const ADULT = testId('adult');
const HAS_NOTE = testId('has note');
const HAS_INITIAL = testId('has initial');
const FIRST_LETTER = testId('first letter');

const conditions = {
  [NAMED]: { about: 'node', join: 'AND', rules: [nodeRule(NAME, 'EXISTS')] },
  // Reads the locked name beside an answer that is not locked.
  [ADULT_NAMED]: {
    about: 'node',
    join: 'AND',
    rules: [
      nodeRule(AGE, 'GREATER_THAN_OR_EQUAL', 18),
      nodeRule(NAME, 'EXISTS'),
    ],
  },
  [ADULT]: {
    about: 'node',
    join: 'AND',
    rules: [nodeRule(AGE, 'GREATER_THAN_OR_EQUAL', 18)],
  },
  [HAS_NOTE]: { about: 'node', join: 'AND', rules: [nodeRule(NOTE, 'EXISTS')] },
  // Reads the locked name through a function: whether it gives a result,
  // the only question that a rule can ask of one that reads an encrypted
  // answer.
  [HAS_INITIAL]: {
    about: 'node',
    join: 'AND',
    rules: [
      {
        type: 'function',
        id: testId('initial rule'),
        options: { function: FIRST_LETTER, operator: 'EXISTS' },
      },
    ],
  },
} as unknown as Conditions;

const functions = {
  [FIRST_LETTER]: {
    function: 'firstLetters',
    from: {
      value: dynamicValueNameFor({
        kind: 'attribute',
        role: 'node',
        variableId: NAME,
      }),
    },
    count: { number: 1 },
  },
} as unknown as Functions;

const PERSON = testTypeId('person');
const FAMILIAR = testId('familiar');

/** The person type: whether somebody has a name, as a dynamic attribute. */
const codebook: ValuesCodebook = {
  node: {
    [PERSON]: {
      variables,
      conditions,
      dynamicAttributes: {
        [FAMILIAR]: {
          name: 'familiar',
          type: 'boolean',
          conditionId: NAMED,
        },
      },
    },
  },
};

const place: FormLogicPlace = {
  subject: { entity: 'node', type: PERSON },
  codebook,
  conditions,
  functions,
};

const showIf = (conditionId: string, content: string) =>
  `{${dynamicValueNameFor({ kind: 'condition', conditionId })}, select, true {${content}} other {}}`;

const readingOf = (...blocks: string[]) =>
  formDocumentReading(
    {
      fields: Object.keys(variables).map((variable) => ({
        id: fieldId(variable),
        variable,
      })),
    },
    { text: blocks.join('\n\n'), locale: 'en' },
  );

/** Logic that finds no condition met and every value missing. */
const NOTHING_MET: LogicInputs = {
  conditionMet: () => false,
  valueOf: () => ({ missing: true }),
  locale: 'en',
};

describe('settleLockedLogic', () => {
  it('leaves a document whose logic reads no locked answer as it is', () => {
    const reading = readingOf(field(NAME), showIf(ADULT, field(NOTE)));

    const settled = settleLockedLogic(reading, place, [NAME]);

    expect(settled.reading).toBe(reading);
    expect([...settled.undecided]).toEqual([]);
    expect(settleLockedLogic(reading, place, []).reading).toBe(reading);
  });

  it('locks every question inside logic that reads a locked answer, and shows each of them', () => {
    const reading = readingOf(
      field(NAME),
      showIf(NAMED, `${field(NOTE)}\n\n${showIf(ADULT, field(MORE))}`),
      field(OTHER),
    );

    const settled = settleLockedLogic(reading, place, [NAME]);

    expect([...settled.undecided].toSorted()).toEqual(
      [fieldId(NOTE), fieldId(MORE)].toSorted(),
    );
    // Logic that reads only answers that are not locked is still decided.
    expect(shownFieldIds(settled.reading.nodes, NOTHING_MET)).toEqual([
      fieldId(NAME),
      fieldId(NOTE),
      fieldId(OTHER),
    ]);
  });

  it('cannot decide a condition that reads a locked answer beside others', () => {
    const settled = settleLockedLogic(
      readingOf(field(NAME), showIf(ADULT_NAMED, field(NOTE))),
      place,
      [NAME],
    );

    expect([...settled.undecided]).toEqual([fieldId(NOTE)]);
  });

  it('cannot decide a condition that reads a locked answer through a function', () => {
    const settled = settleLockedLogic(
      readingOf(field(NAME), showIf(HAS_INITIAL, field(NOTE))),
      place,
      [NAME],
    );

    expect([...settled.undecided]).toEqual([fieldId(NOTE)]);
  });

  it('cannot decide logic that reads a locked answer through a dynamic attribute', () => {
    const familiar = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: FAMILIAR,
    });
    const settled = settleLockedLogic(
      readingOf(
        field(NAME),
        `{${familiar}, select, missing {} true {${field(NOTE)}} other {${field(MORE)}}}`,
      ),
      place,
      [NAME],
    );

    expect([...settled.undecided].toSorted()).toEqual(
      [fieldId(NOTE), fieldId(MORE)].toSorted(),
    );
    expect(shownFieldIds(settled.reading.nodes, NOTHING_MET)).toEqual([
      fieldId(NAME),
      fieldId(NOTE),
      fieldId(MORE),
    ]);
  });

  it('locks a question whose logic reads the answer to a question that is locked in turn', () => {
    const settled = settleLockedLogic(
      readingOf(
        // Read before the question whose answer it reads is placed.
        showIf(HAS_NOTE, field(MORE)),
        field(NAME),
        showIf(NAMED, field(NOTE)),
      ),
      place,
      [NAME],
    );

    expect([...settled.undecided].toSorted()).toEqual(
      [fieldId(NOTE), fieldId(MORE)].toSorted(),
    );
    expect(shownFieldIds(settled.reading.nodes, NOTHING_MET)).toEqual([
      fieldId(MORE),
      fieldId(NAME),
      fieldId(NOTE),
    ]);
  });

  it('shows every version of logic that reads a locked answer', () => {
    const settled = settleLockedLogic(
      readingOf(
        field(NAME),
        `{${dynamicValueNameFor({ kind: 'condition', conditionId: NAMED })}, select, true {${field(NOTE)}} other {${field(MORE)}}}`,
      ),
      place,
      [NAME],
    );

    expect(shownFieldIds(settled.reading.nodes, NOTHING_MET)).toEqual([
      fieldId(NAME),
      fieldId(NOTE),
      fieldId(MORE),
    ]);
  });
});
