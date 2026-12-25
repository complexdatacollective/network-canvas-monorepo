import 'server-only';
import { createHash } from 'node:crypto';

import { createId } from '@paralleldrive/cuid2';
import { Effect } from 'effect';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import {
  retryImport,
  storeAsDraft,
} from '~/lib/protocol-import/importProtocol';
import {
  type FileContents,
  resolveResources,
} from '~/lib/protocol-import/resolveResources';
import { createFileUrlBuilder } from '~/lib/storage/fileUrl';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { recordUpload } from '~/lib/storage/unreferencedFiles';

import type { TemplateFile } from './templates';

const PARALLEL_UPLOADS = 4;

/**
 * Stores a template as a new protocol without a version, and gives its id.
 * Fresco reads and uploads the files itself, and only those that are not
 * stored already.
 */
export async function createFromTemplate(
  document: CurrentProtocol,
  files: readonly TemplateFile[],
): Promise<string> {
  const known = await Promise.all(
    files.map(async ({ assetId, name, read }) => {
      const contents = await read();
      const sha256 = createHash('sha256').update(contents).digest('hex');
      return { assetId, name, contents, sha256 };
    }),
  );
  const upload = async (assetIds: readonly string[]) => {
    const [storageLayer, fileUrl] = await Promise.all([
      getStorageLayer(),
      createFileUrlBuilder(),
    ]);
    const uploaded = await Effect.gen(function* () {
      const storage = yield* AssetStorage;
      return yield* Effect.forEach(
        known.filter(({ assetId }) => assetIds.includes(assetId)),
        ({ assetId, name, contents, sha256 }) =>
          Effect.gen(function* () {
            const key = yield* storage.writeAsset({ name, contents });
            yield* Effect.promise(() => recordUpload([key]));
            return { assetId, sha256, key, size: contents.byteLength };
          }),
        { concurrency: PARALLEL_UPLOADS },
      );
    }).pipe(Effect.provide(storageLayer), Effect.runPromise);
    return uploaded.map(
      ({ assetId, sha256, key, size }) =>
        [
          assetId,
          { sha256, upload: { key, url: fileUrl(key), size } },
        ] as const,
    );
  };

  return retryImport(async () => {
    // New for each attempt, because an earlier upload may be deleted by then.
    const contentsOf = new Map<string, FileContents>(
      known.map(({ assetId, sha256 }) => [assetId, { sha256 }]),
    );
    let resources = await resolveResources(document, contentsOf);
    if (resources.notUploaded.length > 0) {
      for (const [assetId, contents] of await upload(resources.notUploaded)) {
        contentsOf.set(assetId, contents);
      }
      resources = await resolveResources(document, contentsOf);
    }
    if (resources.document.schemaVersion !== 9) {
      throw new Error('A template has the current schema version');
    }
    const lineageId = createId();
    const stored = await storeAsDraft(lineageId, resources.document, resources);
    return stored === 'created' ? lineageId : null;
  });
}
