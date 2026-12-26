import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMotionValue } from 'motion/react';
import { useEffect } from 'react';

import {
  isFar,
  protocolOf,
  SEE_THROUGH_A11Y,
  stageIn,
  useMapParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import { CarriedStage } from './MovingStage.tsx';

const protocol = protocolOf(
  'Consent Form',
  'Ego Form',
  'Quick Add Name Generator',
  'Person Sociogram',
  'Finish Interview',
  'Not Taking Part',
);

type ExampleProps = Readonly<{ zoom: number }>;

/** The card starts in the middle of the window, and follows the pointer. */
const Example = ({ zoom }: ExampleProps) => {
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
  return (
    <div className="h-dvh">
      <CarriedStage
        stage={stage}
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
  args: { zoom: 1 },
  argTypes: { zoom: zoomControl },
  parameters: { a11y: SEE_THROUGH_A11Y },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
