import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';

import {
  MapItems,
  MapPiece,
  protocolOf,
  useMapParts,
  zoomControl,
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
  zoom: number;
}>;

const Example = ({ isShown, onAdd, zoom }: ExampleProps) => {
  const parts = useMapParts(protocol);
  const { drawing, hasFonts } = parts;
  if (!hasFonts) return null;
  return (
    <DndStoreProvider>
      <div className="p-10">
        <MapPiece width={drawing.width} height={drawing.height} scale={zoom}>
          <MapLines
            drawing={drawing}
            lit={null}
            delays={null}
            open={NO_LINES}
          />
          <MapItems parts={parts} handlers={handlers} />
          {insertSpots(drawing, protocol).map((spot) => (
            <AddStageButton
              key={spot.edgeId}
              spot={spot}
              ariaLabel={LABELS[spot.position] ?? ''}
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
  args: { isShown: true, zoom: 1, onAdd: fn() },
  argTypes: {
    isShown: {
      control: 'boolean',
      description:
        'Whether the pointer is on the line. Without it, a button is visible only while it has the focus.',
    },
    zoom: {
      ...zoomControl,
      description:
        'The zoom of the map. Below 0.65, a button is visible only while it has the focus, and does not become smaller.',
    },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** One button for each place on the lines where a stage can be added. */
export const Default: Story = {
  play: async ({ canvasElement, args: { onAdd } }) => {
    for (const [position, name] of LABELS.entries()) {
      const button = await within(canvasElement).findByRole('button', { name });
      button.focus();
      await expect(button).toBeVisible();
      await userEvent.keyboard('{Enter}');
      await expect(onAdd).toHaveBeenLastCalledWith(position);
      button.blur();
    }
  },
};
