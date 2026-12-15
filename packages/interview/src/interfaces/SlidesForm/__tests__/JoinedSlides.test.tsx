import { render, screen } from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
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

/** The person's width, and the form card's (42rem), in px. */
const PERSON = 128;
const CARD = 672;

/**
 * The stage measures `width` by `height` inside. The header measures as wide
 * as a person once someone is shown in it, and every other element as wide as
 * the form card.
 */
const measureAs = (width: number, height: number) => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => width,
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => height,
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (!this.hasAttribute('data-slide-header')) return CARD;
      // Its first child is the join, drawn whether or not anyone is shown.
      return this.childElementCount > 1 ? PERSON : 0;
    },
  });
};

/**
 * jsdom does not load Tailwind, so the lengths that decide whether the person
 * fits beside the form are given here for the classes that set them: the
 * stage's side padding, and the gap between the person and the form. The gap
 * is 18px, its width at a larger text size, so a gap that is assumed rather
 * than measured is caught.
 */
const LENGTHS: Record<string, Partial<Record<string, string>>> = {
  'px-4': { paddingInlineStart: '16px', paddingInlineEnd: '16px' },
  'gap-x-3': { columnGap: '18px' },
};
const PADDING = 16;
const GAP = 18;
const RING = 14;

const realGetComputedStyle = globalThis.getComputedStyle.bind(globalThis);

beforeEach(() => {
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation(
    (element, pseudo) => {
      const style = realGetComputedStyle(element, pseudo);
      const lengths: Partial<Record<string, string>> = Object.assign(
        {},
        ...Object.entries(LENGTHS)
          .filter(([name]) => element.classList.contains(name))
          .map(([, set]) => set),
      );
      return new Proxy(style, {
        get(target, key) {
          const length = typeof key === 'string' ? lengths[key] : undefined;
          if (length !== undefined) return length;
          const value: unknown = Reflect.get(target, key);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
  Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
  Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth');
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

/**
 * Whether the person is laid out beside the form: the join is drawn towards
 * +x and turned a quarter turn to face a form below the person.
 */
const isBeside = () => {
  const facing = screen
    .getByText('Alex')
    .closest('[data-slide-header]')
    ?.querySelector('svg > g')
    ?.getAttribute('transform');
  if (facing === undefined || facing === null) {
    throw new Error('The header has no join.');
  }
  return !facing.endsWith('rotate(90)');
};

// Beside the form, the person needs their own width, the gap and the join's
// ring on each side of the centred card, inside the stage's side padding: a
// stage at least 2 × 16 + 672 + 2 × (128 + 18 + 14) = 1024px wide.
const FITS = 2 * PADDING + CARD + 2 * (PERSON + GAP + RING);
const layouts = [
  [
    'with room beside the form, in a stage taller than it is wide',
    1200,
    1600,
    true,
  ],
  ['with just enough room beside the form', FITS, 700, true],
  ['with 1px too little room beside the form', FITS - 1, 700, false],
  [
    'without room beside the form, in a stage wider than it is tall',
    900,
    700,
    false,
  ],
] as const;

describe('JoinedSlides', () => {
  it.each(layouts)(
    'grows the first person into place where they will stay, %s',
    async (_, width, height, beside) => {
      await withAnimationsEnabled(async () => {
        measureAs(width, height);
        render(<Slides index={0} />);

        // Already where they will stay once render returns, so they are
        // never painted beside a form that they do not fit beside.
        expect(isBeside()).toBe(beside);
        expect(arriving('Alex').style.opacity).toBe('0');
        expect(arriving('Alex').style.transform).toBe('scale(0.6)');
      });
    },
  );

  // Above the form the next person arrives across its top edge; beside it,
  // down its start edge.
  it.each([
    [...layouts[0], 'translateY'],
    [...layouts[1], 'translateY'],
    [...layouts[2], 'translateX'],
    [...layouts[3], 'translateX'],
  ] as const)(
    'brings the next person in along the edge they join, %s',
    async (_, width, height, _beside, along) => {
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
