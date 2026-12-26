import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';

import {
  MapItems,
  MapPiece,
  protocolOf,
  stageIn,
  useMapParts,
  zoomControl,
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

/** The stage that comes after each place. */
const PLACES = {
  'none': undefined,
  'another place': 'Ego Form',
  'its own place': 'Finish Interview',
  'a refused place': 'Not Taking Part',
};

type ExampleProps = Readonly<{
  place: keyof typeof PLACES;
  by: ComponentProps<typeof MovePlaces>['by'];
  zoom: number;
  onChoose: ComponentProps<typeof MovePlaces>['onChoose'];
}>;

const Example = ({ place: chosenPlace, by, zoom, onChoose }: ExampleProps) => {
  const before = PLACES[chosenPlace];
  const parts = useMapParts(protocol);
  const { drawing, metrics, text, hasFonts } = parts;
  if (!hasFonts) return null;
  const { id } = stageIn(parts, 'Person Sociogram');
  const spots = placeSpots(drawing, placesFor(protocol, id));
  const beforeId = before === undefined ? null : stageIn(parts, before).id;
  const chosen = spots.find(({ place }) => place.beforeId === beforeId);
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
  args: { place: 'another place', by: 'keys', zoom: 1, onChoose: fn() },
  argTypes: {
    place: {
      control: 'select',
      options: Object.keys(PLACES),
      description: 'The place that is chosen for the stage',
    },
    by: {
      control: 'inline-radio',
      options: ['pointer', 'keys'],
      description:
        'What moves the stage. With the keyboard, the message is beside the place. With the pointer, it is beside the card that follows the pointer.',
    },
    zoom: zoomControl,
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The places on the path that accept the stage. A place can be clicked. */
export const Default: Story = {
  play: async ({ canvasElement, args: { onChoose } }) => {
    const [place] = await within(canvasElement).findAllByRole('button', {
      name: /^Between /u,
    });
    if (place === undefined) throw new Error('There is no place');
    await userEvent.click(place);
    await expect(onChoose).toHaveBeenCalledOnce();
    place.blur();
  },
};
