import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAppIntl, formatMessageError } from '@codaco/app-i18n/messages';

import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import type { PreviewPayload } from '../messages.ts';
import { openPreviewWindow } from '../openPreviewWindow.ts';

const payload: PreviewPayload = {
  type: 'preview:payload',
  protocol: fixtureProtocol(),
  startStage: 2,
  useSyntheticData: true,
  earlierStageData: false,
  respectSkipLogic: true,
};

const announceReady = (
  source: Window | null,
  origin = window.location.origin,
) => {
  window.dispatchEvent(
    new MessageEvent('message', {
      data: { type: 'preview:ready' },
      source,
      origin,
    }),
  );
};

describe('openPreviewWindow', () => {
  let frame: HTMLIFrameElement;
  let popup: Window;
  const post = vi.fn();
  const open = vi.fn<typeof window.open>();
  const onOpened = vi.fn();

  const openPreview = (
    sent: Parameters<typeof openPreviewWindow>[0]['payload'] = payload,
  ) =>
    openPreviewWindow({
      url: '/preview/',
      payload: sent,
      timeoutMs: 1_500,
      onOpened,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    frame = document.body.appendChild(document.createElement('iframe'));
    if (frame.contentWindow === null) throw new Error('no window');
    popup = frame.contentWindow;
    popup.postMessage = post;
    open.mockReturnValue(popup);
    vi.spyOn(window, 'open').mockImplementation(open);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    frame.remove();
  });

  it('opens the window during the call, so that the browser sees the click', () => {
    void openPreview();

    expect(open).toHaveBeenCalledExactlyOnceWith(
      '/preview/',
      '_blank',
      'popup,width=1280,height=800',
    );
    expect(onOpened).toHaveBeenCalledOnce();
  });

  it('sends the payload each time that the window asks for it', async () => {
    const opening = openPreview();
    expect(post).not.toHaveBeenCalled();

    announceReady(popup);
    await expect(opening).resolves.toEqual({ kind: 'delivered' });
    announceReady(popup);

    expect(post.mock.calls).toEqual([
      [payload, window.location.origin],
      [payload, window.location.origin],
    ]);
  });

  it('sends nothing to another window or another origin', () => {
    void openPreview();

    announceReady(window);
    announceReady(popup, 'https://attacker.example');

    expect(post).not.toHaveBeenCalled();
  });

  it('says that the browser blocked the window', async () => {
    open.mockReturnValue(null);

    await expect(openPreview()).resolves.toEqual({ kind: 'popup-blocked' });
    expect(onOpened).not.toHaveBeenCalled();
  });

  it('says that the window was closed before it asked for the payload', async () => {
    const opening = openPreview();
    Object.defineProperty(popup, 'closed', { value: true });
    await vi.advanceTimersByTimeAsync(1_000);

    await expect(opening).resolves.toEqual({ kind: 'popup-closed' });
  });

  it('fails when the window does not ask for the payload in time', async () => {
    const failure = openPreview().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(1_500);

    const error = await failure;
    expect(error).toBeInstanceOf(Error);
    expect(
      error instanceof Error &&
        formatMessageError(error.message, createAppIntl({ locale: 'en' })),
    ).toBe('Preview window did not load in time. Close it and try again.');

    announceReady(popup);
    expect(post).not.toHaveBeenCalled();
  });

  describe('with a payload that is not known yet', () => {
    const later = () => {
      let give: (found: PreviewPayload | null) => void = () => undefined;
      let fail: (error: Error) => void = () => undefined;
      const promised = new Promise<PreviewPayload | null>((resolve, reject) => {
        give = resolve;
        fail = reject;
      });
      return { promised, give, fail };
    };

    beforeEach(() => {
      vi.spyOn(popup, 'close');
    });

    it('opens the window at once and sends the payload when it is known', async () => {
      const { promised, give } = later();
      const opening = openPreview(promised);
      expect(open).toHaveBeenCalledOnce();

      announceReady(popup);
      // The window has asked, so it is not late.
      await vi.advanceTimersByTimeAsync(2_000);
      expect(post).not.toHaveBeenCalledWith(payload, window.location.origin);

      give(payload);
      await expect(opening).resolves.toEqual({ kind: 'delivered' });
      expect(post).toHaveBeenLastCalledWith(payload, window.location.origin);
    });

    it('goes on telling the window that the payload is being prepared', async () => {
      const preparing = [{ type: 'preview:preparing' }, window.location.origin];
      const { promised, give } = later();
      const opening = openPreview(promised);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(post).not.toHaveBeenCalled();

      announceReady(popup);
      expect(post.mock.calls).toEqual([preparing]);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(post.mock.calls).toEqual([preparing, preparing, preparing]);

      give(payload);
      await opening;
      post.mockClear();
      await vi.advanceTimersByTimeAsync(2_000);
      expect(post).not.toHaveBeenCalled();
    });

    it('closes the window when there is nothing to show', async () => {
      const { promised, give } = later();
      const opening = openPreview(promised);
      announceReady(popup);
      give(null);

      await expect(opening).resolves.toEqual({ kind: 'withdrawn' });
      expect(popup.close).toHaveBeenCalledOnce();
      post.mockClear();
      announceReady(popup);
      expect(post).not.toHaveBeenCalled();
    });

    it('closes the window when the payload cannot be made', async () => {
      const { promised, fail } = later();
      const opening = openPreview(promised);
      fail(new Error('no payload'));

      await expect(opening).rejects.toThrow('no payload');
      expect(popup.close).toHaveBeenCalledOnce();
    });
  });
});
