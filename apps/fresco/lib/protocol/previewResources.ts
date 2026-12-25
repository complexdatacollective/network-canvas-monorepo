import { prisma } from '~/lib/db';
import type { SourceId } from '~/lib/protocol-editing/viewModels';
import { lineageWhere } from '~/lib/protocol/lineage';
import { hasFile } from '~/lib/storage/storedFile';

type Resource = Readonly<{
  id: string;
  type: string;
  url: string | null;
  value: string | null;
}>;

const ASSET_COLUMNS = {
  select: { assetId: true, type: true, url: true, value: true },
} as const;

/** `null` when the protocol does not have this draft or version. */
async function resourcesOf(
  lineageId: string,
  source: SourceId,
  userId: string,
): Promise<Resource[] | null> {
  if (source === 'draft') {
    const draft = await prisma.protocolDraft.findUnique({
      where: { lineageId },
      select: {
        assets: ASSET_COLUMNS,
        // An open stage can use what was chosen in it before it is saved.
        staged: {
          where: { userId },
          select: { id: true, type: true, url: true, value: true },
        },
      },
    });
    return (
      draft && [
        ...draft.assets.map(({ assetId, ...asset }) => ({
          id: assetId,
          ...asset,
        })),
        ...draft.staged,
      ]
    );
  }
  const versionNumber = Number(source.slice(1));
  const version = await prisma.protocol.findFirst({
    where: {
      AND: [
        lineageWhere(lineageId),
        {
          OR: [
            { versionNumber },
            // A version that was stored before versions had numbers.
            ...(versionNumber === 1 ? [{ versionNumber: null }] : []),
          ],
        },
      ],
    },
    select: { assets: ASSET_COLUMNS },
  });
  return (
    version?.assets.map(({ assetId, ...asset }) => ({
      id: assetId,
      ...asset,
    })) ?? null
  );
}

/**
 * The addresses of the files and the values of the API keys that a preview
 * needs, by the id of the resource. The values are only for the preview window
 * of a signed-in person: never log them or send them anywhere else.
 */
export async function readPreviewResources(
  lineageId: string,
  source: SourceId,
  userId: string,
) {
  const resources = await resourcesOf(lineageId, source, userId);
  if (resources === null) return null;
  return {
    files: Object.fromEntries(
      resources.filter(hasFile).map(({ id, url }) => [id, url ?? '']),
    ),
    keys: Object.fromEntries(
      resources
        .filter((resource) => !hasFile(resource))
        .map(({ id, value }) => [id, value ?? '']),
    ),
  };
}
