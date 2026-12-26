import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import {
  decisionIn,
  MapPiece,
  sampleProtocol,
  SKIP_LOGIC_STAGES,
  skipLogicControl,
  useMapParts,
} from '../testing/mapStories.tsx';
import { PathLabel } from './SkipDecision.tsx';

type ExampleProps = Readonly<{
  skipLogic: keyof typeof SKIP_LOGIC_STAGES;
  isLit: boolean;
  handlers: ComponentProps<typeof PathLabel>['handlers'];
}>;

const Example = ({ skipLogic, isLit, handlers }: ExampleProps) => {
  const parts = useMapParts(sampleProtocol);
  const { id } = decisionIn(parts, SKIP_LOGIC_STAGES[skipLogic]);
  if (!parts.hasFonts) return null;
  return (
    <div className="flex gap-6 p-10">
      {parts.drawing.edges.map(({ id: edgeId, label }) =>
        label?.decision.id === id ? (
          <MapPiece key={edgeId} width={label.width} height={label.height}>
            <PathLabel
              label={{ ...label, x: 0, y: 0 }}
              text={parts.text}
              isTabStop
              isLit={isLit}
              handlers={handlers}
            />
          </MapPiece>
        ) : null,
      )}
    </div>
  );
};

const meta = {
  title: 'Stages map/PathLabel',
  component: Example,
  args: {
    skipLogic: 'skip',
    isLit: false,
    handlers: { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() },
  },
  argTypes: {
    skipLogic: skipLogicControl,
    isLit: {
      control: 'boolean',
      description:
        'Whether the line of the path has the pointer, or its button that adds a stage has the focus',
    },
    handlers: { control: false },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The names of the two paths that leave skip logic. A tooltip says when each
 * path is taken, and a click opens the skip logic. */
export const Default: Story = {
  play: async ({ canvasElement, args: { handlers, skipLogic } }) => {
    const label = await within(canvasElement).findByRole('button', {
      name: skipLogic === 'skip' ? 'Skip' : 'Show',
    });
    await userEvent.click(label);
    await expect(handlers.open).toHaveBeenCalledOnce();
    const sentence = document.getElementById(
      label.getAttribute('aria-describedby') ?? '',
    )?.textContent;
    if (!sentence) throw new Error('The path is not described');
    await userEvent.hover(label);
    await waitFor(() =>
      expect(
        screen
          .getAllByText(sentence)
          .filter((one) => one.closest('[hidden]') === null),
      ).toHaveLength(1),
    );
  },
};
