import { render, screen, waitFor } from '@testing-library/react';
import { MotionConfig, SwitchLayoutGroupContext } from 'motion/react';
import { useContext } from 'react';
import { describe, expect, it } from 'vitest';

import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import { Collection } from '../components/Collection';
import { ListLayout } from '../layout/ListLayout';
import type { ItemProps, Key } from '../types';

type Item = { id: string; name: string };

const apple = { id: 'a', name: 'Apple' };
const banana = { id: 'b', name: 'Banana' };
const cherry = { id: 'c', name: 'Cherry' };

const layout = new ListLayout<Item>({ gap: 2 });

/**
 * An item, saying whether the place that it moves from keeps its opacity
 * while it moves: the layout animation promotes the item over that place with
 * the switch layout group's settings.
 */
function FruitItem({ item, ...itemProps }: { item: Item } & ItemProps) {
  const switchLayoutGroup = useContext(SwitchLayoutGroupContext);
  const carried = switchLayoutGroup.shouldPreserveFollowOpacity !== undefined;
  return (
    <div {...itemProps} data-carried={carried}>
      {item.name}
    </div>
  );
}

function Fruit({
  items,
  movingInKeys,
}: {
  items: Item[];
  movingInKeys?: ReadonlySet<Key>;
}) {
  return (
    <MotionConfig reducedMotion="never">
      <Collection
        items={items}
        keyExtractor={(item) => item.id}
        textValueExtractor={(item) => item.name}
        layout={layout}
        aria-label="Fruit"
        animate
        animationKey="fruit"
        movingInKeys={movingInKeys}
        renderItem={(item, itemProps) => (
          <FruitItem item={item} {...itemProps} />
        )}
      >
        {(collectionElements) => collectionElements}
      </Collection>
    </MotionConfig>
  );
}

/** The element that animates an item as it is added, moved and removed. */
const mover = (name: string) => {
  const wrapper = screen
    .getByText(name)
    .closest('[data-stagger-item]')?.parentElement;
  if (!wrapper) throw new Error(`${name} has no element that animates it.`);
  return wrapper;
};

const growsIn = (name: string) => {
  expect(mover(name).style.opacity).toBe('0');
  expect(mover(name).style.transform).toContain('scale(0.6)');
};

describe('Collection items moving in from elsewhere on screen', () => {
  it('adds an item that moves in at its own size and opacity, and grows other new items in', async () => {
    await withAnimationsEnabled(async () => {
      const { rerender } = render(<Fruit items={[apple]} />);

      rerender(
        <Fruit items={[apple, banana, cherry]} movingInKeys={new Set(['b'])} />,
      );

      expect(mover('Banana').style.opacity).toBe('1');
      expect(mover('Banana').style.transform).not.toContain('scale');
      growsIn('Cherry');
    });
  });

  it('lets the place that an item moves from carry it, at full opacity, until it lands', async () => {
    await withAnimationsEnabled(async () => {
      const { rerender } = render(<Fruit items={[apple]} />);

      rerender(
        <Fruit items={[apple, banana, cherry]} movingInKeys={new Set(['b'])} />,
      );

      // The list clips its items, so Banana cannot be seen outside it on the
      // way in.
      expect(screen.getByText('Banana')).toHaveAttribute(
        'data-carried',
        'true',
      );
      expect(screen.getByText('Cherry')).toHaveAttribute(
        'data-carried',
        'false',
      );
      expect(screen.getByText('Apple')).toHaveAttribute(
        'data-carried',
        'false',
      );
    });
  });

  it('grows every new item in when no item moves in', async () => {
    await withAnimationsEnabled(async () => {
      const { rerender } = render(<Fruit items={[apple]} />);

      rerender(<Fruit items={[apple, banana, cherry]} />);

      growsIn('Banana');
      growsIn('Cherry');
    });
  });

  it('shrinks an item away as it is removed, whichever items move in', async () => {
    await withAnimationsEnabled(async () => {
      const { rerender } = render(<Fruit items={[apple, banana]} />);
      const leaving = mover('Banana');

      rerender(<Fruit items={[apple]} movingInKeys={new Set(['b'])} />);

      // Still there as it goes, and gone once it has shrunk away.
      expect(leaving).toBeInTheDocument();
      await waitFor(() => {
        const scale = Number(
          /scale\(([\d.]+)\)/.exec(leaving.style.transform)?.[1] ?? 1,
        );
        expect(scale).toBeLessThan(1);
      });
      await waitFor(() => expect(leaving).not.toBeInTheDocument(), {
        timeout: 3000,
      });
    });
  });
});
