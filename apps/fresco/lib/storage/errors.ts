import { Data, Effect } from 'effect';

export class AssetStorageError extends Data.TaggedError('AssetStorageError')<{
  readonly cause: unknown;
  /** Storage says that the file does not exist. Set when a file is read. */
  readonly isMissing?: boolean;
}> {}

/** Runs one operation of a storage provider. */
export const tryStorage = <A>(
  operation: (signal: AbortSignal) => Promise<A>,
  isMissing?: (error: unknown) => boolean,
) =>
  Effect.tryPromise({
    try: operation,
    catch: (cause) =>
      new AssetStorageError({ cause, isMissing: isMissing?.(cause) }),
  });
