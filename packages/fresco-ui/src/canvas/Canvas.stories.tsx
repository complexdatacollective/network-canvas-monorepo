import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  type KeyboardEvent,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { ReducedMotionContext } from '../reducedMotion';
import { SegmentedToolbar } from '../SegmentedToolbar/SegmentedToolbar';
import { awaitPassiveEffects } from '../storybook-support/awaitPassiveEffects';
import {
  CanvasViewport,
  focusNeighbourInDirection,
  zoomForKey,
} from './CanvasViewport';
import { useCanvasZoomButtons } from './useCanvasZoomButtons';
import { usePanZoom, type ZoomLimits } from './usePanZoom';

const CARD = { width: 176, height: 64, columnGap: 48, rowGap: 56 };
const CLEAR = { top: 24, right: 24, bottom: 96, left: 24 };
const LABELS = {
  zoomOut: { name: 'Zoom out' },
  zoomIn: { name: 'Zoom in' },
  showWhole: { name: 'Show everything' },
};
const clearInsets = () => CLEAR;

type ExampleProps = {
  /** How many cards are drawn on the canvas. */
  cards: number;
  /** How many cards are drawn in a row. */
  columns: number;
  /** How far the canvas zooms. The same limits go to `usePanZoom` and
   * `useCanvasZoomButtons`. */
  limits?: ZoomLimits;
};

function CanvasExample({ cards, columns, limits }: ExampleProps) {
  const viewportRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLButtonElement>());
  const [tabStop, setTabStop] = useState('1');
  const [chosen, setChosen] = useState<string | null>(null);
  const panZoom = usePanZoom({ viewportRef, contentRef, clearInsets, limits });

  const showWhole = useCallback(
    (animated: boolean) => {
      const drawing = contentRef.current?.firstElementChild;
      if (drawing instanceof HTMLElement) {
        panZoom.fitToView(drawing, CLEAR, { animated });
      }
    },
    [panZoom],
  );
  useLayoutEffect(() => showWhole(false), [showWhole]);

  const buttons = useCanvasZoomButtons({
    panZoom,
    limits,
    onShowWhole: () => showWhole(true),
    labels: LABELS,
    testIdPrefix: 'example',
  });

  const ids = Array.from({ length: cards }, (_, index) => String(index + 1));
  const rows = Math.ceil(cards / columns);

  return (
    <div className="bg-background text-text relative flex h-120 w-full flex-col">
      <CanvasViewport
        viewportRef={viewportRef}
        contentRef={contentRef}
        panZoom={panZoom}
        label="Cards"
        contentClassName="p-24"
        testId="example"
      >
        <div
          className="relative"
          style={{
            width: columns * (CARD.width + CARD.columnGap) - CARD.columnGap,
            height: rows * (CARD.height + CARD.rowGap) - CARD.rowGap,
          }}
        >
          {ids.map((id, index) => (
            <button
              key={id}
              type="button"
              ref={(element) => {
                if (element) items.current.set(id, element);
                else items.current.delete(id);
              }}
              tabIndex={id === tabStop ? 0 : -1}
              aria-pressed={id === chosen}
              className="focusable elevation-low bg-surface text-surface-contrast aria-pressed:bg-primary aria-pressed:text-primary-contrast absolute cursor-pointer rounded-lg font-semibold"
              style={{
                width: CARD.width,
                height: CARD.height,
                insetInlineStart:
                  (index % columns) * (CARD.width + CARD.columnGap),
                top: Math.floor(index / columns) * (CARD.height + CARD.rowGap),
              }}
              onClick={() => setChosen(id)}
              onFocus={(event) => {
                setTabStop(id);
                if (event.currentTarget.matches(':focus-visible')) {
                  panZoom.bringIntoView(event.currentTarget, CLEAR);
                }
              }}
              onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) =>
                focusNeighbourInDirection(items.current, id, event)
              }
            >
              Card {id}
            </button>
          ))}
        </div>
      </CanvasViewport>
      <div className="absolute inset-e-4 bottom-4">
        <SegmentedToolbar
          aria-label="Zoom"
          onKeyDown={(event) => zoomForKey(event, panZoom)}
        >
          {buttons}
        </SegmentedToolbar>
      </div>
    </div>
  );
}

