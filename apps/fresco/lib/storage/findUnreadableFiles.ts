import { Effect } from 'effect';

import { runWithStorage } from '~/lib/storage/runWithStorage';

/** The keys of the files that storage does not have, or cannot give. */
export async function findUnreadableFiles(
  keys: readonly string[],
): Promise<ReadonlySet<string>> {
  if (keys.length === 0) return new Set();

  const unreadable = await runWithStorage((storage) =>
    Effect.forEach(
      keys,
      (key) =>
        storage.confirmAsset(key).pipe(
          Effect.as([]),
          Effect.catch((error) =>
            Effect.sync(() => {
              // eslint-disable-next-line no-console -- the caller gets only the key of the file, so the cause is logged
              console.error('Could not find a resource file:', error);
              return [key];
            }),
          ),
        ),
      { concurrency: 10 },
    ),
  );
  return new Set(unreadable.flat());
}
