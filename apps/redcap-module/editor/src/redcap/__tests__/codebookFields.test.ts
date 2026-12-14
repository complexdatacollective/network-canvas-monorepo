import { describe, expect, it } from 'vitest';

import type { MappableProtocol } from '../../../../host/src/redcap/storageDesign.ts';
import { codebookFieldNames } from '../codebookFields.ts';
import type { Names } from '../names.ts';

const protocol = (personName: string, ageName: string): MappableProtocol => ({
  codebook: {
    ego: {
      variables: {
        mood: {
          name: 'mood',
          type: 'categorical',
          options: [
            { value: 'happy', label: 'Happy' },
            { value: 'sad', label: 'Sad' },
          ],
        },
      },
    },
    node: {
      person: {
        name: personName,
        variables: {
          age: { name: ageName, type: 'number' },
          where: { name: 'where', type: 'layout' },
        },
      },
    },
    edge: { knows: { name: 'knows', variables: {} } },
  },
});

const context = (names: Names) => ({
  hostInstrument: 'consent',
  names,
  projectFields: ['record_id'],
});

describe('codebookFieldNames', () => {
  it('names the instrument of each type and every column of each variable', () => {
    const names = codebookFieldNames(
      protocol('person', 'age'),
      context({ variables: {}, types: {} }),
    );
    expect(Object.fromEntries(names.instruments)).toEqual({
      'ego': 'nc_ego',
      'node:person': 'nc_node_person',
      'edge:knows': 'nc_edge_knows',
    });
    expect(names.fields.get('ego')?.get('mood')).toEqual([
      'ego_mood___happy',
      'ego_mood___sad',
    ]);
    expect(names.fields.get('node:person')?.get('age')).toEqual(['person_age']);
    expect(names.fields.get('node:person')?.get('where')).toEqual([
      'person_where_x',
      'person_where_y',
    ]);
  });

  it('keeps the stored names of a renamed type and variable', () => {
    const stored: Names = {
      variables: { age: 'age', where: 'where', mood: 'mood' },
      types: { person: 'person', knows: 'knows' },
      fields: { 'node:person:var:age': 'person_age' },
    };
    const names = codebookFieldNames(
      protocol('friend', 'years'),
      context(stored),
    );
    expect(names.instruments.get('node:person')).toBe('nc_node_person');
    expect(names.fields.get('node:person')?.get('age')).toEqual(['person_age']);
  });
});
