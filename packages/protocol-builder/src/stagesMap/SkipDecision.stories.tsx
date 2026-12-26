import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  decisionIn,
  FAR,
  MapPiece,
  sampleProtocol,
  useMapParts,
} from '../testing/mapStories.tsx';
import SkipDecision from './SkipDecision.tsx';

type ExampleProps = Readonly<{
  protocol: CurrentProtocol;
  /** The stage that has the skip logic. */
  stage: string;
  handlers: ComponentProps<typeof SkipDecision>['handlers'];
  /** The zoom of the map. */
  scale?: number;
  isPhone?: boolean;
  isMenuOpen?: boolean;
  isMoving?: boolean;
}>;

const Example = ({
  protocol,
  stage,
  handlers,
  scale,
  isPhone = false,
  isMenuOpen = false,
  isMoving = false,
}: ExampleProps) => {
  const parts = useMapParts(protocol, isPhone);
  const decision = decisionIn(parts, stage);
  const node = parts.drawing.nodes.find(({ id }) => id === decision.id);
  if (!parts.hasFonts || node === undefined) return null;
  return (
    <div className="p-10">
      <MapPiece width={node.width} height={node.height} scale={scale}>
        <SkipDecision
          node={{ ...node, x: 0, y: 0 }}
          decision={decision}
          metrics={parts.metrics}
          text={parts.text}
          isTabStop
          isMenuOpen={isMenuOpen}
          isMoving={isMoving}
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
    protocol: sampleProtocol,
    stage: 'Ego Form',
    handlers: { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Skip logic that leads to another stage when its rules match. */
export const Default: Story = {
  play: async ({ canvasElement, args: { handlers } }) => {
    const canvas = within(canvasElement);
    const decision = await canvas.findByRole('button', {
      name: 'Skip logic of “Ego Form”',
    });
    await expect(decision).toHaveAccessibleDescription(
      /Not Taking Part.*Ego Form/u,
    );
    await userEvent.click(decision);
    await expect(handlers.open).toHaveBeenCalledOnce();
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'More actions for the skip logic of “Ego Form”',
      }),
    );
    await expect(handlers.openMenu).toHaveBeenCalledOnce();
  },
};

/** Skip logic that shows its stage only when its rules match. */
export const ShowsWhen: Story = {
  args: { stage: 'Relationship Type' },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('button', {
        name: 'Skip logic of “Relationship Type”',
      }),
    ).toHaveAccessibleDescription(/Relationship Type/u);
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    const decision = await within(canvasElement).findByRole('button', {
      name: 'Skip logic of “Ego Form”',
    });
    await userEvent.tab();
    await expect(decision).toHaveFocus();
  },
};

/** The menu of the skip logic is open. */
export const MenuOpen: Story = { args: { isMenuOpen: true } };

/** Skip logic moves with its stage, so only its old place is drawn. */
export const Moving: Story = { args: { isMoving: true } };

/** On a small map, the name is larger and there is no button for the menu. */
export const Far: Story = { args: { scale: FAR } };

/** The smaller decision point of a narrow screen. */
export const PhoneSize: Story = { args: { isPhone: true } };
