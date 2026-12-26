import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';

import {
  MapItems,
  MapPiece,
  protocolOf,
  useMapParts,
} from '../testing/mapStories.tsx';
import AddStageButton from './AddStageButton.tsx';
import MapLines from './MapLines.tsx';
import { insertSpots } from './spots.ts';

const protocol = protocolOf(
  'Consent Form',
  'Quick Add Name Generator',
  'Finish Interview',
);
const LABELS = [
  'Add a stage at the start',
  'Add a stage after “Consent Form”',
  'Add a stage after “Quick Add Name Generator”',
];
const NO_LINES: ReadonlySet<string> = new Set();
const handlers = { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() };

type ExampleProps = Readonly<{
  /** Whether the pointer is on the lines. */
  isShown: boolean;
  onAdd: (position: number) => void;
  /** The zoom of the map. */
  scale?: number;
}>;

const Example = ({ isShown, onAdd, scale }: ExampleProps) => {
  const parts = useMapParts(protocol);
  const { drawing, hasFonts } = parts;
  if (!hasFonts) return null;
  return (
    <DndStoreProvider>
      <div className="p-10">
        <MapPiece width={drawing.width} height={drawing.height} scale={scale}>
          <MapLines drawing={drawing} lit={NO_LINES} open={NO_LINES} />
          <MapItems parts={parts} handlers={handlers} />
          {insertSpots(drawing, protocol).map((spot) => (
            <AddStageButton
              key={spot.edgeId}
              spot={spot}
              label={LABELS[spot.position] ?? ''}
              isTabStop
              isShown={isShown}
              onAdd={onAdd}
            />
          ))}
        </MapPiece>
      </div>
    </DndStoreProvider>
  );
};

const meta = {
  title: 'Stages map/AddStageButton',
  component: Example,
  args: { isShown: true, onAdd: fn() },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The button on the line that has the pointer. Here, every line has it. */
export const Default: Story = {
  play: async ({ canvasElement, args: { onAdd } }) => {
    for (const [position, name] of LABELS.entries()) {
      await userEvent.click(
        await within(canvasElement).findByRole('button', { name }),
      );
      await expect(onAdd).toHaveBeenLastCalledWith(position);
    }
  },
};

/** Without the pointer on its line, a button is visible only while it has the
 * focus. */
export const Focused: Story = {
  args: { isShown: false },
  play: async ({ canvasElement }) => {
    const first = await within(canvasElement).findByRole('button', {
      name: LABELS[0],
    });
    await userEvent.tab();
    await expect(first).toHaveFocus();
    await expect(first).toBeVisible();
  },
};

/** The button keeps its size on the screen when the map is smaller. */
export const SmallerMap: Story = { args: { scale: 0.7 } };
