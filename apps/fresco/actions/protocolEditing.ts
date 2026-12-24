'use server';

import { originOfApiKey } from '@codaco/protocol-builder-core/derived/issues';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { ApiKeyOrigin } from '@codaco/protocol-builder/host/editorHost';
import { requireApiAuth } from '~/lib/auth/guards';
import { prisma } from '~/lib/db';
import { sectionsOf } from '~/lib/protocol-draft/openDraft';
import { StoredManifestSchema } from '~/lib/protocol/storedManifest';
import { readVersionDocument } from '~/lib/protocol/versionDocument';

type ApiKeyOrigins = (readonly [assetId: string, origin: ApiKeyOrigin])[];

const originsOf = (
  assets: readonly Readonly<{ assetId: string; value: string | null }>[],
): ApiKeyOrigins =>
  assets.flatMap(({ assetId, value }) =>
    value === null ? [] : [[assetId, originOfApiKey(value)]],
  );

/** Where each API key of a draft came from. The keys stay on the server. */
export async function readApiKeyOrigins(
  lineageId: string,
): Promise<ApiKeyOrigins> {
  await requireApiAuth();
  return originsOf(
    await prisma.asset.findMany({
      where: { type: 'apikey', drafts: { some: { lineageId } } },
      select: { assetId: true, value: true },
      orderBy: { assetId: 'asc' },
    }),
  );
}

/**
 * A published version as the editor reads it, without the values of its API
 * keys, or null when it does not exist. `sections` is null for a version of an
 * older schema, which the editor cannot show.
 */
export async function readVersionForEditor(versionId: string): Promise<{
  sections: Record<string, SectionDoc> | null;
  apiKeyOrigins: ApiKeyOrigins;
} | null> {
  await requireApiAuth();
  const version = await readVersionDocument(versionId);
  if (version.status !== 'ok') return null;

  const { document, assets } = version;
  const keys = assets.filter(({ type }) => type === 'apikey');
  return {
    sections:
      document.schemaVersion === 9
        ? {
            ...Object.fromEntries(sectionsOf(document)),
            [ASSETS_SECTION]: StoredManifestSchema.parse(
              document.assetManifest ?? {},
            ),
          }
        : null,
    apiKeyOrigins: originsOf(keys),
  };
}
