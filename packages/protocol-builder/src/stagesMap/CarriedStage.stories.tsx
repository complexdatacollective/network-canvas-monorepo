import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMotionValue } from 'motion/react';
import { useEffect } from 'react';

import {
  isFar,
  protocolOf,
  stageIn,
  useMapParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import { CarriedStage } from './MovingStage.tsx';
import { placesFor } from './places.ts';

const protocol = protocolOf(
  'Consent Form',
  'Ego Form',
  'Quick Add Name Generator',
  'Person Sociogram',
  'Finish Interview',
  'Not Taking Part',
);

/** The stage that comes after each place. */
const PLACES = {
  'none': undefined,
  'another place': 'Ego Form',
  'its own place': 'Person Sociogram',
  'a refused place': 'Not Taking Part',
};

type ExampleProps = Readonly<{ place: keyof typeof PLACES; zoom: number }>;

/** The card starts in the middle of the window, and follows the pointer. */
const Example = ({ place: chosen, zoom }: ExampleProps) => {
  const parts = useMapParts(protocol);
  const pointerX = useMotionValue(window.innerWidth / 2);
  const pointerY = useMotionValue(window.innerHeight * 0.4);
  const scale = useMotionValue(zoom);
  useEffect(() => scale.set(zoom), [scale, zoom]);
  useEffect(() => {
    const follow = ({ clientX, clientY }: PointerEvent) => {
      pointerX.set(clientX);
      pointerY.set(clientY);
    };
    window.addEventListener('pointermove', follow);
    return () => window.removeEventListener('pointermove', follow);
  }, [pointerX, pointerY]);
  if (!parts.hasFonts) return null;
  const stage = stageIn(parts, 'Person Sociogram');
  const before = PLACES[chosen];
  const beforeId = before === undefined ? null : stageIn(parts, before).id;
  const place = placesFor(protocol, stage.id).find(
    (one) => one.beforeId === beforeId,
  );
  return (
    <div className="h-dvh">
      <CarriedStage
        stage={stage}
        place={before === undefined ? null : (place ?? null)}
        metrics={parts.metrics}
        text={parts.text}
        pointerX={pointerX}
        pointerY={pointerY}
        scale={scale}
        isFar={isFar(zoom)}
      />
    </div>
  );
};

const meta = {
  title: 'Stages map/CarriedStage',
  component: Example,
  args: { place: 'another place', zoom: 1 },
  argTypes: {
    place: {
      control: 'select',
      options: Object.keys(PLACES),
      description:
        'The place that is nearest to the pointer. The message says where the stage goes, or why it cannot go there.',
    },
    zoom: zoomControl,
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Move the pointer to the lower end of the window to see the message move
 * above the card. */
export const Default: Story = {};
