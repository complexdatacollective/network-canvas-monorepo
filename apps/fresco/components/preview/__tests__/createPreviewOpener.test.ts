import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPreviewOpener } from '../createPreviewOpener';
import { launchPayload } from './launchPayload';

const createPopup = () => ({
  postMessage: vi.fn(),
  close: vi.fn(),
  closed: false,
});
let popup = createPopup();
const openWindow = vi.fn((): unknown => popup);

const launch = {
  protocol: launchPayload().protocol,
  startStage: 0,
  useSyntheticData: true,
  earlierStageData: false,
  respectSkipLogic: true,
};
const open = createPreviewOpener({
  summary: { lineageId: 'study', versions: [] },
  source: 'draft',
});

const ask = () => {
  const event = new MessageEvent('message', {
    data: { type: 'preview:ready' },
    origin: window.location.origin,
  });
  Object.defineProperty(event, 'source', { value: popup });
  window.dispatchEvent(event);
};

beforeEach(() => {
  vi.clearAllMocks();
  // The window of an earlier test can still be asked for its protocol.
  popup = createPopup();
  vi.stubGlobal('open', openWindow);
});
afterEach(() => vi.unstubAllGlobals());

describe('opening a preview', () => {
  it('opens the window in the click, before the protocol is known', async () => {
    const found = Promise.withResolvers<typeof launch>();
    const opened = open(found.promise);
    expect(openWindow).toHaveBeenCalledExactlyOnceWith(
      '/preview',
      '_blank',
      'popup,width=1280,height=800',
    );
    ask();
    expect(popup.postMessage).toHaveBeenCalledExactlyOnceWith(
      { type: 'preview:preparing' },
      window.location.origin,
    );
    found.resolve(launch);
    await expect(opened).resolves.toEqual({ kind: 'delivered' });
  });

  it('sends the settings, and what the window needs to read the files', async () => {
    const opened = open(launch);
    ask();
    await opened;
    const expected = {
      ...launch,
      type: 'preview:payload',
      lineageId: 'study',
      source: 'draft',
      version: 1,
    };
    expect(popup.postMessage).toHaveBeenLastCalledWith(
      expected,
      window.location.origin,
    );

    // The window was reloaded.
    ask();
    expect(popup.postMessage).toHaveBeenCalledTimes(2);
    expect(popup.postMessage).toHaveBeenLastCalledWith(
      expected,
      window.location.origin,
    );
  });

  it('says when the browser blocked the window', async () => {
    openWindow.mockReturnValueOnce(null);
    await expect(open(launch)).resolves.toEqual({ kind: 'popup-blocked' });
  });
});
