import { env } from '~/env';

// `scripts/setup-database.ts` uses this module, so it must not import anything
// that only runs inside Next.js.

/**
 * A pull request preview has a copy of another database, storage settings
 * included, so the files belong to that database too. A file that nothing in
 * the copy uses may be in use in the original.
 */
export const isStorageShared = () => Boolean(env.PREVIEW_DATABASE_BRANCH);

export function assertStorageIsNotShared(): void {
  if (isStorageShared()) {
    throw new Error('A preview does not delete stored files');
  }
}
