import { downloadBlob } from '@codaco/fresco-ui/utils/saveBlob';
import type { DownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
import { netcanvasFileName } from '@codaco/protocol-builder-core/download/netcanvasFileName';
import { isRecord } from '@codaco/shared-consts';

export type DownloadOutcome =
  | Readonly<{ status: 'downloaded' }>
  | Readonly<{ status: 'refused'; refusals: readonly DownloadRefusal[] }>
  | Readonly<{ status: 'missingFiles'; names: readonly string[] }>
  | Readonly<{ status: 'failed' }>;

type NotDownloaded = Exclude<
  DownloadOutcome,
  { status: 'downloaded' | 'failed' }
>;

/** What the server answers in place of the file of a draft or a version. */
const isNotDownloaded = (value: unknown): value is NotDownloaded =>
  isRecord(value) &&
  ((value.status === 'refused' && Array.isArray(value.refusals)) ||
    (value.status === 'missingFiles' && Array.isArray(value.names)));

/** Where the file of a published version is. */
export const versionFileUrl = (
  versionId: string,
  {
    withoutMissingFiles = false,
  }: {
    /** Also answers a protocol that lacks files, so that it can be corrected. */
    withoutMissingFiles?: boolean;
  } = {},
) =>
  `/api/protocol-versions/${encodeURIComponent(versionId)}/file${withoutMissingFiles ? '?withoutMissingFiles=true' : ''}`;

/** Saves the protocol file at `url` on the computer of the person. */
export async function downloadProtocol(
  url: string,
  protocolName: string,
): Promise<DownloadOutcome> {
  try {
    const response = await fetch(url);
    if (response.status === 409) {
      const refusal: unknown = await response.json();
      if (isNotDownloaded(refusal)) return refusal;
    }
    if (!response.ok) return { status: 'failed' };
    downloadBlob(await response.blob(), netcanvasFileName(protocolName));
    return { status: 'downloaded' };
  } catch {
    return { status: 'failed' };
  }
}
