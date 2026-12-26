import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';

import {
  FAR,
  MapItems,
  MapPiece,
  protocolOf,
  stageIn,
  useMapParts,
} from '../testing/mapStories.tsx';
import MapLines from './MapLines.tsx';
import { MovePlaces } from './MovingStage.tsx';
import { placesFor } from './places.ts';
import { placeSpots } from './spots.ts';

const protocol = protocolOf(
  'Consent Form',
  'Ego Form',
  'Quick Add Name Generator',
  'Person Sociogram',
  'Finish Interview',
  'Not Taking Part',
);
const NO_LINES: ReadonlySet<string> = new Set();
const handlers = { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() };

type ExampleProps = Readonly<{
  /** The stage that is being moved. */
  stage: string;
  /** The chosen place is before the stage with this name. */
  before?: string;
  by: ComponentProps<typeof MovePlaces>['by'];
  onChoose: ComponentProps<typeof MovePlaces>['onChoose'];
  /** The zoom of the map. */
  scale?: number;
}>;

const Example = ({ stage, before, by, onChoose, scale }: ExampleProps) => {
  const parts = useMapParts(protocol);
  const { drawing, metrics, text, hasFonts } = parts;
  if (!hasFonts) return null;
  const { id } = stageIn(parts, stage);
  const spots = placeSpots(drawing, placesFor(protocol, id));
  const beforeId = before === undefined ? null : stageIn(parts, before).id;
  const chosen = spots.find(({ place }) => place.beforeId === beforeId);
  return (
    <DndStoreProvider>
      <div className="p-10">
        <MapPiece width={drawing.width} height={drawing.height} scale={scale}>
          <MapLines drawing={drawing} lit={NO_LINES} open={NO_LINES} />
          <MapItems parts={parts} handlers={handlers} movingId={id} />
          <MovePlaces
            stageId={id}
            spots={spots}
            place={before === undefined ? null : (chosen?.place ?? null)}
            by={by}
            metrics={metrics}
            text={text}
            onChoose={onChoose}
          />
        </MapPiece>
      </div>
    </DndStoreProvider>
  );
};

const meta = {
  title: 'Stages map/MovePlaces',
  component: Example,
  args: { stage: 'Person Sociogram', by: 'keys', onChoose: fn() },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The places on the path that accept the stage. A place can be clicked. */
export const Places: Story = {
  play: async ({ canvasElement, args: { onChoose } }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', {
        name: 'Between “Consent Form” and “Ego Form”',
      }),
    );
    await expect(onChoose).toHaveBeenCalledOnce();
  },
};

/** While a stage is moved with the keyboard, a message beside the chosen place
 * says where it is. */
export const ChosenWithKeys: Story = { args: { before: 'Ego Form' } };

/** While a stage is dragged, the message is beside the pointer instead. */
export const ChosenWithPointer: Story = {
  args: { before: 'Ego Form', by: 'pointer' },
};

/** A place where the stage cannot be, with the reason. */
export const Refused: Story = { args: { before: 'Not Taking Part' } };

/** The places keep their size on the screen when the map is smaller. */
export const Far: Story = { args: { before: 'Ego Form', scale: FAR } };
