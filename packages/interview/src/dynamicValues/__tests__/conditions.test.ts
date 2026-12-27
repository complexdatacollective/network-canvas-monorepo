import { describe, expect, it } from 'vitest';

import { buildConnectivityIndex } from '@codaco/network-query';
import {
  type Conditions,
  ConditionsSchema,
  createProtocolObjectId,
  dynamicValueNameFor,
  type Functions,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { contentFormatFor } from '../../localization/contentFormat';
import {
  type DynamicValueFormatters,
  type DynamicValueSources,
  resolveDynamicText,
} from '../resolveDynamicText';

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const LIKES = testTypeId('likes');
const AGE = testVariableId('age');

const person = (id: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type: PERSON,
});

const edge = (id: string, from: string, to: string, type: string): NcEdge => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type,
  from,
  to,
});

const connectivity = buildConnectivityIndex(
  [person('a'), person('b'), person('c')],
  [edge('1', 'a', 'b', KNOWS), edge('2', 'a', 'c', LIKES)],
);

/** Each condition's id, by what it asks. */
const IDS = {
  adult: testId('condition adult'),
  popular: testId('condition popular'),
  gone: testId('condition gone'),
};

const EDGES = testId('function edges');
const FUNCTIONS: Functions = {
  [EDGES]: { function: 'numberOfEdges', about: 'node' },
};

const CONDITIONS: Conditions = ConditionsSchema.parse({
  [IDS.adult]: {
    rules: [
      {
        type: 'ego',
        id: createProtocolObjectId(),
        options: {
          attribute: AGE,
          operator: 'GREATER_THAN_OR_EQUAL',
          value: 18,
        },
      },
    ],
  },
  [IDS.popular]: {
    rules: [
      {
        type: 'function',
        id: createProtocolObjectId(),
        options: { function: EDGES, operator: 'MOST' },
      },
    ],
  },
});

describe('stage text that chooses its wording by a condition', () => {
  // The name text gives each condition.
  const adult = dynamicValueNameFor({
    kind: 'condition',
    conditionId: IDS.adult,
  });
  const popular = dynamicValueNameFor({
    kind: 'condition',
    conditionId: IDS.popular,
  });
  const gone = dynamicValueNameFor({
    kind: 'condition',
    conditionId: IDS.gone,
  });
  const formatters: DynamicValueFormatters = {
    format: contentFormatFor('en'),
    resolveLabel: (label) => label.en ?? '',
    booleanWords: { yes: 'Yes', no: 'No' },
    translationOf: (text) => ({ message: text.en ?? '', locale: 'en' }),
    encryptedValue: () => '🔒',
  };
  const read = (message: string, extra: Partial<DynamicValueSources>) =>
    resolveDynamicText(
      message,
      'en',
      {
        interviewValues: {},
        attributes: {},
        conditions: CONDITIONS,
        functions: FUNCTIONS,
        connectivity,
        ...extra,
      },
      formatters,
    )?.text;

  it('reads the version for a condition that is met, and the one for when it is not', () => {
    const message = `{${adult}, select, true {your work} other {your school}}{${adult}, select, false { (with a guardian)} other {}}`;
    expect(read(message, { attributes: { ego: { [AGE]: 40 } } })).toBe(
      'your work',
    );
    expect(read(message, { attributes: { ego: { [AGE]: 9 } } })).toBe(
      'your school (with a guardian)',
    );
  });

  it('nests one condition inside another', () => {
    const message = `{${adult}, select, true {{${popular}, select, true {busy adult} other {adult}}} other {child}}`;
    const about = (age: number, id: string) => ({
      attributes: { ego: { [AGE]: age }, node: {} },
      entityIds: { node: id },
      types: { node: PERSON },
    });
    expect(read(message, about(30, 'a'))).toBe('busy adult');
    expect(read(message, about(30, 'b'))).toBe('adult');
    expect(read(message, about(3, 'a'))).toBe('child');
  });

  it('reads the version for true and the one for false', () => {
    const message = `{${adult}, select, true {an adult} false {a child} other {someone}}`;
    expect(read(message, { attributes: { ego: { [AGE]: 40 } } })).toBe(
      'an adult',
    );
    expect(read(message, { attributes: { ego: { [AGE]: 9 } } })).toBe(
      'a child',
    );
  });

  it('reads a condition the stage does not declare as missing', () => {
    expect(
      read(`{${gone}, select, missing {a} true {b} false {c} other {d}}`, {}),
    ).toBe('a');
    expect(read(`{${gone}, select, true {a} other {b}}`, {})).toBe('b');
  });
});
