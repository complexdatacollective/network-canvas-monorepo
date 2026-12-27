import { describe, expect, it } from 'vitest';

import { migrateProtocol } from '../../../migration/migrate-protocol.ts';
import { optionValueChanges } from '../migration.ts';

const schema8 = () => ({
  schemaVersion: 8 as const,
  name: 'Study',
  stages: [
    {
      id: 'welcome',
      type: 'Information' as const,
      label: 'Welcome',
      title: 'Welcome',
      items: [],
    },
  ],
  codebook: {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' as const },
        variables: {
          support: {
            name: 'support_types',
            type: 'categorical',
            options: [
              { label: 'Money', value: 'money ' },
              { label: 'Advice', value: 'advice' },
              { label: 'One', value: 1 },
              { label: 'The same', value: '1' },
            ],
          },
          note: { name: 'note', type: 'text' },
        },
      },
    },
    ego: {
      variables: {
        mood: {
          name: 'mood',
          type: 'ordinal',
          options: [
            { label: 'Good', value: 'good\tday' },
            { label: 'Bad', value: 'bad' },
          ],
        },
      },
    },
  },
});

describe('the option values that the migration to schema 9 replaces', () => {
  it('names the owner and the attribute of each', () => {
    expect(optionValueChanges(schema8())).toEqual([
      {
        owner: 'Person',
        attribute: 'support_types',
        from: 'money ',
        to: 'money',
      },
      { owner: 'Person', attribute: 'support_types', from: '1', to: 1 },
      { owner: null, attribute: 'mood', from: 'good\tday', to: 'good day' },
    ]);
  });

  it('are the values that the migrated protocol no longer has', () => {
    const migrated = JSON.stringify(migrateProtocol(schema8(), 9).codebook);
    for (const { from, to } of optionValueChanges(schema8())) {
      expect(migrated).not.toContain(`"value":${JSON.stringify(from)}`);
      expect(migrated).toContain(`"value":${JSON.stringify(to)}`);
    }
  });

  it('are none when every value is kept', () => {
    expect(optionValueChanges({ codebook: { ego: {} } })).toEqual([]);
  });
});
