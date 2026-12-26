import { Effect, Redacted } from 'effect';

import type { ResourceContentKindSchema } from '@codaco/protocol-builder-core/contract/schemas';
import { uploadAssets } from '~/lib/uploadAssets';

import type { RemoteConnection } from './remoteConnection';
import { failed } from './resourceFailure';

type StageFileInput = Readonly<{
  protocolId: string;
  editId: string;
  requestId: string;
  contentKind: typeof ResourceContentKindSchema.Type;
  name: Redacted.Redacted;
}>;

/**
 * Sends a file to storage and stages it for an edit. The bytes never go
 * through the server of the app, because a hosting service can refuse a request
 * that is as large as a video.
 */
export const stageFile = Effect.fnUntraced(function* (
  { ask }: Pick<RemoteConnection, 'ask'>,
  file: File,
  input: StageFileInput,
) {
  const [stored] = yield* Effect.promise(() =>
    uploadAssets([file]).catch(() => []),
  );
  if (stored === undefined) return failed('unreachable');
  return yield* ask((client) =>
    client('StageUpload', {
      ...input,
      key: stored.key,
      source: Redacted.make(file.name),
      contentType: file.type || 'application/octet-stream',
    }),
  );
});
