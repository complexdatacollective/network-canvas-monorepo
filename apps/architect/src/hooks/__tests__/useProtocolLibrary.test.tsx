// Dexie's liveQuery needs an IndexedDB to observe, even with its reads mocked.
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { Dexie } from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listProtocols: vi.fn(),
  listLegacyProtocols: vi.fn(),
  legacyLibraryExists: vi.fn(),
  listLegacyProtocolChoices: vi.fn(),
  reportError: vi.fn(),
}));

vi.mock('~/utils/protocolLibrary', () => ({
  listProtocols: mocks.listProtocols,
  listLegacyProtocolChoices: mocks.listLegacyProtocolChoices,
}));
vi.mock('~/utils/legacyProtocolLibrary', () => ({
  listLegacyProtocols: mocks.listLegacyProtocols,
  legacyLibraryExists: mocks.legacyLibraryExists,
}));
vi.mock('~/utils/reportError', () => ({ reportError: mocks.reportError }));

import { useProtocolLibrary } from '../useProtocolLibrary';

const own = [{ id: 'own-1' }];
const legacy = [{ id: 'legacy-1' }];
const choices = [{ legacyId: 'legacy-1', choice: 'legacy', updatedAt: 1 }];

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.listProtocols.mockResolvedValue(own);
  mocks.listLegacyProtocols.mockResolvedValue(legacy);
  mocks.listLegacyProtocolChoices.mockResolvedValue(choices);
  mocks.legacyLibraryExists.mockResolvedValue(true);
});

