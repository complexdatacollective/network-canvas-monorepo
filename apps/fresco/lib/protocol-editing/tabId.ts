import { createId } from '@paralleldrive/cuid2';

const STORAGE_KEY = 'fresco-editor-tab';

/** How long the page that a reload replaces has to give up its id. */
const WAIT_MS = 500;

type TabIdOptions = Readonly<{
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  /** Absent on a page that was not sent over HTTPS. */
  locks:
    | Readonly<{
        request: (
          name: string,
          options: { signal: AbortSignal },
          use: () => Promise<unknown>,
        ) => Promise<unknown>;
      }>
    | undefined;
  waitMs: number;
}>;

/**
 * The id of a tab, which a reload keeps. A duplicated tab begins with a copy of
 * the storage, and so of the id, but the lock on that id stays with the first
 * tab for as long as it is open. The copy then gets an id of its own.
 */
export async function claimTabId({
  storage,
  locks,
  waitMs,
}: TabIdOptions): Promise<string> {
  if (locks === undefined) return createId();

  const claim = (id: string) =>
    new Promise<boolean>((resolve) => {
      locks
        .request(
          `${STORAGE_KEY}:${id}`,
          { signal: AbortSignal.timeout(waitMs) },
          () => {
            resolve(true);
            // Kept until the browser closes the page.
            return new Promise(() => {});
          },
        )
        .catch(() => resolve(false));
    });

  const stored = storage.getItem(STORAGE_KEY);
  if (stored !== null && (await claim(stored))) return stored;
  const id = createId();
  storage.setItem(STORAGE_KEY, id);
  await claim(id);
  return id;
}

let claimed: Promise<string> | undefined;

/** The id of this tab: the same for every protocol that is opened in it. */
export const tabId = (): Promise<string> => {
  claimed ??= claimTabId({
    storage: sessionStorage,
    locks: 'locks' in navigator ? navigator.locks : undefined,
    waitMs: WAIT_MS,
  });
  return claimed;
};
