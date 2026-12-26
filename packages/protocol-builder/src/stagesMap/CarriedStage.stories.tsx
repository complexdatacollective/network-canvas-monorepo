import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMotionValue } from 'motion/react';
import { useEffect } from 'react';
import { expect, screen } from 'storybook/test';

import {
  FAR,
  protocolOf,
  stageIn,
  useMapParts,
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

type ExampleProps = Readonly<{
  /** The stage that is carried would go before the stage with this name. */
  before?: string;
  /** How far down the window the pointer is, from 0 to 1. */
  height: number;
  /** The zoom of the map. */
  scale: number;
}>;

/** The pointer stays in the middle of the window, or goes to where it is. */
const Example = ({ before, height, scale: zoom }: ExampleProps) => {
  const parts = useMapParts(protocol);
  const pointerX = useMotionValue(window.innerWidth / 2);
  const pointerY = useMotionValue(window.innerHeight * height);
  const scale = useMotionValue(zoom);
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
        isFar={zoom === FAR}
      />
    </div>
  );
};

const meta = {
  title: 'Stages map/CarriedStage',
  component: Example,
  args: { height: 0.4, scale: 1 },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The pointer is not near a place on the path. */
export const NoPlace: Story = {};

/** The message says where the stage goes when it is dropped. */
export const OverAPlace: Story = {
  args: { before: 'Ego Form' },
  play: async () => {
    await expect(
      await screen.findByText('Between “Consent Form” and “Ego Form”'),
    ).toBeVisible();
  },
};

/** The place where the stage was before it was picked up. */
export const OverItsOwnPlace: Story = {
  args: { before: 'Person Sociogram' },
};

/** The message says why the stage cannot be dropped there. */
export const OverARefusedPlace: Story = {
  args: { before: 'Not Taking Part' },
};

/** Near the lower end of the window, the message is above the card. */
export const NearTheLowerEnd: Story = {
  args: { before: 'Ego Form', height: 0.9 },
};

/** The card is as small as the cards on the map. */
export const Far: Story = { args: { before: 'Ego Form', scale: FAR } };
