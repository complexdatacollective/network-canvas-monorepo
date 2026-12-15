import { render, screen, waitFor } from '@testing-library/react';
import {
  MotionConfig,
  MotionGlobalConfig,
  type TargetAndTransition,
  type Variants,
} from 'motion/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import {
  type ChangeStyle,
  changeStyle,
  FIRST_ARRIVAL,
  MOTION,
  REDUCED,
} from '../../../components/Joined/motion';
import JoinedPair, {
  connectionVariants,
  pairPersonVariants,
} from '../JoinedPair';
import JoinedSlides from '../JoinedSlides';

// jsdom lays nothing out, so a layout animation cannot be seen moving. Each
// motion.div instead shows on its element the `layout` it was given and the
// place in the order of arrival in its `custom` style.
vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  const MotionDiv = actual.motion.div;
  const stepOf = (custom: unknown) =>
    typeof custom === 'object' &&
    custom !== null &&
    'step' in custom &&
    typeof custom.step === 'number'
      ? String(custom.step)
      : undefined;
  const Div = (props: ComponentProps<typeof MotionDiv>) => (
    <MotionDiv
      {...props}
      data-motion-layout={String(props.layout ?? false)}
      data-motion-step={stepOf(props.custom)}
    />
  );
  return {
    ...actual,
    motion: new Proxy(actual.motion, {
      get: (target, key, receiver) =>
        key === 'div' ? Div : Reflect.get(target, key, receiver),
    }),
  };
});

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
});

// Each connection shares a person with the next: Alex in the same place,
// then Rosalind in the other.
const connections = [
  { id: 'alex-sam', from: 'Alex', to: 'Sam' },
  { id: 'alex-rosalind', from: 'Alex', to: 'Rosalind' },
  { id: 'rosalind-sam', from: 'Rosalind', to: 'Sam' },
  // A reciprocal pair, then Sam in a place they did not hold in it.
  { id: 'sam-rosalind', from: 'Sam', to: 'Rosalind' },
  { id: 'jordan-sam', from: 'Jordan', to: 'Sam' },
];

const part = (name: string) => ({ id: name, content: <span>{name}</span> });

function Pairs({ index }: { index: number }) {
  return (
    <JoinedSlides
      index={index}
      direction={index === 0 ? null : 'forwards'}
      placement="top"
      header="pair"
      renderHeader={(at) => {
        const connection = connections[at]!;
        return (
          <JoinedPair
            from={part(connection.from)}
            to={part(connection.to)}
            connection={{
              id: connection.id,
              content: <hr data-connection={connection.id} />,
            }}
          />
        );
      }}
      renderAnswers={() => null}
      onSettled={() => undefined}
    />
  );
}

describe('JoinedPair', () => {
  it('keeps a person in the same place in both pairs, and replaces the other', async () => {
    const { rerender } = render(<Pairs index={0} />);
    const alex = screen.getByText('Alex');
    const sam = screen.getByText('Sam');

    rerender(<Pairs index={1} />);

    await waitFor(() => expect(sam).not.toBeInTheDocument());
    expect(screen.getByText('Alex')).toBe(alex);
    expect(screen.getByText('Rosalind')).toBeInTheDocument();
  });

  it('replaces a person who changes place, in reading order', async () => {
    const { rerender } = render(<Pairs index={1} />);
    const rosalind = screen.getByText('Rosalind');

    rerender(<Pairs index={2} />);

    await waitFor(() => expect(rosalind).not.toBeInTheDocument());
    const header = document.querySelector('[data-slide-header]');
    expect(header?.textContent).toBe('RosalindSam');
  });

  it('keeps both people when a reciprocal pair swaps their places, and draws the connection again', async () => {
    const { rerender } = render(<Pairs index={2} />);
    const rosalind = screen.getByText('Rosalind');
    const sam = screen.getByText('Sam');

    rerender(<Pairs index={3} />);

    await waitFor(() =>
      expect(
        document.querySelector('[data-connection="rosalind-sam"]'),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Rosalind')).toBe(rosalind);
    expect(screen.getByText('Sam')).toBe(sam);
    const header = document.querySelector('[data-slide-header]');
    expect(header?.textContent).toBe('SamRosalind');
    expect(
      document.querySelector('[data-connection="sam-rosalind"]'),
    ).toBeInTheDocument();
  });

  it('replaces a person who changes place after a swap', async () => {
    const { rerender } = render(<Pairs index={2} />);
    rerender(<Pairs index={3} />);
    await waitFor(() =>
      expect(
        document.querySelector('[data-connection="rosalind-sam"]'),
      ).not.toBeInTheDocument(),
    );
    const sam = screen.getByText('Sam');

    rerender(<Pairs index={4} />);

    await waitFor(() => expect(sam).not.toBeInTheDocument());
    const header = document.querySelector('[data-slide-header]');
    expect(header?.textContent).toBe('JordanSam');
  });

  describe('when a reciprocal pair swaps their places', () => {
    const skipped = MotionGlobalConfig.skipAnimations;
    afterEach(() => {
      MotionGlobalConfig.skipAnimations = skipped;
    });
    const personElement = (name: string) =>
      screen.getByText(name).parentElement;
    const swap = async (wrapper?: typeof ReducedMotion) => {
      const { rerender } = render(<Pairs index={2} />, { wrapper });
      rerender(<Pairs index={3} />);
      await waitFor(() =>
        expect(
          document.querySelector('[data-connection="rosalind-sam"]'),
        ).not.toBeInTheDocument(),
      );
    };

    it('moves each person across into the other place', async () => {
      await swap();
      expect(personElement('Sam')).toHaveAttribute(
        'data-motion-layout',
        'position',
      );
      expect(personElement('Rosalind')).toHaveAttribute(
        'data-motion-layout',
        'position',
      );
    });

    it('does not number either of them as arriving', async () => {
      await swap();
      expect(personElement('Sam')).toHaveAttribute('data-motion-step', '0');
      expect(personElement('Rosalind')).toHaveAttribute(
        'data-motion-step',
        '0',
      );
    });

    it('moves nobody across with reduced motion', async () => {
      // The unit setup skips every animation, which JoinedSlides treats as
      // an automated host rather than as reduced motion.
      MotionGlobalConfig.skipAnimations = false;
      await swap(ReducedMotion);
      expect(personElement('Sam')).toHaveAttribute(
        'data-motion-layout',
        'false',
      );
      expect(personElement('Rosalind')).toHaveAttribute(
        'data-motion-layout',
        'false',
      );
    });
  });

  it('moves nobody across when the pair changes without a swap', async () => {
    const { rerender } = render(<Pairs index={0} />);
    rerender(<Pairs index={1} />);
    await waitFor(() => expect(screen.queryByText('Sam')).toBeNull());
    expect(screen.getByText('Alex').parentElement).toHaveAttribute(
      'data-motion-layout',
      'false',
    );
  });
});

function ReducedMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider reducedMotion="always">{children}</AnimationProvider>
  );
}

