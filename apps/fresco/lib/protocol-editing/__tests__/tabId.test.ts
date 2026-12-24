import { beforeEach, describe, expect, it } from 'vitest';

import { claimTabId } from '../tabId';

/** The locks of one browser. `close` is what a browser does to a closed tab. */
const createLocks = () => {
  const held = new Map<string, () => void>();
  const waiting = new Map<string, (() => void)[]>();
  const release = (name: string) => {
    held.delete(name);
    waiting.get(name)?.shift()?.();
  };
  const requestLock = (
    name: string,
    { signal }: { signal: AbortSignal },
    hold: () => Promise<unknown>,
  ) =>
    new Promise<unknown>((resolve, reject) => {
      const grant = () => {
        held.set(name, () => release(name));
        void hold().then(resolve, reject);
      };
      if (!held.has(name)) {
        grant();
        return;
      }
      waiting.set(name, [...(waiting.get(name) ?? []), grant]);
      signal.addEventListener('abort', () => {
        waiting.set(
          name,
          (waiting.get(name) ?? []).filter((one) => one !== grant),
        );
        reject(signal.reason);
      });
    });
  return {
    request: requestLock,
    closeTab: (id: string) =>
      Array.from(held.entries()).find(([name]) => name.includes(id))?.[1](),
  };
};

const createStorage = (copied: Readonly<Record<string, string>> = {}) => {
  const values = new Map(Object.entries(copied));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    copy: () => Object.fromEntries(values),
  };
};

describe('claimTabId', () => {
  let locks: ReturnType<typeof createLocks>;
  beforeEach(() => {
    locks = createLocks();
  });

  const open = (storage: ReturnType<typeof createStorage>) =>
    claimTabId({ storage, locks, waitMs: 20 });

  it('gives a tab an id that the server accepts', async () => {
    expect(await open(createStorage())).toMatch(/^[\w-]{8,64}$/);
  });

  it('gives a duplicated tab, whose storage is a copy, an id of its own', async () => {
    const storage = createStorage();
    const first = await open(storage);
    const copy = createStorage(storage.copy());
    const second = await open(copy);
    expect(second).not.toBe(first);

    // Both keep their own id when they are loaded again.
    locks.closeTab(first);
    locks.closeTab(second);
    expect(await open(storage)).toBe(first);
    expect(await open(copy)).toBe(second);
  });

  it('keeps the id over a reload, also while the old page still closes', async () => {
    const storage = createStorage();
    const first = await open(storage);
    const reloaded = open(storage);
    locks.closeTab(first);
    expect(await reloaded).toBe(first);
  });

  it('gives every page a new id in a browser without locks', async () => {
    const storage = createStorage();
    const first = await claimTabId({ storage, locks: undefined, waitMs: 20 });
    const second = await claimTabId({ storage, locks: undefined, waitMs: 20 });
    expect(second).not.toBe(first);
  });
});
