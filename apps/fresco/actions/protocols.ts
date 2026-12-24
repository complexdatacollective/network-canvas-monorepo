'use server';

import { Effect } from 'effect';
import { hashProtocol as hashLegacyProtocol } from 'fresco-schema-8/protocol-validation';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { hashProtocol } from '@codaco/protocol-validation';
import { addEvent, addEvents } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { lockProtocolHash } from '~/lib/protocol/lineageLock';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import {
  claimUploads,
  releaseFiles,
  sweepAfterResponse,
  sweepUnreferencedFiles,
} from '~/lib/storage/unreferencedFiles';
import { type ProtocolInsert } from '~/schemas/protocol';

const messages = defineMessages({
  copyFailedToDeleteProtocols: {
    id: 'fresco.actions.protocols.copyFailedToDeleteProtocols',
    defaultMessage: 'Failed to delete protocols',
    description:
      'Error message returned by the server action that deletes protocols from the Protocols page, when deleting the selected protocols failed.',
  },
  copyFailedToCleanUpUploadedFiles: {
    id: 'fresco.actions.protocols.copyFailedToCleanUpUploadedFiles',
    defaultMessage: 'Failed to clean up uploaded files',
    description:
      'Error message returned when removing the files already uploaded to storage failed, after a protocol import was abandoned. The import has already failed; this concerns the leftover files.',
  },
  copyTheProtocolYouAttemptedToAddAlready: {
    id: 'fresco.actions.protocols.copyTheProtocolYouAttemptedToAddAlready',
    defaultMessage:
      'The protocol you attempted to add already exists in the database. Please remove it and try again.',
    description:
      'Error shown in the protocol import progress toast when the researcher imports a protocol file whose protocol is already installed. Tells them to delete the existing protocol first.',
  },
  copyThereWasAnErrorAddingYourProtocol: {
    id: 'fresco.actions.protocols.copyThereWasAnErrorAddingYourProtocol',
    defaultMessage:
      'There was an error adding your protocol to the database. See the error details for more information.',
    description:
      'Error shown in the protocol import progress toast when saving the imported protocol to the database failed for a reason other than it already existing.',
  },
});

/**
 * Check if a protocol with the given hash already exists.
 * Used during protocol import to detect duplicates.
 */
export async function getProtocolByHash(protocolHash: string) {
  await requireApiAuth();

  return prisma.protocol.findFirst({
    where: { hash: protocolHash },
  });
}

/**
 * Get asset IDs that don't already exist in the database.
 * Used during protocol import to determine which assets need uploading.
 */
export async function getNewAssetIds(assetIds: string[]) {
  await requireApiAuth();

  const existingAssets = await prisma.asset.findMany({
    where: {
      assetId: {
        in: assetIds,
      },
    },
    select: {
      assetId: true,
    },
  });

  return assetIds.filter(
    (assetId) => !existingAssets.some((asset) => asset.assetId === assetId),
  );
}

