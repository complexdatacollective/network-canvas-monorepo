import { describe, expect, it } from 'vitest';

import type { Codebook } from '@codaco/protocol-validation';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { withCodebookTypes } from '../externalData';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const SCORE = testVariableId('score');
const STUDENT = testVariableId('student');
const BORN = testVariableId('born');
// A layout, whose positions are stored under its id.
const SPOT = testId('spot');
const PET = testVariableId('pet');
const LEVEL = testVariableId('level');

const variables: NonNullable<
  NonNullable<Codebook['node']>[string]['variables']
> = {
  [NAME]: { name: 'name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
  [SCORE]: { name: 'score', type: 'scalar' },
  [STUDENT]: { name: 'student', type: 'boolean' },
  [BORN]: { name: 'born', type: 'datetime' },
  [PET]: {
    name: 'pet',
    type: 'categorical',
    options: [
      { id: testId('cat'), label: { en: 'Cat' }, value: 'cat' },
      { id: testId('dog'), label: { en: 'Dog' }, value: 'dog' },
    ],
  },
  [LEVEL]: {
    name: 'level',
    type: 'ordinal',
    options: [
      { id: testId('low'), label: { en: 'Low' }, value: 'low' },
      { id: testId('high'), label: { en: 'High' }, value: 'high' },
    ],
  },
};

const layouts: NonNullable<Codebook['layouts']> = {
  [SPOT]: { name: 'spot' },
};

const node = (attributes: NcNode[typeof entityAttributesProperty]): NcNode => ({
  _uid: 'row',
  type: PERSON,
  [entityAttributesProperty]: attributes,
});

const typed = (file: string, attributes: NcNode['attributes']) =>
  withCodebookTypes(file, [node(attributes)], variables, layouts)[0]![
    entityAttributesProperty
  ];

describe('withCodebookTypes', () => {
  it("reads each CSV value as its attribute's type", () => {
    expect(
      typed('roster.csv', {
        [NAME]: 'Ada',
        [AGE]: '36',
        [SCORE]: '0.5',
        [STUDENT]: 'TRUE',
        [BORN]: '1990-04-01',
      }),
    ).toEqual({
      [NAME]: 'Ada',
      [AGE]: 36,
      [SCORE]: 0.5,
      [STUDENT]: true,
      [BORN]: '1990-04-01',
    });
  });

  it('reads a number column as text when its attribute is text', () => {
    expect(typed('roster.csv', { [NAME]: '42' })).toEqual({ [NAME]: '42' });
  });

  it('leaves out a value that its attribute cannot store, so the rest of the roster still loads', () => {
    expect(
      typed('roster.csv', {
        [NAME]: 'Ama',
        [AGE]: 'Ama',
        [SCORE]: 'high',
        [STUDENT]: 'yes',
        [BORN]: 'soon',
        [SPOT]: 'Ama',
        [PET]: '["cat","fish"]',
      }),
    ).toEqual({ [NAME]: 'Ama' });
    expect(
      typed('roster.json', { [AGE]: '36', [SPOT]: 'Ama', [PET]: ['fish'] }),
    ).toEqual({});
  });

  it('reads a position and the options that a value names', () => {
    expect(
      typed('roster.csv', { [SPOT]: '{"x":0.5,"y":0.25}', [PET]: '["cat"]' }),
    ).toEqual({ [SPOT]: { x: 0.5, y: 0.25 }, [PET]: ['cat'] });
    expect(
      typed('roster.json', { [SPOT]: { x: 1, y: 2 }, [PET]: ['dog'] }),
    ).toEqual({ [SPOT]: { x: 1, y: 2 }, [PET]: ['dog'] });
  });

  // During the interview a categorical answer is a list of the options
  // chosen and an ordinal answer is the one option chosen, and a rule reads a
  // roster node's answer as it reads one given during the interview.
  it('gives a categorical or ordinal answer the shape that it has during the interview', () => {
    expect(typed('roster.csv', { [PET]: 'cat', [LEVEL]: '["low"]' })).toEqual({
      [PET]: ['cat'],
      [LEVEL]: 'low',
    });
    expect(typed('roster.json', { [PET]: 'dog', [LEVEL]: ['high'] })).toEqual({
      [PET]: ['dog'],
      [LEVEL]: 'high',
    });
    // A list that names two options does not suit an ordinal attribute.
    expect(
      typed('roster.csv', { [NAME]: 'Ada', [LEVEL]: '["low","high"]' }),
    ).toEqual({ [NAME]: 'Ada' });
    expect(typed('roster.json', { [LEVEL]: ['low', 'high'] })).toEqual({});
  });

  it('gives an option whose value is a number too large to be finite', () => {
    const [read] = withCodebookTypes(
      'people.csv',
      [node({ [LEVEL]: '1e999' })],
      {
        [LEVEL]: {
          name: 'level',
          type: 'ordinal',
          options: [
            { id: testId('low'), label: { en: 'Low' }, value: 'low' },
            { id: testId('huge'), label: { en: 'Huge' }, value: '1e999' },
          ],
        },
      },
    );
    expect(read?.[entityAttributesProperty]).toEqual({ [LEVEL]: '1e999' });
  });

  it('leaves out a blank CSV cell, which is no answer', () => {
    expect(typed('roster.csv', { [NAME]: 'Ada', [AGE]: '' })).toEqual({
      [NAME]: 'Ada',
    });
  });

  it("keeps a JSON network's typed answers as they are", () => {
    expect(typed('roster.json', { [AGE]: 36, [STUDENT]: false })).toEqual({
      [AGE]: 36,
      [STUDENT]: false,
    });
  });

  it('leaves out a value under an id that names no attribute', () => {
    expect(typed('roster.csv', { [NAME]: 'Ada', deleted: 'x' })).toEqual({
      [NAME]: 'Ada',
    });
    expect(typed('roster.json', { [NAME]: 'Ada', deleted: 'x' })).toEqual({
      [NAME]: 'Ada',
    });
  });

  it('never reads an id from the prototype', () => {
    expect(typed('roster.json', { constructor: 'x' })).toEqual({});
  });
});
