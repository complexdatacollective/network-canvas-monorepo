import { Effect, Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import { memoryObjectStore } from '../../__tests__/support/object-store.ts';
import { ObjectStore } from '../../storage/object-store.ts';
import { committedNetworkColumns } from '../resources.ts';

const columnsOf = (
  objects: ReturnType<typeof memoryObjectStore>,
  assets: Record<string, unknown>,
  resourceId: string,
) =>
  Effect.runPromise(
    committedNetworkColumns(assets, resourceId).pipe(
      Effect.provideService(ObjectStore, objects.store),
    ),
  );

const stored = async (
  objects: ReturnType<typeof memoryObjectStore>,
  text: string,
  mediaType: string,
) => {
  const asset = await Effect.runPromise(
    objects.store.put(new TextEncoder().encode(text), mediaType),
  );
  return asset.hash;
};

describe('the columns of a committed network data file', () => {
  it('are read from its stored bytes, in the order of the file, each with the type inferred from its values', async () => {
    const objects = memoryObjectStore();
    const hash = await stored(
      objects,
      'surname,age,joined\nLovelace,36,1833-06\n',
      'text/csv',
    );

    const columns = await columnsOf(
      objects,
      { roster: { type: 'network', name: 'Roster', source: `${hash}.csv` } },
      'roster',
    );

    expect(columns && Redacted.value(columns)).toEqual([
      {
        heading: 'surname',
        inferredType: { type: 'text' },
        sampleValues: ['Lovelace'],
        storableTypes: [],
        optionValues: ['Lovelace'],
      },
      {
        heading: 'age',
        inferredType: { type: 'number' },
        sampleValues: ['36'],
        storableTypes: ['number', 'scalar'],
        optionValues: [36],
      },
      {
        heading: 'joined',
        inferredType: { type: 'datetime', resolution: 'month' },
        sampleValues: ['1833-06'],
        storableTypes: ['datetime'],
        optionValues: ['1833-06'],
      },
    ]);
  });

  it('are those of a JSON network’s nodes', async () => {
    const objects = memoryObjectStore();
    const hash = await stored(
      objects,
      JSON.stringify({ nodes: [{ attributes: { name: 'Ada', age: 36 } }] }),
      'application/json',
    );

    const columns = await columnsOf(
      objects,
      { roster: { type: 'network', name: 'Roster', source: `${hash}.json` } },
      'roster',
    );

    expect(
      columns && Redacted.value(columns).map(({ heading }) => heading),
    ).toEqual(['name', 'age']);
  });

  it('are not read for a resource that is not network data, or one with no stored copy', async () => {
    const objects = memoryObjectStore();
    const hash = await stored(objects, 'name\nAda\n', 'text/csv');

    expect(
      await columnsOf(
        objects,
        { photo: { type: 'image', name: 'Photo', source: `${hash}.csv` } },
        'photo',
      ),
    ).toBeUndefined();
    expect(
      await columnsOf(
        objects,
        { roster: { type: 'network', name: 'Roster', source: 'roster.csv' } },
        'roster',
      ),
    ).toBeUndefined();
  });
});
