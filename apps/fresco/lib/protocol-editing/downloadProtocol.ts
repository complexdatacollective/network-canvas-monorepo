import type { DownloadOutcome } from '@codaco/protocol-builder/host/editorHost';
import { isRecord } from '@codaco/shared-consts';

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

const twoDigits = (value: number) => String(value).padStart(2, '0');

const fileNameOf = (protocolName: string) => {
  const now = new Date();
  const date = [
    now.getFullYear(),
    twoDigits(now.getMonth() + 1),
    twoDigits(now.getDate()),
  ].join('-');
  const time = `${twoDigits(now.getHours())}-${twoDigits(now.getMinutes())}`;
  return `${protocolName.replace(/\.netcanvas$/u, '').replace(/\s+/gu, '_')}-${date}_${time}.netcanvas`;
};

const saveFile = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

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
    saveFile(await response.blob(), fileNameOf(protocolName));
    return { status: 'downloaded' };
  } catch {
    return { status: 'failed' };
  }
}
