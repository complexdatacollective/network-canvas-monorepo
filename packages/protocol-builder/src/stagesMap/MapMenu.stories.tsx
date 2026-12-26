import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import {
  ContextMenu,
  ContextMenuTrigger,
  openContextMenuAt,
} from '@codaco/fresco-ui/ContextMenu';

import {
  decisionIn,
  sampleProtocol,
  stageIn,
  useMapParts,
} from '../testing/mapStories.tsx';
import MapMenu, { type MenuTarget } from './MapMenu.tsx';
import type { StageActions } from './useStageActions.ts';

const TARGETS = {
  'stage': { stage: 'Consent Form', isSkipLogic: false },
  'stage with skip logic': { stage: 'Ego Form', isSkipLogic: false },
  'stage that ends the interview': {
    stage: 'Finish Interview',
    isSkipLogic: false,
  },
  'skip logic': { stage: 'Ego Form', isSkipLogic: true },
  'empty place': null,
};

type ExampleProps = Readonly<{
  /** What the menu belongs to. */
  item: keyof typeof TARGETS;
  isReadOnly: boolean;
  actions: StageActions;
  onMove: (stageId: string) => void;
}>;

const Example = ({
  item: chosen,
  isReadOnly,
  actions,
  onMove,
}: ExampleProps) => {
  const parts = useMapParts(sampleProtocol);
  const target = (): MenuTarget => {
    const owner = TARGETS[chosen];
    if (owner === null) return { position: 2 };
    const item = (owner.isSkipLogic ? decisionIn : stageIn)(parts, owner.stage);
    return { item, label: parts.text.labelOf(item) };
  };
  const skipped = new Set(
    parts.items.flatMap((item) =>
      item.kind === 'decision' && item.guards !== undefined
        ? [item.guards]
        : [],
    ),
  );
  return (
    <ContextMenu>
      <ContextMenuTrigger className="flex h-dvh items-start justify-center p-10">
        <p data-testid="menu-place">Right-click anywhere to open the menu.</p>
      </ContextMenuTrigger>
      <MapMenu
        target={target()}
        isReadOnly={isReadOnly}
        skipped={skipped}
        actions={actions}
        onMove={onMove}
      />
    </ContextMenu>
  );
};

const meta = {
  title: 'Stages map/MapMenu',
  component: Example,
  args: {
    item: 'stage',
    isReadOnly: false,
    actions: {
      open: fn(),
      openSkipLogic: fn(),
      add: fn(),
      insert: fn(),
      preview: fn(),
      duplicate: fn(),
      removeSkipLogic: fn(),
      remove: fn(),
      move: fn(),
    },
    onMove: fn(),
  },
  argTypes: {
    item: {
      control: 'select',
      options: Object.keys(TARGETS),
      description: 'What the menu belongs to',
    },
    isReadOnly: { control: 'boolean' },
    actions: { control: false },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The commands in the menu depend on what was right-clicked. */
export const Default: Story = {
  play: async ({ canvasElement, args: { item, isReadOnly, onMove } }) => {
    const place = await within(canvasElement).findByTestId('menu-place');
    openContextMenuAt(place);
    const menu = await screen.findByRole('menu');
    if (item !== 'stage' || isReadOnly) return;
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Move…' }),
    );
    await expect(onMove).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    openContextMenuAt(place);
    await screen.findByRole('menu');
  },
};
