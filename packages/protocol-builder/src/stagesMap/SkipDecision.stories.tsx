import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import {
  decisionIn,
  isFar,
  MapPiece,
  phoneControl,
  sampleProtocol,
  SKIP_LOGIC_STAGES,
  skipLogicControl,
  useMapParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import SkipDecision from './SkipDecision.tsx';

type ExampleProps = Readonly<{
  skipLogic: keyof typeof SKIP_LOGIC_STAGES;
  state: 'normal' | 'menu open' | 'moving';
  zoom: number;
  isPhone: boolean;
  handlers: ComponentProps<typeof SkipDecision>['handlers'];
}>;

const Example = ({
  skipLogic,
  state,
  zoom,
  isPhone,
  handlers,
}: ExampleProps) => {
  const parts = useMapParts(sampleProtocol, isPhone);
  const decision = decisionIn(parts, SKIP_LOGIC_STAGES[skipLogic]);
  const node = parts.drawing.nodes.find(({ id }) => id === decision.id);
  if (!parts.hasFonts || node === undefined) return null;
  return (
    <div className="p-10">
      <MapPiece width={node.width} height={node.height} scale={zoom}>
        <SkipDecision
          node={{ ...node, x: 0, y: 0 }}
          decision={decision}
          metrics={parts.metrics}
          text={parts.text}
          isTabStop
          isMenuOpen={state === 'menu open'}
          isMoving={state === 'moving'}
          handlers={handlers}
        />
      </MapPiece>
    </div>
  );
};

const meta = {
  title: 'Stages map/SkipDecision',
  component: Example,
  args: {
    skipLogic: 'skip',
    state: 'normal',
    zoom: 1,
    isPhone: false,
    handlers: { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() },
  },
  argTypes: {
    skipLogic: {
      ...skipLogicControl,
      description:
        'Whether the skip logic skips its stage or shows it. Both look the same, and screen readers are told where each path leads.',
    },
    state: {
      control: 'inline-radio',
      options: ['normal', 'menu open', 'moving'],
      description:
        'Skip logic moves with its stage, so “moving” is the place that it leaves.',
    },
    zoom: zoomControl,
    isPhone: phoneControl,
    handlers: { control: false },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A click opens the skip logic, and the button opens its menu. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const { handlers, skipLogic, state, zoom, isPhone } = args;
    if (state !== 'normal' || isFar(zoom) || isPhone) return;
    const stage = SKIP_LOGIC_STAGES[skipLogic];
    const canvas = within(canvasElement);
    const decision = await canvas.findByRole('button', {
      name: `Skip logic of “${stage}”`,
    });
    await expect(decision).toHaveAccessibleDescription(new RegExp(stage, 'u'));
    await userEvent.click(decision);
    await expect(handlers.open).toHaveBeenCalledOnce();
    const more = canvas.getByRole('button', {
      name: `More actions for the skip logic of “${stage}”`,
    });
    await userEvent.click(more);
    await expect(handlers.openMenu).toHaveBeenCalledOnce();
    more.blur();
  },
};
