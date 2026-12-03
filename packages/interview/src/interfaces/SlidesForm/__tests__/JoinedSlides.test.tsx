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

const people = ['Alex', 'Sam'];

function Slides({ index }: { index: number }) {
  return (
    <MotionConfig reducedMotion="never">
      <JoinedSlides
        index={index}
        direction={index === 0 ? null : 'forwards'}
        placement="start"
        header="person"
        renderHeader={(at) => <span>{people[at]}</span>}
        renderAnswers={() => null}
        onSettled={() => undefined}
      />
    </MotionConfig>
  );
}

/** The element that moves a person in the header as they arrive. */
const arriving = (name: string) => {
  const mover = screen
    .getByText(name)
    .closest<HTMLElement>('[data-slide-header] > div');
  if (!mover) throw new Error(`${name} has no element that moves them.`);
  return mover;
};

describe('JoinedSlides', () => {
  it.each([
    ['taller than it is wide', 700, 1200],
    ['wider than it is tall', 1200, 700],
  ])(
    'grows the first person into place where they will stay, when the stage is %s',
    async (_, width, height) => {
      await withAnimationsEnabled(async () => {
        measureAs(width, height);
        render(<Slides index={0} />);

        expect(arriving('Alex').style.opacity).toBe('0');
        expect(arriving('Alex').style.transform).toBe('scale(0.6)');
      });
    },
  );

  // Above the form the next person arrives across its top edge; beside it,
  // down its start edge.
  it.each([
    ['taller than it is wide', 700, 1200, 'translateX'],
    ['wider than it is tall', 1200, 700, 'translateY'],
  ])(
    'brings the next person in along the edge they join, when the stage is %s',
    async (_, width, height, along) => {
      await withAnimationsEnabled(async () => {
        measureAs(width, height);
        const { rerender } = render(<Slides index={0} />);

        rerender(<Slides index={1} />);

        expect(arriving('Sam').style.opacity).toBe('0');
        expect(arriving('Sam').style.transform).toBe(
          `${along}(56px) scale(0.7)`,
        );
      });
    },
  );
});
