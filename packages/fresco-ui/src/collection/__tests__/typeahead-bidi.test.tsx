import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Collection } from '../components/Collection';
import { GridLayout } from '../layout/GridLayout';
import { InlineGridLayout } from '../layout/InlineGridLayout';
import type { Layout } from '../layout/Layout';
import { ListLayout } from '../layout/ListLayout';

type Item = { id: string; name: string };

// Text that begins with a bidi formatting character, as a label formatted in
// a right-to-left language does: each value in it is set between U+2068
// FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE, and an author can
// open a label with U+200F RIGHT-TO-LEFT MARK.
const items: Item[] = [
  { id: 'apple', name: 'Apple' },
  { id: 'banana', name: '⁨Banana⁩' },
  { id: 'cherry', name: '‏Cherry' },
];

// Each layout gives the collection a keyboard delegate of its own (list,
// grid and spatial), and every one of them types ahead.
const layouts: Record<string, () => Layout<Item>> = {
  'list': () => new ListLayout<Item>({ gap: 2 }),
  'grid': () => new GridLayout<Item>({ minItemWidth: 250, gap: 2 }),
  'inline grid': () => new InlineGridLayout<Item>({ gap: 2 }),
};

// Typing from Apple's text finds the others only if their bidi formatting is
// ignored. Typing back to Apple, whose text has none, shows that the layout
// types ahead at all.
const cases = Object.keys(layouts).flatMap((layout) => [
  { layout, from: 'apple', typed: 'b', found: 'banana' },
  { layout, from: 'apple', typed: 'c', found: 'cherry' },
  { layout, from: 'cherry', typed: 'a', found: 'apple' },
]);

describe('Collection type-ahead and bidi formatting characters', () => {
  it.each(cases)(
    'finds "$found" by typing "$typed" ($layout layout)',
    async ({ layout, from, typed, found }) => {
      const user = userEvent.setup();
      render(
        <Collection<Item>
          items={items}
          keyExtractor={(item) => item.id}
          textValueExtractor={(item) => item.name}
          layout={layouts[layout]!()}
          selectionMode="single"
          aria-label="Fruit"
          renderItem={(item, itemProps) => (
            <div {...itemProps} data-testid={`item-${item.id}`}>
              {item.name}
            </div>
          )}
        >
          {(collectionElements) => collectionElements}
        </Collection>,
      );

      await user.click(screen.getByTestId(`item-${from}`));
      await user.keyboard(typed);

      expect(
        screen.getByTestId(`item-${found}`).getAttribute('data-focused'),
      ).toBe('true');
    },
  );
});