const meta = {
  title: 'Components/Canvas',
  component: CanvasExample,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component: `A canvas that is dragged to pan and zoomed with the wheel, a pinch, the + and − keys, or its buttons.

### Composition

\`\`\`tsx
const panZoom = usePanZoom({ viewportRef, contentRef });
const buttons = useCanvasZoomButtons({
  panZoom,
  onShowWhole,
  labels: {
    zoomOut: { name: 'Zoom out' },
    zoomIn: { name: 'Zoom in' },
    showWhole: { name: 'Show everything' },
  },
});

<CanvasViewport
  viewportRef={viewportRef}
  contentRef={contentRef}
  panZoom={panZoom}
  label="Stages"
>
  <Drawing />
</CanvasViewport>
<SegmentedToolbar aria-label="Zoom">{buttons}</SegmentedToolbar>
\`\`\`

\`CanvasViewport\` draws the region and handles the + and − keys. Its \`label\` is the accessible name of the region. With \`isFocusable\`, a press on the canvas gives the region the focus, so that your own \`onKeyDown\` also works when no item has it. Give it one child: the children of that child are what the canvas keeps on screen, unless \`usePanZoom\` is given \`keepBoxes\`.

\`usePanZoom\` moves the content. \`limits\` sets how far it zooms, \`clearInsets\` says how much of each edge is covered by something else, \`startsPan\` refuses a drag on something that can itself be dragged, and \`onUserMove\` reports every move that a person makes.

The view it returns also moves from code: \`fitToView\`, \`centreOn\`, \`bringIntoView\`, \`setView\` and \`panBy\`.

\`focusNeighbourInDirection\` moves the focus with the arrow keys to the nearest item in that direction.`,
      },
    },
  },
  args: { cards: 6, columns: 3 },
} satisfies Meta<typeof CanvasExample>;

export default meta;
type Story = StoryObj<typeof meta>;

const boxOf = (element: Element) => element.getBoundingClientRect();

const expectInside = async (inner: Element, outer: Element) => {
  await waitFor(async () => {
    const box = boxOf(inner);
    const area = boxOf(outer);
    await expect(box.left).toBeGreaterThanOrEqual(area.left);
    await expect(box.right).toBeLessThanOrEqual(area.right);
    await expect(box.top).toBeGreaterThanOrEqual(area.top);
    await expect(box.bottom).toBeLessThanOrEqual(area.bottom);
  });
};

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const region = canvas.getByRole('region', { name: 'Cards' });
    const first = canvas.getByRole('button', { name: 'Card 1' });
    const width = boxOf(first).width;

    await userEvent.click(canvas.getByRole('button', { name: 'Zoom in' }));
    await waitFor(() =>
      expect(boxOf(first).width).toBeGreaterThan(width * 1.4),
    );

    // The arrow keys move to the nearest card, which comes into view.
    first.focus();
    await userEvent.keyboard('{ArrowDown}');
    const below = canvas.getByRole('button', { name: 'Card 4' });
    await expect(below).toHaveFocus();
    await expectInside(below, region);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Show everything' }),
    );
    await waitFor(() => expect(boxOf(first).width).toBeCloseTo(width, 0));
  },
};

export const LargeContent: Story = {
  args: { cards: 120, columns: 6, limits: { min: 0.1 } },
  parameters: {
    docs: {
      description: {
        story:
          'More than fits at the usual least zoom of 0.3: a smaller `limits.min` lets the whole be shown.',
      },
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const region = canvas.getByRole('region', { name: 'Cards' });
    await expectInside(canvas.getByRole('button', { name: 'Card 1' }), region);
    await expectInside(
      canvas.getByRole('button', { name: 'Card 120' }),
      region,
    );
  },
};

export const RightToLeft: Story = {
  globals: { appDirection: 'rtl' },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const first = canvas.getByRole('button', { name: 'Card 1' });
    const second = canvas.getByRole('button', { name: 'Card 2' });
    await expect(boxOf(second).right).toBeLessThan(boxOf(first).left);

    first.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await expect(second).toHaveFocus();
  },
};

export const ReducedMotion: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'With motion reduced, a zoom button moves the view at once instead of gliding.',
      },
    },
  },
  decorators: [
    (Story) => (
      <ReducedMotionContext value={{ setting: 'always', provided: true }}>
        <Story />
      </ReducedMotionContext>
    ),
  ],
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const first = canvas.getByRole('button', { name: 'Card 1' });
    const width = boxOf(first).width;
    await userEvent.click(canvas.getByRole('button', { name: 'Zoom in' }));
    await waitFor(() =>
      expect(boxOf(first).width).toBeGreaterThan(width * 1.4),
    );
  },
};