describe('useProtocolLibrary', () => {
  it('lists both libraries and the remembered choices', async () => {
    const { result } = renderHook(() => useProtocolLibrary());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current).toEqual({
      protocols: own,
      legacyProtocols: legacy,
      legacyChoices: choices,
      isLoaded: true,
      status: 'read',
      readAgain: expect.any(Function),
    });
  });

  it('is not loaded until Architect 8’s library has been read too', async () => {
    mocks.listLegacyProtocols.mockReturnValue(new Promise(() => undefined));

    const { result } = renderHook(() => useProtocolLibrary());

    await waitFor(() => expect(result.current.protocols).toEqual(own));
    expect(result.current.isLoaded).toBe(false);
    expect(result.current.status).toBe('reading');
  });

  it('counts its own library as loaded, but not as read, when it cannot be read', async () => {
    const error = new Error('unreadable');
    mocks.listProtocols.mockRejectedValue(error);

    const { result } = renderHook(() => useProtocolLibrary());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.protocols).toEqual([]);
    expect(result.current.legacyProtocols).toEqual(legacy);
    expect(result.current.status).toBe('unreadable');
    expect(mocks.reportError).toHaveBeenCalledWith(error, {
      operation: 'library-list',
    });
  });

  it('reads both libraries again when asked, without hiding the page', async () => {
    mocks.listProtocols.mockRejectedValue(new Error('unreadable'));
    mocks.listLegacyProtocolChoices.mockResolvedValue([]);
    const wasLoaded: boolean[] = [];
    const { result } = renderHook(() => {
      const library = useProtocolLibrary();
      wasLoaded.push(library.isLoaded);
      return library;
    });
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    wasLoaded.length = 0;

    // It fails again.
    act(() => result.current.readAgain());
    expect(result.current.status).toBe('reading');
    await waitFor(() => expect(result.current.status).toBe('unreadable'));

    mocks.listProtocols.mockResolvedValue(own);
    mocks.listLegacyProtocolChoices.mockResolvedValue(choices);
    act(() => result.current.readAgain());
    await waitFor(() => expect(result.current.status).toBe('read'));
    expect(result.current.protocols).toEqual(own);
    await waitFor(() => expect(result.current.legacyChoices).toEqual(choices));
    expect(wasLoaded).not.toContain(false);
  });

  it('opens a database again that could not be opened', async () => {
    const { listProtocols } = await vi.importActual<
      typeof import('~/utils/protocolLibrary')
    >('~/utils/protocolLibrary');
    const { assetDb } = await import('~/utils/assetDB');
    mocks.listProtocols.mockImplementation(listProtocols);
    const error = new DOMException('The disk is full', 'InvalidStateError');
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw error;
    });
    try {
      const { result, unmount } = renderHook(() => useProtocolLibrary());
      await waitFor(() => expect(result.current.status).toBe('unreadable'));
      expect(mocks.reportError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ inner: error }),
        { operation: 'library-list' },
      );

      open.mockRestore();
      act(() => result.current.readAgain());
      await waitFor(() => expect(result.current.status).toBe('read'));
      expect(result.current.protocols).toEqual([]);

      // And it is told about changes from now on.
      await assetDb
        .table<{ id: string; updatedAt: number }>('protocols')
        .put({ id: 'later', updatedAt: 1 });
      await waitFor(() =>
        expect(result.current.protocols).toEqual([
          { id: 'later', updatedAt: 1 },
        ]),
      );
      unmount();
    } finally {
      open.mockRestore();
      await assetDb.delete();
    }
  });

  it('keeps the protocols it read last when a later read fails, and reads again at the next change', async () => {
    // A real table, because its changes are what makes the query read again.
    const database = new Dexie('library-of-the-test');
    database.version(1).stores({ protocols: 'id' });
    const table = database.table<{ id: string }>('protocols');
    await table.put({ id: 'a' });
    const error = new Error('unreadable');
    let unreadable = false;
    mocks.listProtocols.mockImplementation(async () => {
      const rows = await table.toArray();
      if (unreadable) throw error;
      return rows;
    });

    const { result, unmount } = renderHook(() => useProtocolLibrary());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.protocols).toEqual([{ id: 'a' }]);

    unreadable = true;
    await table.put({ id: 'b' });
    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledOnce());
    expect(result.current.protocols).toEqual([{ id: 'a' }]);
    expect(result.current.isLoaded).toBe(true);
    expect(result.current.status).toBe('read');

    unreadable = false;
    await table.put({ id: 'c' });
    await waitFor(() =>
      expect(result.current.protocols).toEqual([
        { id: 'a' },
        { id: 'b' },
        { id: 'c' },
      ]),
    );

    unmount();
    await database.delete();
  });

  it('waits at most a second for a read that does not settle, and lists what arrives later', async () => {
    let finishReading: (rows: typeof own) => void = () => undefined;
    mocks.listProtocols.mockReturnValue(
      new Promise((resolve) => {
        finishReading = resolve;
      }),
    );
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const { result } = renderHook(() => useProtocolLibrary());
      act(() => {
        vi.advanceTimersByTime(900);
      });
      expect(result.current.isLoaded).toBe(false);
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(result.current.isLoaded).toBe(true);
      expect(result.current.protocols).toEqual([]);
      expect(result.current.status).toBe('reading');

      vi.useRealTimers();
      finishReading(own);
      await waitFor(() => expect(result.current.protocols).toEqual(own));
      expect(result.current.isLoaded).toBe(true);
      await waitFor(() => expect(result.current.status).toBe('read'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('still lists Architect 8’s protocols when the choices cannot be read', async () => {
    mocks.listLegacyProtocolChoices.mockRejectedValue(new Error('blocked'));

    const { result } = renderHook(() => useProtocolLibrary());

    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.legacyProtocols).toEqual(legacy);
    expect(result.current.legacyChoices).toEqual([]);
    expect(mocks.reportError).toHaveBeenCalled();
  });

  describe('when Architect 8’s library does not exist yet', () => {
    beforeEach(() => {
      mocks.legacyLibraryExists.mockResolvedValue(false);
      mocks.listLegacyProtocols.mockResolvedValue([]);
    });

    it('reads it once it appears, when this window is focused again', async () => {
      const { result } = renderHook(() => useProtocolLibrary());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));
      expect(result.current.legacyProtocols).toEqual([]);

      // Architect 8, in another tab, creates its library and saves to it.
      mocks.legacyLibraryExists.mockResolvedValue(true);
      mocks.listLegacyProtocols.mockResolvedValue(legacy);
      act(() => {
        window.dispatchEvent(new Event('focus'));
      });

      await waitFor(() =>
        expect(result.current.legacyProtocols).toEqual(legacy),
      );
    });

    it('reads it once it appears, when this tab is shown again', async () => {
      const { result } = renderHook(() => useProtocolLibrary());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));

      mocks.legacyLibraryExists.mockResolvedValue(true);
      mocks.listLegacyProtocols.mockResolvedValue(legacy);
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });

      await waitFor(() =>
        expect(result.current.legacyProtocols).toEqual(legacy),
      );
    });

    it('does not read it again while it is still missing', async () => {
      const { result } = renderHook(() => useProtocolLibrary());
      await waitFor(() => expect(result.current.isLoaded).toBe(true));
      const reads = mocks.listLegacyProtocols.mock.calls.length;

      act(() => {
        window.dispatchEvent(new Event('focus'));
      });
      await waitFor(() =>
        expect(mocks.legacyLibraryExists.mock.calls.length).toBeGreaterThan(1),
      );

      expect(mocks.listLegacyProtocols.mock.calls.length).toBe(reads);
    });
  });

  it('stops checking once the library has been found', async () => {
    const { result } = renderHook(() => useProtocolLibrary());
    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    const checks = mocks.legacyLibraryExists.mock.calls.length;

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(mocks.legacyLibraryExists.mock.calls.length).toBe(checks);
  });
});
