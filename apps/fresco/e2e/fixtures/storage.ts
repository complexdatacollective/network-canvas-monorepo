import { createHash } from 'node:crypto';

import type { Page } from 'playwright/test';

import { expect } from './app';
import type { Database } from './db';

const sha256 = (content: Buffer | string) =>
  createHash('sha256').update(content).digest('hex');

/**
 * Reads every stored file in the browser, from the storage and with its signed
 * address, and compares it with the file that was imported.
 */
export async function expectStoredFiles(
  page: Page,
  db: Database,
  files: Readonly<Record<string, Buffer | string>>,
) {
  const assets = await db.asset.findMany({
    where: { name: { in: Object.keys(files) } },
    select: { key: true, name: true },
  });
  expect(new Set(assets.map(({ name }) => name))).toEqual(
    new Set(Object.keys(files)),
  );
  for (const { key, name } of assets) {
    const stored = await page.evaluate(async (address) => {
      const response = await fetch(address);
      const hash = await crypto.subtle.digest(
        'SHA-256',
        await response.arrayBuffer(),
      );
      return {
        origin: new URL(response.url).origin,
        sha256: Array.from(new Uint8Array(hash), (byte) =>
          byte.toString(16).padStart(2, '0'),
        ).join(''),
      };
    }, `/api/assets/${key}`);
    expect(stored.sha256, name).toBe(sha256(files[name] ?? ''));
    expect(stored.origin).not.toBe(new URL(page.url()).origin);
  }
}
