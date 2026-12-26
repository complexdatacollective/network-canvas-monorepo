import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, within } from 'storybook/test';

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

type ExampleProps = Readonly<{
  /** The stage that the menu belongs to, or whose skip logic it belongs to.
   * Without one, the menu belongs to an empty place on the map. */
  stage?: string;
  isSkipLogic?: boolean;
  isReadOnly: boolean;
  actions: StageActions;
  onMove: (stageId: string) => void;
}>;

const Example = ({
  stage,
  isSkipLogic = false,
  isReadOnly,
  actions,
  onMove,
}: ExampleProps) => {
  const parts = useMapParts(sampleProtocol);
  const target = (): MenuTarget => {
    if (stage === undefined) return { position: 2 };
    const item = (isSkipLogic ? decisionIn : stageIn)(parts, stage);
    return { item, label: parts.text.labelOf(item) };
  };
  const skipped = new Set(
    parts.items.flatMap((item) =>
      item.kind === 'decision' ? [item.guards] : [],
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
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

const openMenu = async (canvasElement: HTMLElement) => {
  openContextMenuAt(await within(canvasElement).findByTestId('menu-place'));
  return screen.findByRole('menu');
};
const commandsOf = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map(({ textContent }) => textContent);

/** Opens the menu, and checks what is in it. */
const showsCommands =
  (...commands: readonly string[]): Story['play'] =>
  async ({ canvasElement }) => {
    const menu = await openMenu(canvasElement);
    await expect(commandsOf(menu)).toEqual(commands);
  };

export const Stage: Story = {
  args: { stage: 'Consent Form' },
  play: async ({ canvasElement, args: { onMove } }) => {
    const menu = await openMenu(canvasElement);
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Move…' }),
    );
    await expect(onMove).toHaveBeenCalledOnce();
    await expect(commandsOf(await openMenu(canvasElement))).toContain(
      'Skip this stage when…',
    );
  },
};

/** The skip logic that the stage has can be edited from here. */
export const StageWithSkipLogic: Story = {
  args: { stage: 'Ego Form' },
  play: async ({ canvasElement }) => {
    const menu = await openMenu(canvasElement);
    await expect(commandsOf(menu)).not.toContain('Skip this stage when…');
  },
};

/** Nothing comes after a stage that ends the interview. */
export const FinishStage: Story = {
  args: { stage: 'Finish Interview' },
  play: async ({ canvasElement }) => {
    const menu = await openMenu(canvasElement);
    await expect(commandsOf(menu)).toHaveLength(6);
  },
};

export const SkipLogic: Story = {
  args: { stage: 'Ego Form', isSkipLogic: true },
  play: async ({ canvasElement }) => {
    const menu = await openMenu(canvasElement);
    await expect(commandsOf(menu)).toHaveLength(2);
  },
};

/** The menu of the map where there is no stage. */
export const EmptyPlace: Story = { play: showsCommands('Add stage here') };

export const StageReadOnly: Story = {
  args: { stage: 'Consent Form', isReadOnly: true },
  play: showsCommands('View stage', 'Preview from this stage'),
};

export const SkipLogicReadOnly: Story = {
  args: { stage: 'Ego Form', isSkipLogic: true, isReadOnly: true },
  play: async ({ canvasElement }) => {
    const menu = await openMenu(canvasElement);
    await expect(commandsOf(menu)).toHaveLength(1);
  },
};