// When deleting protocols we must first delete the assets associated with them
// from the cloud storage.
export async function deleteProtocols(hashes: string[]) {
  const session = await requireApiAuth();

  const protocolsToBeDeleted = await prisma.protocol.findMany({
    where: { hash: { in: hashes } },
    select: { id: true, name: true, originalFileKey: true },
  });

  // Select assets that are ONLY associated with the protocols to be deleted
  const assetKeysToDelete = await prisma.asset.findMany({
    where: {
      protocols: {
        every: {
          id: {
            in: protocolsToBeDeleted.map((p) => p.id),
          },
        },
      },
    },
    select: { key: true },
  });

  const originalFileKeysToDelete = protocolsToBeDeleted
    .map((p) => p.originalFileKey)
    .filter((k): k is string => !!k);

  // We put file deletion in a separate try/catch because if it fails, we still
  // want to delete the protocol.
  try {
    // eslint-disable-next-line no-console
    console.log('deleting protocol assets and original files...');

    await deleteFilesFromStorage([
      ...assetKeysToDelete.map((a) => a.key),
      ...originalFileKeysToDelete,
    ]);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('Error deleting protocol assets!', error);
  }

  // Delete assets in assetKeysToDelete from the database

  try {
    // eslint-disable-next-line no-console
    console.log('deleting assets from database...');
    await prisma.asset.deleteMany({
      where: {
        key: {
          in: assetKeysToDelete.map((a) => a.key),
        },
      },
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('Error deleting assets from database!', error);
  }

  try {
    const deletedProtocols = await prisma.protocol.deleteMany({
      where: { hash: { in: hashes } },
    });

    // One entry per protocol, matching how installation is recorded. This goes
    // through addEvents rather than writing the rows directly so the deletion
    // reaches analytics as well as the feed — an uninstalled protocol is what
    // invalidates any recruitment URL already given to participants.
    await addEvents(
      protocolsToBeDeleted.map((p) => ({
        type: 'Protocol Uninstalled',
        message: `User ${session.user.username} uninstalled protocol "${p.name}"`,
        localization: {
          kind: 'protocolUninstalled',
          values: { username: session.user.username, protocol: p.name },
        },
      })),
    );

    safeUpdateTag('summaryStatistics');
    safeUpdateTag('getProtocols');
    safeUpdateTag('getInterviews');
    safeUpdateTag('getParticipants');

    return { error: null, deletedProtocols: deletedProtocols };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('delete protocols error: ', error);
    return {
      error: createMessageError(messages.copyFailedToDeleteProtocols),
      deletedProtocols: null,
    };
  }
}

/**
 * Best-effort cleanup of storage blobs that were uploaded during a protocol
 * import that ultimately failed. A blob that a stored protocol uses is left
 * alone. Never throws: cleanup failures must not mask the import error, and the
 * blobs that remain are deleted by a later sweep.
 */
export async function cleanupUploadedFiles(keys: string[]) {
  await requireApiAuth();

  try {
    await prisma.$transaction((tx) => releaseFiles(tx, keys));
    await sweepUnreferencedFiles();
    return { error: null };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.log('Error cleaning up uploaded files after failed import:', error);
    return {
      error: createMessageError(messages.copyFailedToCleanUpUploadedFiles),
    };
  }
}

async function deleteFilesFromStorage(fileKey: string | string[]) {
  await requireApiAuth();

  const keys = Array.isArray(fileKey) ? fileKey : [fileKey];
  if (keys.length === 0) {
    // eslint-disable-next-line no-console
    console.log('No assets to delete');
    return;
  }

  const storageLayer = await getStorageLayer();

  await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    yield* assetStorage.deleteAssets(keys);
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);
}

export async function insertProtocol(input: ProtocolInsert) {
  const session = await requireApiAuth();

  const { protocol, protocolName, newAssets, existingAssetIds, originalFile } =
    input;

  try {
    // A schema 8 protocol is hashed as Fresco 4 hashed it, and stores no
    // languages or shared wording: the column defaults are what it reads as.
    const legacy = protocol.schemaVersion === LEGACY_SCHEMA_VERSION;
    const protocolHash = legacy
      ? hashLegacyProtocol(protocol)
      : hashProtocol(protocol);

    const data: Prisma.ProtocolCreateInput = {
      hash: protocolHash,
      lastModified: protocol.lastModified ?? new Date(),
      name: protocolName,
      schemaVersion: protocol.schemaVersion,
      // protocol-validation v11.7 brands variable-reference fields
      // (EntityAttributeReference); the brand is compile-time-only, so erase
      // it at the Prisma JSON boundary.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- validated stages are plain JSON; only the compile-time brand differs
      stages: protocol.stages as Prisma.InputJsonValue,
      codebook: protocol.codebook,
      ...(legacy
        ? {}
        : {
            localization: protocol.localization,
            interfaceText: protocol.interfaceText ?? Prisma.JsonNull,
          }),
      description: protocol.description,
      originalFileKey: originalFile.key,
      originalFileUrl: originalFile.url,
      assets: {
        create: newAssets,
        connect: existingAssetIds.map((assetId: string) => ({ assetId })),
      },
      experiments: protocol.experiments ?? Prisma.JsonNull,
    };

    // An API key is an asset without a file.
    const uploads = [
      originalFile.key,
      ...newAssets
        .filter(({ type }) => type !== 'apikey')
        .map(({ key }) => key),
    ];

    const outcome = await prisma.$transaction(
      async (tx) => {
        await lockProtocolHash(tx, protocolHash);
        const existing = await tx.protocol.findFirst({
          where: { hash: protocolHash },
          select: { id: true },
        });
        if (existing) return 'exists';

        const claim = await claimUploads(tx, uploads);
        if (claim.status === 'expired') return 'expired';

        await tx.protocol.create({ data });
        return 'stored';
      },
      { maxWait: 10_000, timeout: 20_000 },
    );

    if (outcome === 'exists') {
      return {
        error: createMessageError(
          messages.copyTheProtocolYouAttemptedToAddAlready,
        ),
        success: false,
        errorDetails: new Error('A stored protocol has the same hash'),
      };
    }
    if (outcome === 'expired') {
      return {
        error: createMessageError(
          messages.copyThereWasAnErrorAddingYourProtocol,
        ),
        success: false,
        errorDetails: new Error(
          'An uploaded file was deleted before the protocol was stored',
        ),
      };
    }

    sweepAfterResponse();

    void addEvent(
      'Protocol Installed',
      `User ${session.user.username} installed protocol "${protocolName}"`,
      {
        kind: 'protocolInstalled',
        values: { username: session.user.username, protocol: protocolName },
      },
      // The analytics copy carries the schema version only. The protocol's
      // name is the researcher's own, so it stays in the feed.
      { schemaVersion: protocol.schemaVersion },
    );

    safeUpdateTag('getProtocols');
    safeUpdateTag('summaryStatistics');
    safeUpdateTag('activityFeed');

    return { error: null, success: true };
  } catch (e) {
    // Storage cleanup of any uploaded blobs is handled by the import caller
    // (processJob) via cleanupUploadedFiles, which runs for every failure path
    // and leaves the files that a stored protocol uses.

    // Check for protocol already existing
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') {
        return {
          error: createMessageError(
            messages.copyTheProtocolYouAttemptedToAddAlready,
          ),
          success: false,
          errorDetails: e,
        };
      }

      return {
        error: createMessageError(
          messages.copyThereWasAnErrorAddingYourProtocol,
        ),
        success: false,
        errorDetails: e,
      };
    }

    throw e;
  }
}
