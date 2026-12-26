import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EditorResources } from '../../host/editorHost.ts';
import { useAssetResolver } from '../useAssetResolver.ts';

const readBlob = vi.fn<EditorResources['readBlob']>();

let createUrlSpy: ReturnType<typeof vi.spyOn>;
let revokeUrlSpy: ReturnType<typeof vi.spyOn>;
let urlCounter = 0;

// Holds a read open so a second request, an unmount, or both can happen while
// it is still in flight — the window this hook has to get right.
function defer<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  readBlob.mockReset();
  urlCounter = 0;
  globalThis.URL.createObjectURL = vi.fn(() => `blob:test/${++urlCounter}`);
  globalThis.URL.revokeObjectURL = vi.fn();
  createUrlSpy = vi.spyOn(globalThis.URL, 'createObjectURL');
  revokeUrlSpy = vi.spyOn(globalThis.URL, 'revokeObjectURL');
});

afterEach(() => {
  createUrlSpy.mockRestore();
  revokeUrlSpy.mockRestore();
});

describe('useAssetResolver', () => {
  it('returns an object URL for the file that the host reads', async () => {
    const blob = new Blob(['x'], { type: 'image/png' });
    readBlob.mockResolvedValueOnce(blob);

    const { result } = renderHook(() => useAssetResolver(readBlob));
    const url = await result.current('a1');

    expect(url).toBe('blob:test/1');
    expect(createUrlSpy).toHaveBeenCalledWith(blob);
    expect(readBlob).toHaveBeenCalledWith('a1');
  });

  it('caches subsequent requests for the same asset', async () => {
    const blob = new Blob(['x']);
    readBlob.mockResolvedValue(blob);

    const { result } = renderHook(() => useAssetResolver(readBlob));
    const first = await result.current('a1');
    const second = await result.current('a1');

    expect(second).toBe(first);
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(readBlob).toHaveBeenCalledTimes(1);
  });

  it('revokes all issued URLs on unmount', async () => {
    readBlob.mockImplementation((assetId: string) =>
      Promise.resolve(new Blob([assetId])),
    );

    const { result, unmount } = renderHook(() => useAssetResolver(readBlob));
    const u1 = await result.current('a1');
    const u2 = await result.current('a2');
    expect(u1).not.toBe(u2);

    unmount();

    expect(revokeUrlSpy).toHaveBeenCalledWith(u1);
    expect(revokeUrlSpy).toHaveBeenCalledWith(u2);
  });

  it('rejects when the host has no file', async () => {
    readBlob.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useAssetResolver(readBlob));
    await expect(result.current('missing')).rejects.toThrow(/missing/);
  });

  // A stage can request the same asset from several components in one commit
  // (two name-generator panels on one roster, an image used by more than one
  // content item). Without a single-flight index both requests miss the cache,
  // both mint, and the second cache write orphans the first URL — nothing holds
  // it, so unmount cannot revoke it either.
  it('mints one URL when two callers request the same asset concurrently', async () => {
    const deferred = defer<Blob>();
    readBlob.mockReturnValue(deferred.promise);

    const { result } = renderHook(() => useAssetResolver(readBlob));
    const first = result.current('a1');
    const second = result.current('a1');
    deferred.resolve(new Blob(['x']));

    expect(await first).toBe(await second);
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(readBlob).toHaveBeenCalledTimes(1);
  });

  it('revokes every URL it minted when two callers raced for it', async () => {
    const deferred = defer<Blob>();
    readBlob.mockReturnValue(deferred.promise);

    const { result, unmount } = renderHook(() => useAssetResolver(readBlob));
    const first = result.current('a1');
    const second = result.current('a1');
    deferred.resolve(new Blob(['x']));
    await Promise.all([first, second]);

    unmount();

    // Every minted URL is accounted for: as many revokes as mints — and a mint
    // did happen, so this cannot pass by minting nothing.
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledTimes(createUrlSpy.mock.calls.length);
  });

  // Pins the teardown guard. In the shipped preview this is close to
  // unobservable — PreviewSession is the root of its own popup document, so its
  // routine unmount *is* that document unloading, and the browser revokes every
  // object URL in an unloading document's realm. It bites on the one path that
  // unmounts it inside a live document: an error boundary swapping in its
  // fallback after a render throw.
  it('does not mint a URL for a read that lands after teardown', async () => {
    const deferred = defer<Blob>();
    readBlob.mockReturnValue(deferred.promise);

    const { result, unmount } = renderHook(() => useAssetResolver(readBlob));
    const pending = result.current('a1');
    unmount();
    deferred.resolve(new Blob(['x']));

    await expect(pending).rejects.toThrow(/Preview closed/);
    expect(createUrlSpy).not.toHaveBeenCalled();
  });

  it('does not serve a revoked URL to a request made after teardown', async () => {
    readBlob.mockResolvedValue(new Blob(['x']));

    const { result, unmount } = renderHook(() => useAssetResolver(readBlob));
    const url = await result.current('a1');
    unmount();
    expect(revokeUrlSpy).toHaveBeenCalledWith(url);

    await expect(result.current('a1')).rejects.toThrow(/Preview closed/);
  });

  it('retries a failed read instead of replaying its rejection', async () => {
    readBlob.mockResolvedValueOnce(null);
    readBlob.mockResolvedValueOnce(new Blob(['x']));

    const { result } = renderHook(() => useAssetResolver(readBlob));
    await expect(result.current('a1')).rejects.toThrow();
    await expect(result.current('a1')).resolves.toBe('blob:test/1');
  });
});
