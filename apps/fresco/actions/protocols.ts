'use server';

import { hashProtocol as hashLegacyProtocol } from 'fresco-schema-8/protocol-validation';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { hashProtocol } from '@codaco/protocol-validation';
import { addEvent, addEvents } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { prisma } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { displayNameOf, groupByLineage } from '~/lib/protocol/lineage';
import { lockLineages, lockProtocolHash } from '~/lib/protocol/lineageLock';
import { parseProtocolInsert } from '~/lib/protocol/parseProtocolInsert';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import { createFileUrlBuilder } from '~/lib/storage/fileUrl';
import { hasFile } from '~/lib/storage/storedFile';
import {
  claimUploads,
  expireUploads,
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

/**
 * Deletes every version and the draft of the protocols, and the resources that
 * no other version and no other draft uses. Their files are released in the same transaction
 * and deleted by a sweep, so a file that storage cannot delete now is tried
 * again later.
 */
export async function deleteProtocols(lineageIds: string[]) {
  const session = await requireApiAuth();

  try {
    const { protocolsToBeDeleted, deletedProtocols } =
      await prisma.$transaction(
        async (tx) => {
          await lockLineages(tx, lineageIds);
          const selected = await tx.protocol.findMany({
            // The id of a later version selects nothing: one version is never
            // deleted without the others.
            where: {
              OR: [
                { lineageId: { in: lineageIds } },
                { lineageId: null, id: { in: lineageIds } },
              ],
            },
            select: {
              id: true,
              lineageId: true,
              versionNumber: true,
              liveSince: true,
              importedAt: true,
              name: true,
              ownName: true,
              originalFileKey: true,
            },
          });
          await tx.protocolDraft.deleteMany({
            where: { lineageId: { in: lineageIds } },
          });
          const deleted = await tx.protocol.deleteMany({
            where: { id: { in: selected.map(({ id }) => id) } },
          });

          const unused = { protocols: { none: {} }, drafts: { none: {} } };
          const candidates = await tx.asset.findMany({
            where: unused,
            select: { key: true },
          });
          // Waits for an import that is taking one of them into use, which the
          // second query then sees.
          await tx.$queryRaw`
            SELECT key FROM "Asset"
            WHERE key = ANY(${candidates.map(({ key }) => key)}::text[])
            ORDER BY key
            FOR UPDATE`;
          const assets = await tx.asset.findMany({
            where: { ...unused, key: { in: candidates.map(({ key }) => key) } },
            select: { key: true, type: true },
          });
          await tx.asset.deleteMany({
            where: { key: { in: assets.map(({ key }) => key) } },
          });

          await releaseFiles(tx, [
            ...assets.filter(hasFile).map(({ key }) => key),
            ...selected.flatMap(({ originalFileKey }) => originalFileKey ?? []),
          ]);
          return { protocolsToBeDeleted: selected, deletedProtocols: deleted };
        },
        { maxWait: 10_000, timeout: 20_000 },
      );

    sweepAfterResponse();

    // One entry per protocol, matching how installation is recorded. This goes
    // through addEvents rather than writing the rows directly so the deletion
    // reaches analytics as well as the feed — an uninstalled protocol is what
    // invalidates any recruitment URL already given to participants.
    await addEvents(
      groupByLineage(protocolsToBeDeleted).map(({ live }) => {
        const protocol = displayNameOf(live);
        return {
          type: 'Protocol Uninstalled',
          message: `User ${session.user.username} uninstalled protocol "${protocol}"`,
          localization: {
            kind: 'protocolUninstalled',
            values: { username: session.user.username, protocol },
          },
        };
      }),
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
 * import that ultimately failed. A blob that a stored protocol uses, or that
 * Fresco has no record of uploading, is left alone. Never throws: cleanup failures must not mask the import error, and the
 * blobs that remain are deleted by a later sweep.
 */
export async function cleanupUploadedFiles(keys: string[]) {
  await requireApiAuth();

  try {
    await expireUploads(keys);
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

const refuse = (reason: string) => ({
  error: createMessageError(messages.copyThereWasAnErrorAddingYourProtocol),
  success: false,
  errorDetails: new Error(reason),
});

export async function insertProtocol(input: ProtocolInsert) {
  const session = await requireApiAuth();

  try {
    const insert = await parseProtocolInsert(input);
    // The reason leaves out what is wrong, which could quote the protocol: the
    // browser reports this error to analytics.
    if (!insert) return refuse('The protocol or its resources are not valid');
    const {
      protocol,
      protocolName,
      newAssets,
      existingAssetIds,
      originalFile,
    } = insert;

    // A schema 8 protocol is hashed as Fresco 4 hashed it, and stores no
    // languages or shared wording: the column defaults are what it reads as.
    const legacy = protocol.schemaVersion === LEGACY_SCHEMA_VERSION;
    const protocolHash = legacy
      ? hashLegacyProtocol(protocol)
      : hashProtocol(protocol);
    const name = protocol.name ?? protocolName.replace(/\.netcanvas$/i, '');

    const fileUrl = await createFileUrlBuilder();

    const data: Prisma.ProtocolCreateInput = {
      hash: protocolHash,
      lastModified: protocol.lastModified ?? new Date(),
      name,
      ownName: name,
      assetManifest: StoredManifestSchema.parse(protocol.assetManifest ?? {}),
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
      originalFileUrl: fileUrl(originalFile.key),
      assets: {
        create: newAssets.map((asset) => ({
          ...asset,
          url: hasFile(asset) ? fileUrl(asset.key) : '',
        })),
        connect: existingAssetIds.map((assetId: string) => ({ assetId })),
      },
      experiments: protocol.experiments ?? Prisma.JsonNull,
    };

    const uploads = [
      originalFile.key,
      ...newAssets.filter(hasFile).map(({ key }) => key),
    ];

    const outcome = await prisma.$transaction(
      async (tx) => {
        await lockProtocolHash(tx, protocolHash);
        const existing = await tx.protocol.findFirst({
          where: { hash: protocolHash },
          select: { id: true },
        });
        if (existing) return 'exists';

        // Locked, so that a deletion cannot remove one before it is connected.
        const existingAssets = await tx.$queryRaw<
          { assetId: string; type: string }[]
        >`
          SELECT "assetId", type FROM "Asset"
          WHERE "assetId" = ANY(${existingAssetIds}::text[])
          ORDER BY key
          FOR KEY SHARE`;
        const stored = new Map(
          existingAssets.map(({ assetId, type }) => [assetId, type]),
        );
        if (
          existingAssetIds.some(
            (id) => stored.get(id) !== protocol.assetManifest?.[id]?.type,
          )
        ) {
          return 'missing';
        }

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
      return refuse('An uploaded file is unknown, or was deleted');
    }
    if (outcome === 'missing') {
      return refuse(
        'A resource that was already stored no longer exists, or has another type',
      );
    }

    sweepAfterResponse();

    void addEvent(
      'Protocol Installed',
      `User ${session.user.username} installed protocol "${name}"`,
      {
        kind: 'protocolInstalled',
        values: { username: session.user.username, protocol: name },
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
