import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  decisionIn,
  MapPiece,
  sampleProtocol,
  useMapParts,
} from '../testing/mapStories.tsx';
import { PathLabel } from './SkipDecision.tsx';

type ExampleProps = Readonly<{
  protocol: CurrentProtocol;
  /** The stage that has the skip logic. */
  stage: string;
  isLit?: boolean;
  handlers: ComponentProps<typeof PathLabel>['handlers'];
}>;

const Example = ({
  protocol,
  stage,
  isLit = false,
  handlers,
}: ExampleProps) => {
  const parts = useMapParts(protocol);
  const { id } = decisionIn(parts, stage);
  if (!parts.hasFonts) return null;
  return (
    <div className="flex gap-6 p-10">
      {parts.drawing.edges.flatMap(({ id: edgeId, label }) =>
        label?.decision.id === id
          ? [
              <MapPiece key={edgeId} width={label.width} height={label.height}>
                <PathLabel
                  label={{ ...label, x: 0, y: 0 }}
                  text={parts.text}
                  isTabStop
                  isLit={isLit}
                  handlers={handlers}
                />
              </MapPiece>,
            ]
          : [],
      )}
    </div>
  );
};

const meta = {
  title: 'Stages map/PathLabel',
  component: Example,
  args: {
    protocol: sampleProtocol,
    stage: 'Ego Form',
    handlers: { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The two paths of skip logic that skips its stage. A click opens the skip
 * logic. */
export const Skip: Story = {
  play: async ({ canvasElement, args: { handlers } }) => {
    const canvas = within(canvasElement);
    const skip = await canvas.findByRole('button', { name: 'Skip' });
    await expect(skip).toHaveAccessibleDescription(/Not Taking Part/u);
    await expect(
      canvas.getByRole('button', { name: 'Otherwise' }),
    ).toHaveAccessibleDescription(/Ego Form/u);
    await userEvent.click(skip);
    await expect(handlers.open).toHaveBeenCalledOnce();
  },
};

/** The two paths of skip logic that shows its stage. */
export const Show: Story = {
  args: { stage: 'Relationship Type' },
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole('button', { name: 'Show' }),
    ).toHaveAccessibleDescription(/Relationship Type/u);
  },
};

/** The paths of the item that has the focus or the pointer. */
export const Lit: Story = { args: { isLit: true } };

/** When the path is taken, in words. */
export const Explained: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.hover(
      await within(canvasElement).findByRole('button', { name: 'Skip' }),
    );
    await waitFor(async () => {
      const sentences = screen.getAllByText(/Not Taking Part/u);
      await expect(
        sentences.filter((sentence) => sentence.closest('[hidden]') === null),
      ).toHaveLength(1);
    });
  },
};
