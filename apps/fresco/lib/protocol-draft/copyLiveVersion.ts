import { createId } from '@paralleldrive/cuid2';

import { stripXmlIllegalCharacters } from '@codaco/shared-consts';
import { createDraft } from '~/lib/protocol-draft/openDraft';
import type { LostNames } from '~/lib/protocol-draft/types';
import { withLineageLock } from '~/lib/protocol/lineageLock';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import {
  readVersionDocument,
  requireStorage,
} from '~/lib/protocol/versionDocument';

/**
 * A new protocol without a version, which starts as a copy of the live version
 * of another one. A version of an older schema gives `needsUpgrade`, because
 * the copy would be upgraded. Throws while storage cannot give the file that has
 * the names of the resources.
 */
export async function copyLiveVersion({
  lineageId,
  name,
}: {
  lineageId: string;
  name: string;
}): Promise<
  | ({ status: 'copied'; lineageId: string } & LostNames)
  | { status: 'needsUpgrade' | 'notFound' }
> {
  const live = await resolveLiveVersion(lineageId);
  if (live?.lineageId !== lineageId) return { status: 'notFound' };
  const read = await readVersionDocument(live.id);
  requireStorage(read);
  if (read.status !== 'ok') return { status: 'notFound' };
  const { document, assets, namesLost } = read;
  if (document.schemaVersion !== 9) return { status: 'needsUpgrade' };

  // Locked, so that a deletion does not remove the resources meanwhile.
  return withLineageLock(lineageId, async (tx) => {
    const current = await resolveLiveVersion(lineageId, tx);
    if (current?.id !== live.id) return { status: 'notFound' };
    const copyId = createId();
    await createDraft(
      tx,
      copyId,
      { ...document, name: stripXmlIllegalCharacters(name) },
      null,
      { assets: assets.map(({ key }) => key) },
    );
    return {
      status: 'copied',
      lineageId: copyId,
      ...(namesLost && { namesLost: true }),
    };
  });
}
