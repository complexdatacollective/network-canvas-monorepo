import { buffer } from 'node:stream/consumers';

import JSZip from 'jszip';
import type { Locator } from 'playwright/test';

/** Chooses a button that downloads a file, and reads the file. */
export async function downloadFrom(button: Locator) {
  const waiting = button.page().waitForEvent('download');
  await button.click();
  const download = await waiting;
  return {
    fileName: download.suggestedFilename(),
    content: await buffer(await download.createReadStream()),
  };
}

/** As `downloadFrom`, for an archive. */
export async function downloadArchiveFrom(button: Locator) {
  const { fileName, content } = await downloadFrom(button);
  return { fileName, archive: await JSZip.loadAsync(content) };
}

/** The text of a file in an archive. */
export async function textIn(archive: JSZip, name: string) {
  const file = archive.file(name);
  if (!file) {
    throw new Error(`No ${name} in ${Object.keys(archive.files).join(', ')}`);
  }
  return file.async('string');
}
