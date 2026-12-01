import { render, screen } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import JoinedSlides from '../JoinedSlides';

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

/** Every element measures as this size inside, the stage included. */
const measureAs = (width: number, height: number) => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => width,
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => height,
  });
};

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
});

const renderSlides = () =>
  render(
    <MotionConfig reducedMotion="never">
      <JoinedSlides
        index={0}
        direction={null}
        placement="start"
        header="person"
        renderHeader={() => <span>Alex</span>}
        renderAnswers={() => null}
        onSettled={() => undefined}
      />
    </MotionConfig>,
  );

/** The element that moves the person in the header as they arrive. */
const arriving = () => {
  const mover = screen
    .getByText('Alex')
    .closest<HTMLElement>('[data-slide-header] > div');
  if (!mover) throw new Error('Alex has no element that moves them.');
  return mover;
};

describe('JoinedSlides', () => {
  it('brings the first person in across the top edge of the form, when the stage is taller than it is wide', async () => {
    await withAnimationsEnabled(async () => {
      measureAs(700, 1200);
      renderSlides();

      expect(arriving().style.opacity).toBe('0');
      expect(arriving().style.transform).toBe('translateX(56px) scale(0.7)');
    });
  });

  it('brings the first person in down the start edge of the form, when the stage is wider than it is tall', async () => {
    await withAnimationsEnabled(async () => {
      measureAs(1200, 700);
      renderSlides();

      expect(arriving().style.opacity).toBe('0');
      expect(arriving().style.transform).toBe('translateY(56px) scale(0.7)');
    });
  });
});
