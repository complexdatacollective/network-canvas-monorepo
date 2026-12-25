import { type CurrentProtocol as LegacyProtocol } from 'fresco-schema-8/protocol-validation';

import {
  defineMessages,
  createAppIntl,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import {
  type CurrentProtocol,
  type ExtractedAsset,
  type MissingAsset,
} from '@codaco/protocol-validation';

/** A file of a protocol, by the id of its resource. */
type ProtocolFile = Readonly<{ assetId: string; file: File }>;

type Manifest = Pick<CurrentProtocol | LegacyProtocol, 'assetManifest'>;

/** The resources whose files the archive does not contain. */
export const missingFiles = (
  { assetManifest }: Manifest,
  missingAssets: readonly MissingAsset[],
): string[] =>
  missingAssets.map(({ id }) => id).filter((id) => assetManifest?.[id]);

/**
 * The files of a `.netcanvas`, each named as its resource will be stored.
 *
 * Structure of an asset in network canvas protocols:
 *   - An asset in the manifest is an object whose key is a UID.
 *   - The ID property is the same as the key (duplicated for convenience :/)
 *   - Name property is the original file name when added to Architect
 *   - Source property is the internal path to the file in the zip, which is a
 *     separate UID + file extension.
 *   - The type property is one of the NC asset types (e.g. 'image', 'video',
 *     etc.)
 * Assets with type 'apikey' are handled differently:
 *   - They are not actually files. The server reads their value from the protocol.
 *
 * Two different documents are involved, deliberately. The bytes come from the
 * archive, and were resolved against the manifest that shipped inside it —
 * that is the only manifest whose `source` values describe entries that
 * actually exist in that zip. The metadata written alongside them comes from
 * the validated protocol, because that is the document being installed: if an
 * upgrade ever restates an asset, the stored row should describe the protocol
 * Fresco will run, not the one the researcher happened to export.
 *
 * The two are joined on the manifest key, which no upgrade rewrites — an
 * upgrade that did would leave every stage's asset reference dangling and fail
 * validation long before reaching here.
 */
export const protocolFiles = (
  { assetManifest }: Manifest,
  extractedAssets: ExtractedAsset[],
): ProtocolFile[] =>
  extractedAssets.flatMap(({ id, data }) => {
    const entry = assetManifest?.[id];
    // An id the validated manifest no longer lists was dropped by an upgrade,
    // so the protocol being installed does not refer to it.
    if (!entry || entry.type === 'apikey' || typeof data === 'string') {
      return [];
    }
    return [{ assetId: id, file: new File([data], entry.source) }];
  });

/**
 * The SHA-256 of a file, as Fresco stores it, or `null` where the browser has
 * no Web Crypto: it has none on a page that is served without HTTPS.
 */
export async function sha256Of(file: Blob): Promise<string | null> {
  if (!window.isSecureContext) return null;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await fileAsArrayBuffer(file),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

// Helper method for reading a file as an ArrayBuffer. Useful for preparing a
// File to be read by JSZip.
export function fileAsArrayBuffer(
  file: Blob | File,
  formatMessage: (
    message: MessageDescriptor,
    values?: Record<string, string | number>,
  ) => string = createAppIntl({ locale: 'en' }).formatMessage,
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('error', () => {
      reader.abort();
      reject(new Error(formatMessage(messages.unreadable)));
    });

    reader.addEventListener('load', () => {
      if (!reader.result || typeof reader.result === 'string') {
        reject(new Error(formatMessage(messages.unreadable)));
        return;
      }

      resolve(reader.result);
    });

    reader.readAsArrayBuffer(file);
  });
}

const messages = defineMessages({
  unreadable: {
    id: 'fresco.protocolImport.files.unreadable',
    defaultMessage: 'The file could not be read.',
    description:
      'Error raised when the browser cannot read a protocol file the researcher chose to import (upload), so the import of that protocol file stops.',
  },
});
