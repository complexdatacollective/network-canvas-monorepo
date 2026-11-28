import { render, screen, waitFor } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';

import JoinedPair from '../JoinedPair';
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
