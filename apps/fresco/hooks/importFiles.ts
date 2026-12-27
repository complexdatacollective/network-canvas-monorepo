import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { ImportFile } from '~/schemas/protocol';
import { missingFiles, protocolFiles, sha256Of } from '~/utils/protocolImport';

const messages = defineMessages({
  copyAssetUploadFailed: {
    id: 'fresco.hooks.useProtocolImport.copyAssetUploadFailed',
    defaultMessage: 'Asset upload failed',
    description:
      "Error in the protocol import toast when one of the protocol's media files (assets) is missing from the results returned after uploading to storage.",
  },
});

type HashedFile = ReturnType<typeof protocolFiles>[number] & {
  sha256: string | null;
};

/** The files of a protocol with their hashes, and the ones that it lacks. */
export async function hashFiles(
  protocol: Parameters<typeof protocolFiles>[0],
  assets: Parameters<typeof protocolFiles>[1],
  missingAssets: Parameters<typeof missingFiles>[1],
) {
  const hashedFiles: HashedFile[] = [];
  // One at a time, because each is wholly in memory while it is hashed.
  for (const each of protocolFiles(protocol, assets)) {
    hashedFiles.push({ ...each, sha256: await sha256Of(each.file) });
  }
  return { hashedFiles, missingIds: missingFiles(protocol, missingAssets) };
}

/** Where Fresco finds each file of the protocol. */
export function filesToImport({
  hashedFiles,
  missingIds,
  newFiles,
  uploaded,
}: {
  hashedFiles: readonly HashedFile[];
  missingIds: readonly string[];
  /** The files that Fresco asked for, which are in `hashedFiles` too. */
  newFiles: readonly HashedFile[];
  /** In the order of `newFiles`. */
  uploaded: readonly { key: string }[];
}): ImportFile[] {
  return [
    ...hashedFiles.map((each): ImportFile => {
      const { assetId, sha256 } = each;
      const position = newFiles.indexOf(each);
      // Fresco recognises a file by its hash, so it asks for one without.
      if (sha256 !== null && position === -1) {
        return { source: 'stored', assetId, sha256 };
      }
      // By position, because two resources can have files with the same name.
      const uploadedAsset = uploaded[position];
      if (!uploadedAsset) {
        throw new Error(createMessageError(messages.copyAssetUploadFailed));
      }
      return { source: 'uploaded', assetId, key: uploadedAsset.key };
    }),
    ...missingIds.map((assetId): ImportFile => ({
      source: 'missing',
      assetId,
    })),
  ];
}
