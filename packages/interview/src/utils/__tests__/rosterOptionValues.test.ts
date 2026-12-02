import { describe, expect, it } from 'vitest';

import { type Codebook } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import { testTypeId, testVariableId } from '../../__tests__/testIds';
import { withCodebookTypes } from '../externalData';

const PERSON = testTypeId('person');
const LIKES = testVariableId('likes');
const RANK = testVariableId('rank');

// Schema 9 renames option values that are not valid names ("Yes " becomes
// "Yes", "1" merges into 1) but leaves roster files as they were, so a roster
// written before the upgrade still has to land on the renamed options.
const codebook = {
  node: {
    [PERSON]: withDefaultNodeLabel({
      name: 'Person',
      color: 'node-color-seq-1',
      variables: {
        [LIKES]: {
          name: 'likes',
          type: 'categorical',
          options: [
            { label: 'Yes', value: 'Yes' },
            { label: 'One', value: 1 },
          ],
        },
        [RANK]: {
          name: 'rank',
          type: 'ordinal',
          options: [
            { label: 'High', value: 'High' },
            { label: 'Low', value: 'Low' },
          ],
        },
      },
    }),
  },
} as unknown as Codebook;

const row = (attributes: Record<string, unknown>) =>
  ({
    _uid: 'a',
    type: PERSON,
    [entityAttributesProperty]: attributes,
  }) as unknown as NcNode;

const read = (
  file: string,
  attributes: Record<string, unknown>,
  variables = codebook.node![PERSON]!.variables,
) =>
  withCodebookTypes(file, [row(attributes)], variables)[0]![
    entityAttributesProperty
  ];

const typed = (attributes: Record<string, unknown>) =>
  read('roster.csv', attributes);

describe('roster option values renamed by the schema 9 upgrade', () => {
  it('reads a categorical cell spelled as the option was before', () => {
    expect(typed({ [LIKES]: '["Yes ","1"]' })).toEqual({ [LIKES]: ['Yes', 1] });
  });

  it('reads a number cell as the text option it merged into', () => {
    const textFirst = {
      node: {
        [PERSON]: {
          ...codebook.node![PERSON]!,
          variables: {
            [LIKES]: {
              name: 'likes',
              type: 'categorical',
              options: [{ label: 'One', value: '1' }],
            },
          },
        },
      },
    } as unknown as Codebook;
    expect(
      read(
        'roster.csv',
        { [LIKES]: '[1]' },
        textFirst.node![PERSON]!.variables,
      ),
    ).toEqual({ [LIKES]: ['1'] });
  });

  it('reads a boolean cell as the text option a legacy boolean became', () => {
    const legacyBoolean = {
      node: {
        [PERSON]: {
          ...codebook.node![PERSON]!,
          variables: {
            [LIKES]: {
              name: 'likes',
              type: 'categorical',
              options: [
                { label: 'Yes', value: 'true' },
                { label: 'No', value: 'false' },
              ],
            },
            [RANK]: {
              name: 'rank',
              type: 'ordinal',
              options: [{ label: 'Yes', value: 'true' }],
            },
          },
        },
      },
    } as unknown as Codebook;
    const readLegacy = (file: string, attributes: Record<string, unknown>) =>
      read(file, attributes, legacyBoolean.node![PERSON]!.variables);

    expect(
      readLegacy('roster.csv', { [LIKES]: '[true,false]', [RANK]: 'true' }),
    ).toEqual({ [LIKES]: ['true', 'false'], [RANK]: 'true' });
    expect(
      readLegacy('roster.json', { [LIKES]: [true], [RANK]: true }),
    ).toEqual({
      [LIKES]: ['true'],
      [RANK]: 'true',
    });
  });

  it('reads an ordinal cell spelled as the option was before', () => {
    expect(typed({ [RANK]: ' Low\t' })).toEqual({ [RANK]: 'Low' });
  });

  it('reads a JSON roster answer spelled as the option was before', () => {
    expect(
      read('roster.json', { [LIKES]: ['Yes ', '1'], [RANK]: ' Low' }),
    ).toEqual({ [LIKES]: ['Yes', 1], [RANK]: 'Low' });
  });

  it('names an option once when a roster chose two options that merged', () => {
    expect(typed({ [LIKES]: '["1",1]' })).toEqual({ [LIKES]: [1] });
    expect(read('roster.json', { [LIKES]: ['Yes', 'Yes '] })).toEqual({
      [LIKES]: ['Yes'],
    });
  });

  it('leaves out text that names no option, and keeps the rest of the row', () => {
    expect(typed({ [LIKES]: '["Maybe"]', [RANK]: 'Middle' })).toEqual({});
    expect(typed({ [LIKES]: '["Maybe"]', [RANK]: 'Low' })).toEqual({
      [RANK]: 'Low',
    });
    expect(read('roster.json', { [LIKES]: ['Yes', 'Maybe'] })).toEqual({});
  });
});
