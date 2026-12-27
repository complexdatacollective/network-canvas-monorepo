import { type CurrentProtocol as LegacyProtocol } from 'fresco-schema-8/protocol-validation';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import { DATABASE_NOW } from '~/lib/storage/sweepFiles';

type NewVersion = Readonly<{
  id: string;
  lineageId: string;
  versionNumber: number;
  protocol: CurrentProtocol | LegacyProtocol;
  hash: string;
  name: string;
  lastModified: Date;
  publishedById: string;
  note?: string;
  originalFile?: { key: string; url: string };
  /** The keys of the stored resources that the protocol names. */
  assets: readonly string[];
}>;

const json = (value: unknown) =>
  value === undefined
    ? Prisma.sql`NULL`
    : Prisma.sql`${JSON.stringify(value)}::jsonb`;

/**
 * Stores a version, which becomes live. Call it with the lineage locked, and
 * with the columns of an older first version filled in (`fillInRoot`).
 */
export async function insertVersion(
  tx: TransactionClient,
  {
    id,
    lineageId,
    versionNumber,
    protocol,
    hash,
    name,
    lastModified,
    publishedById,
    note,
    originalFile,
    assets,
  }: NewVersion,
): Promise<void> {
  // A schema 8 protocol has no languages, and reads as the column's default.
  const [localization, interfaceText] =
    protocol.schemaVersion === LEGACY_SCHEMA_VERSION
      ? [Prisma.sql`DEFAULT`, Prisma.sql`NULL`]
      : [json(protocol.localization), json(protocol.interfaceText)];

  // A stage is not plain JSON to TypeScript, so Prisma's own types refuse it.
  await tx.$executeRaw`
    INSERT INTO "Protocol"
      (id, "lineageId", "versionNumber", hash, name, "ownName", "schemaVersion",
       description, "lastModified", stages, codebook, localization,
       "interfaceText", experiments, "assetManifest", "originalFileKey",
       "originalFileUrl", "publishedById", "versionNote", "importedAt",
       "publishedAt", "liveSince")
    VALUES
      (${id}, ${lineageId}, ${versionNumber}, ${hash}, ${name}, ${name},
       ${protocol.schemaVersion}, ${protocol.description ?? null},
       ${lastModified}, ${json(protocol.stages)}, ${json(protocol.codebook)},
       ${localization}, ${interfaceText}, ${json(protocol.experiments)},
       ${json(StoredManifestSchema.parse(protocol.assetManifest ?? {}))},
       ${originalFile?.key ?? null}, ${originalFile?.url ?? null},
       ${publishedById}, ${note ?? null}, ${DATABASE_NOW}, ${DATABASE_NOW},
       ${DATABASE_NOW})`;
  await makeLive(tx, lineageId, id);
  await tx.protocol.update({
    where: { id },
    data: { assets: { connect: assets.map((key) => ({ key })) } },
  });
}

/**
 * Makes a version the live one: the one that became live last. Two versions
 * never became live at the same moment, whatever the clock says.
 */
export async function makeLive(
  tx: TransactionClient,
  lineageId: string,
  versionId: string,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Protocol"
    SET "liveSince" = GREATEST(${DATABASE_NOW}, (
      SELECT max(COALESCE(other."liveSince", other."importedAt"))
             + interval '1 millisecond'
      FROM "Protocol" other
      WHERE COALESCE(other."lineageId", other.id) = ${lineageId}
        AND other.id <> ${versionId}))
    WHERE id = ${versionId}`;
}
