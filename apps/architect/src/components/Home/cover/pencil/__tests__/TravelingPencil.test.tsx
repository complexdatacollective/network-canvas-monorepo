import { act, render } from '@testing-library/react';
import { createRef } from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import TravelingPencil from '../TravelingPencil';

// jsdom has no canvas and no layout. This page is empty and 1200 by 800, and
// each call that puts a drawing on the canvas is counted.
const putOnPage = vi.fn();
const context = (drawImage: () => void) =>
  new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'drawImage') return drawImage;
        if (name === 'createImageData') return () => ({ data: [] });
        // Without a pattern, the ink is the plain color.
        if (name === 'createPattern') return () => null;
        return () => undefined;
      },
      set: () => true,
    },
  );

let frames: FrameRequestCallback[] = [];
let now = 0;
/** Draws the frames of so many seconds, for as long as any are asked for. */
const pass = (seconds: number) => {
  const end = now + seconds * 1000;
  while (now < end) {
    now += 50;
    for (const frame of frames.splice(0)) frame(now);
  }
};

let isFocused = true;
const turnTo = (isArchitect: boolean) => {
  isFocused = isArchitect;
  act(() => {
    window.dispatchEvent(new Event(isArchitect ? 'focus' : 'blur'));
    vi.advanceTimersByTime(0);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  frames = [];
  now = 0;
  isFocused = true;
  putOnPage.mockClear();
  vi.spyOn(document, 'hasFocus').mockImplementation(() => isFocused);
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    frames.push(frame),
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext = () => context(() => undefined);
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => context(putOnPage) as never,
  );
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 1200, 800),
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(800);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('<TravelingPencil />', () => {
  it('rests while another window is used, and goes on from there', () => {
    render(<TravelingPencil picture={createRef()} state="moving" />);
    pass(1);
    expect(putOnPage).not.toHaveBeenCalled();
    pass(1);
    expect(putOnPage).toHaveBeenCalled();

    turnTo(false);
    expect(frames).toHaveLength(0);

    // An hour later, the drawing is still there, and not begun again.
    now += 3_600_000;
    putOnPage.mockClear();
    turnTo(true);
    expect(frames).toHaveLength(1);
    pass(0.1);
    expect(putOnPage).toHaveBeenCalled();
  });

  it('shows complete drawings if the page changes while another window is used', async () => {
    render(<TravelingPencil picture={createRef()} state="moving" />);
    turnTo(false);
    putOnPage.mockClear();
    document.documentElement.lang = 'ar';
    onTestFinished(() => document.documentElement.removeAttribute('lang'));
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(putOnPage).toHaveBeenCalledTimes(5);
    expect(frames).toHaveLength(0);
  });

  it('does not begin before the window is used', () => {
    isFocused = false;
    render(<TravelingPencil picture={createRef()} state="moving" />);
    expect(frames).toHaveLength(0);
    turnTo(true);
    expect(frames).toHaveLength(1);
  });

  it('stays paused when the researcher comes back', () => {
    render(<TravelingPencil picture={createRef()} state="paused" />);
    turnTo(false);
    turnTo(true);
    expect(frames).toHaveLength(0);
  });
});