/** The element that moves a person in the pair as they arrive. */
const arriving = (name: string) => {
  const mover = screen.getByText(name).parentElement;
  if (!mover) throw new Error(`${name} has no element that moves them.`);
  return mover;
};

/** A variant as Motion resolves it for an element whose `custom` is given. */
const resolve = (
  variants: Variants,
  name: string,
  custom: ChangeStyle & { step?: number },
): TargetAndTransition => {
  const variant = variants[name];
  const resolved =
    typeof variant === 'function' ? variant(custom, {}, {}) : variant;
  if (resolved === undefined || typeof resolved === 'string') {
    throw new Error(`The variant "${name}" resolves to no target.`);
  }
  return resolved;
};

const pairChange = (first: boolean, reduced = false) =>
  changeStyle({
    direction: first ? null : 'forwards',
    beside: false,
    rtl: false,
    reduced,
  });

describe('JoinedPair coming and going', () => {
  it('grows both people in the first pair into place where they will stay', async () => {
    await withAnimationsEnabled(async () => {
      render(
        <MotionConfig reducedMotion="never">
          <Pairs index={0} />
        </MotionConfig>,
      );

      for (const name of ['Alex', 'Sam']) {
        expect(arriving(name).style.opacity).toBe('0');
        expect(arriving(name).style.transform).toBe('scale(0.6)');
      }
    });
  });

  it('drops a person who arrives in a later pair in from above', async () => {
    await withAnimationsEnabled(async () => {
      const { rerender } = render(
        <MotionConfig reducedMotion="never">
          <Pairs index={0} />
        </MotionConfig>,
      );

      rerender(
        <MotionConfig reducedMotion="never">
          <Pairs index={1} />
        </MotionConfig>,
      );

      expect(arriving('Rosalind').style.opacity).toBe('0');
      expect(arriving('Rosalind').style.transform).toBe(
        'translateY(-56px) scale(0.7)',
      );
    });
  });

  it('brings both people in the first pair in at the same time, and later people one after the other', () => {
    const delayOf = (first: boolean, step: number) =>
      resolve(pairPersonVariants, 'rest', { ...pairChange(first), step })
        .transition?.delay;

    expect(delayOf(true, 1)).toBe(delayOf(true, 0));
    expect(delayOf(true, 0)).toBe(FIRST_ARRIVAL.rest.transition.delay);
    expect(delayOf(false, 0)).toBe(MOTION.personIn.delay);
    expect(delayOf(false, 1)).toBe(MOTION.personIn.delay + MOTION.pair.step);
  });

  it('draws the connection in the first pair once both people have arrived', () => {
    const delayOf = (first: boolean) =>
      resolve(connectionVariants, 'rest', pairChange(first)).transition?.delay;

    expect(delayOf(true)).toBeGreaterThanOrEqual(FIRST_ARRIVAL.end);
    expect(delayOf(false)).toBe(MOTION.pair.connect.delay);
  });

  it.each([
    ['in the first pair', true, 0],
    ['in a later pair', false, REDUCED.out],
  ])('fades people %s in place with reduced motion', (_, first, delay) => {
    const change = { ...pairChange(first, true), step: 1 };

    expect(resolve(pairPersonVariants, 'enter', change)).toEqual({
      opacity: 0,
    });
    expect(resolve(pairPersonVariants, 'rest', change)).toEqual({
      opacity: 1,
      transition: { delay, duration: REDUCED.in, ease: 'linear' },
    });
  });
});
