import { Effect, Redacted } from 'effect';
import { describe, expect, it } from 'vitest';

import { asTheEditorShowsIt } from '../../__tests__/support/messages.ts';
import { memoryObjectStore } from '../../__tests__/support/object-store.ts';
import { ObjectStore } from '../../storage/object-store.ts';
import { committedNetworkColumns } from '../resources.ts';

const outcomeOf = (
  objects: ReturnType<typeof memoryObjectStore>,
  assets: Record<string, unknown>,
  resourceId: string,
) =>
  Effect.runPromise(
    committedNetworkColumns(assets, resourceId).pipe(
      Effect.provideService(ObjectStore, objects.store),
    ),
  );

const columnsOf = async (
  objects: ReturnType<typeof memoryObjectStore>,
  assets: Record<string, unknown>,
  resourceId: string,
) => {
  const outcome = await outcomeOf(objects, assets, resourceId);
  if (outcome?.status !== 'ok') {
    throw new Error(`expected columns, got ${JSON.stringify(outcome)}`);
  }
  return outcome.data;
};

/** Why the columns of a file could not be read, as the editor is told. */
const failureOf = async (
  objects: ReturnType<typeof memoryObjectStore>,
  assets: Record<string, unknown>,
  resourceId: string,
) => {
  const outcome = await outcomeOf(objects, assets, resourceId);
  if (outcome?.status !== 'failed') {
    throw new Error(`expected a failure, got ${JSON.stringify(outcome)}`);
  }
  const { reason, retryable, message } = outcome.failure;
  return { reason, retryable, message: asTheEditorShowsIt(message) };
};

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

    expect(Redacted.value(columns)).toEqual([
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

    expect(Redacted.value(columns).map(({ heading }) => heading)).toEqual([
      'name',
      'age',
    ]);
  });

  it('are not asked of a resource that is not network data', async () => {
    const objects = memoryObjectStore();
    const hash = await stored(objects, 'name\nAda\n', 'text/csv');

    expect(
      await outcomeOf(
        objects,
        { photo: { type: 'image', name: 'Photo', source: `${hash}.csv` } },
        'photo',
      ),
    ).toBeUndefined();
  });

  // A file whose columns cannot be read is a failed inspection, as the
  // editor's in-memory host answers it, never a network without columns: the
  // editor reads that as a file that is still being read, and refuses a save
  // until it is remounted.
  describe('that cannot be read', () => {
    const noCopy = {
      reason: 'not-found',
      retryable: false,
      message:
        'Studio has no copy of this file. Import it again to use it here.',
    };

    it('say that Studio has no copy when the source names no stored bytes', async () => {
      expect(
        await failureOf(
          memoryObjectStore(),
          { roster: { type: 'network', name: 'Roster', source: 'roster.csv' } },
          'roster',
        ),
      ).toEqual(noCopy);
    });

    it('say that Studio has no copy when the store has nothing under the hash', async () => {
      expect(
        await failureOf(
          memoryObjectStore(),
          {
            roster: {
              type: 'network',
              name: 'Roster',
              source: `${'0'.repeat(64)}.csv`,
            },
          },
          'roster',
        ),
      ).toEqual(noCopy);
    });

    it('may be asked again when the store cannot be reached', async () => {
      const objects = memoryObjectStore();
      const hash = await stored(objects, 'name\nAda\n', 'text/csv');
      objects.setUnreachable(true);

      expect(
        await failureOf(
          objects,
          {
            roster: { type: 'network', name: 'Roster', source: `${hash}.csv` },
          },
          'roster',
        ),
      ).toEqual({
        reason: 'unavailable',
        retryable: true,
        message: 'The resource could not be reached. Try again in a moment.',
      });
    });

    it('say that the file is not a readable network when its bytes do not parse', async () => {
      const objects = memoryObjectStore();
      const hash = await stored(objects, '{ not json', 'application/json');

      expect(
        await failureOf(
          objects,
          {
            roster: { type: 'network', name: 'Roster', source: `${hash}.json` },
          },
          'roster',
        ),
      ).toEqual({
        reason: 'invalid-content',
        retryable: false,
        message: 'the selected file is not a readable network',
      });
    });
  });
});
