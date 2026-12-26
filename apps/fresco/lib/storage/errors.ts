import { Data } from 'effect';

export class AssetStorageError extends Data.TaggedError('AssetStorageError')<{
  readonly cause: unknown;
  readonly userMessage: string;
  /** Storage says that the file does not exist. Set when a file is read. */
  readonly isMissing?: boolean;
}> {}
