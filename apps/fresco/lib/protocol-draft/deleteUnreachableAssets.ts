import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { TransactionClient } from '~/lib/db';
import {
  SectionChangesSchema,
  StoredSectionsSchema,
} from '~/lib/protocol-draft/types';
import {
  readUndoFrom,
  readUndoHistory,
} from '~/lib/protocol-draft/undoHistory';
import { deleteUnusedAssets, lockAssets } from '~/lib/protocol/unusedAssets';

/** The ids of the resources that an undo or a redo can bring back. */
async function readRestorable(tx: TransactionClient, lineageId: string) {
  const undoFrom = await readUndoFrom(lineageId, null, tx);
  if (undoFrom === null) return new Set<string>();
  const { undo, redo } = await readUndoHistory(tx, lineageId, undoFrom);
  const reachable = new Set([...undo, ...redo]);
  const events = await tx.protocolDraftEvent.findMany({
    where: {
      lineageId,
      sequence: { gt: undoFrom },
      changes: { array_contains: [{ sectionId: ASSETS_SECTION }] },
    },
    select: { sequence: true, changes: true },
  });
  return new Set(
    events
      .filter(({ sequence }) => reachable.has(sequence))
      .flatMap(({ changes }) => SectionChangesSchema.parse(changes))
      .filter(({ sectionId }) => sectionId === ASSETS_SECTION)
      .flatMap(({ before, after }) => [
        ...Object.keys(before ?? {}),
        ...Object.keys(after ?? {}),
      ]),
  );
}

/**
 * Disconnects the assets that the draft no longer names and that no undo or
 * redo can bring back, and deletes those that nothing else uses. Call it with
 * the lineage locked, after a write and whenever the undo history starts anew.
 */
export async function deleteUnreachableAssets(
  tx: TransactionClient,
  lineageId: string,
): Promise<void> {
  const draft = await tx.protocolDraft.findUnique({
    where: { lineageId },
    select: {
      sections: true,
      assets: { select: { key: true, assetId: true } },
    },
  });
  if (!draft) return;
  const sections = StoredSectionsSchema.parse(draft.sections ?? {});
  const manifest = sections[ASSETS_SECTION]?.document ?? {};
  const unnamed = draft.assets.filter(
    ({ assetId }) => !Object.hasOwn(manifest, assetId),
  );
  if (unnamed.length === 0) return;

  const restorable = await readRestorable(tx, lineageId);
  const keys = unnamed
    .filter(({ assetId }) => !restorable.has(assetId))
    .map(({ key }) => key);
  if (keys.length === 0) return;
  // Before the change, so that of two drafts that stop using an asset at the
  // same time, the second one sees that nothing uses it any more.
  await lockAssets(tx, keys);
  await tx.protocolDraft.update({
    where: { lineageId },
    data: { assets: { disconnect: keys.map((key) => ({ key })) } },
  });
  await deleteUnusedAssets(tx, keys);
}
