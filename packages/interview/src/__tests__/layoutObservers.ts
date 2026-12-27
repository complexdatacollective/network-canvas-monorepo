/**
 * What a test gives in place of the browser's observers of layout, because
 * jsdom lays nothing out. `vitest.setup.ts` installs a `ResizeObserver` that
 * never reports; these are for a test that needs more than that.
 */

import { afterEach, beforeAll, beforeEach, vi } from 'vitest';

/** An observer that never reports anything. */
export class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

/** Reports each element as wholly in view, as soon as it is observed. */
export class ImmediateIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  // Reported after mount, as a real observer would, so motion's viewport
  // handlers are not run before the element they animate exists.
  observe(target: Element) {
    const bounds = target.getBoundingClientRect();
    queueMicrotask(() =>
      this.callback(
        [
          {
            target,
            isIntersecting: true,
            intersectionRatio: 1,
            boundingClientRect: bounds,
            intersectionRect: bounds,
            rootBounds: null,
            time: 0,
          },
        ],
        this,
      ),
    );
  }

  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

const MEASURED_SIZE = 96;

class MeasuringResizeObserver {
  callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: { width: MEASURED_SIZE, height: MEASURED_SIZE },
          borderBoxSize: [
            { inlineSize: MEASURED_SIZE, blockSize: MEASURED_SIZE },
          ],
        } as unknown as ResizeObserverEntry,
      ],
      this,
    );
  }
  unobserve() {}
  disconnect() {}
}

/**
 * Gives every element the same size, for a pedigree, which measures a person's
 * symbol off screen before it lays the family out. Also turns off Base UI's
 * animations, and supplies the pointer capture that jsdom lacks. Call it at the
 * top of a test file: it registers its own hooks.
 */
export const stubMeasuredLayout = (): void => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', MeasuringResizeObserver);
    vi.stubGlobal('IntersectionObserver', StubObserver);
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
    // The canvas's drag-to-pan captures the pointer.
    Element.prototype.setPointerCapture = () => undefined;
    Element.prototype.releasePointerCapture = () => undefined;
    Element.prototype.hasPointerCapture = () => false;
  });

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: MEASURED_SIZE, height: MEASURED_SIZE }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
};
