import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { expect, fireEvent, fn, userEvent, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  FAR,
  MapPiece,
  protocolOf,
  renamed,
  sampleProtocol,
  useMapParts,
} from '../testing/mapStories.tsx';
import { stagesOf } from './mapItems.ts';
import StageCard, { StageFace } from './StageCard.tsx';

type ExampleProps = Readonly<{
  protocol: CurrentProtocol;
  /** The names of the stages. Without them, every stage is shown. */
  names?: readonly string[];
  handlers: ComponentProps<typeof StageCard>['handlers'];
  /** The zoom of the map. */
  scale?: number;
  isPhone?: boolean;
  isMenuOpen?: boolean;
  isMoving?: boolean;
  isReadOnly?: boolean;
  /** Only the look of the card while the pointer carries it. */
  isLifted?: boolean;
}>;

const Example = ({
  protocol,
  names,
  handlers,
  scale,
  isPhone = false,
  isMenuOpen = false,
  isMoving = false,
  isReadOnly = false,
  isLifted = false,
}: ExampleProps) => {
  const { items, drawing, text, metrics, hasFonts } = useMapParts(
    protocol,
    isPhone,
  );
  if (!hasFonts) return null;
  const stages = stagesOf(items).filter(
    ({ label }) => names?.includes(label) !== false,
  );
  return (
    <DndStoreProvider>
      <div className="flex flex-wrap items-start gap-10 p-10">
        {stages.map((stage) => {
          const node = drawing.nodes.find(({ id }) => id === stage.id);
          return (
            node !== undefined && (
              <MapPiece
                key={stage.id}
                width={node.width}
                height={node.height}
                scale={scale}
              >
                {isLifted ? (
                  <StageFace
                    stage={stage}
                    metrics={metrics}
                    text={text}
                    look="lifted"
                  />
                ) : (
                  <StageCard
                    node={{ ...node, x: 0, y: 0 }}
                    stage={stage}
                    metrics={metrics}
                    text={text}
                    isTabStop
                    isMenuOpen={isMenuOpen}
                    isMoving={isMoving}
                    isReadOnly={isReadOnly}
                    handlers={handlers}
                  />
                )}
              </MapPiece>
            )
          );
        })}
      </div>
    </DndStoreProvider>
  );
};

const NAME_GENERATOR = 'Quick Add Name Generator';
const LONG_NAME =
  'The people who have helped you with practical matters since you moved to the place where you live now';

const meta = {
  title: 'Stages map/StageCard',
  component: Example,
  args: {
    protocol: sampleProtocol,
    names: [NAME_GENERATOR],
    handlers: { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

const cardIn = (canvasElement: HTMLElement, name: string | RegExp) =>
  within(canvasElement).findByRole('button', { name });

const pressAndMove = async (card: HTMLElement) => {
  const { left, top, width, height } = card.getBoundingClientRect();
  const at = { clientX: left + width / 2, clientY: top + height / 2 };
  const pointer = {
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    ...at,
  };
  await fireEvent.pointerDown(card, { ...pointer, buttons: 1 });
  await fireEvent.pointerMove(card, {
    ...pointer,
    buttons: 1,
    clientY: at.clientY + 20,
  });
  await fireEvent.pointerUp(card, { ...pointer, buttons: 0 });
};

/** A click opens the stage, a drag moves it, and the button opens its menu. */
export const Default: Story = {
  play: async ({ canvasElement, args: { handlers } }) => {
    const card = await cardIn(canvasElement, new RegExp(`^${NAME_GENERATOR},`));
    await userEvent.click(card);
    await expect(handlers.open).toHaveBeenCalledOnce();
    await userEvent.click(
      await cardIn(canvasElement, `More actions for “${NAME_GENERATOR}”`),
    );
    await expect(handlers.openMenu).toHaveBeenCalledOnce();
    await pressAndMove(card);
    await expect(handlers.drag).toHaveBeenCalled();
    await expect(handlers.endDrag).toHaveBeenCalled();
  },
};

/** The stages of the sample protocol, with the picture of each interface. */
export const Interfaces: Story = { args: { names: undefined } };

/** The path ends at a stage that ends the interview. */
export const FinishOutcomes: Story = {
  args: {
    protocol: {
      ...sampleProtocol,
      stages: sampleProtocol.stages.flatMap((stage) => {
        if (stage.type !== 'FinishSession') return [];
        return stage.outcome === 'terminated'
          ? [
              stage,
              {
                ...stage,
                id: sampleProtocol.stages[0]?.id ?? stage.id,
                label: 'Not Eligible',
                outcome: 'ineligible' as const,
              },
            ]
          : [stage];
      }),
    },
    names: undefined,
  },
  play: async ({ canvasElement }) => {
    await expect(
      await cardIn(canvasElement, /^Finish Interview, .*, Completed$/u),
    ).toBeVisible();
    await expect(await cardIn(canvasElement, /^Not Eligible, /u)).toBeVisible();
    await expect(
      await cardIn(canvasElement, /^Not Taking Part, /u),
    ).toBeVisible();
  },
};

/** A longer name makes its card taller, and no part of the name is cut. */
export const LongName: Story = {
  args: {
    protocol: renamed(sampleProtocol, NAME_GENERATOR, LONG_NAME),
    names: [LONG_NAME],
  },
};

/** A stage that was not given a name. */
export const WithoutName: Story = {
  args: { protocol: renamed(sampleProtocol, NAME_GENERATOR, ''), names: [''] },
  play: async ({ canvasElement }) => {
    await expect(
      await cardIn(canvasElement, /^Stage without a name,/u),
    ).toBeVisible();
  },
};

/** Screen readers are also told when the stage is skipped or shown. */
export const WithSkipLogic: Story = {
  args: { names: ['Ego Form', 'Relationship Type'] },
  play: async ({ canvasElement }) => {
    await expect(
      await cardIn(canvasElement, /^Ego Form,/u),
    ).toHaveAccessibleDescription(/^Skipped when /u);
    await expect(
      await cardIn(canvasElement, /^Relationship Type,/u),
    ).toHaveAccessibleDescription(/^Shown only when /u);
  },
};

export const Focused: Story = {
  play: async ({ canvasElement }) => {
    const card = await cardIn(canvasElement, new RegExp(`^${NAME_GENERATOR},`));
    await userEvent.tab();
    await expect(card).toHaveFocus();
  },
};

/** The menu of the stage is open. */
export const MenuOpen: Story = { args: { isMenuOpen: true } };

/** The place that a stage leaves while it is moved. */
export const Moving: Story = { args: { isMoving: true } };

/** The card that follows the pointer while a stage is moved. */
export const Lifted: Story = { args: { isLifted: true } };

/** The stage can be opened, but a drag does not move it. */
export const ReadOnly: Story = {
  args: { isReadOnly: true },
  play: async ({ canvasElement, args: { handlers } }) => {
    const card = await cardIn(canvasElement, new RegExp(`^${NAME_GENERATOR},`));
    await pressAndMove(card);
    await expect(handlers.drag).not.toHaveBeenCalled();
    await userEvent.click(card);
    await expect(handlers.open).toHaveBeenCalled();
  },
};

/** On a small map, a card has only its icon and its name. */
export const Far: Story = {
  args: {
    protocol: renamed(sampleProtocol, 'Sociogram Edge Creation', LONG_NAME),
    names: [NAME_GENERATOR, LONG_NAME, 'Finish Interview'],
    scale: FAR,
  },
};

/** When the whole of a long interview is visible, the name that is too small
 * to read is shown beside the card that has the focus or the pointer. */
export const VeryFar: Story = {
  args: { scale: 0.2 },
  play: async ({ canvasElement }) => {
    await cardIn(canvasElement, new RegExp(`^${NAME_GENERATOR},`));
    await userEvent.tab();
    const names = within(canvasElement).getAllByText(NAME_GENERATOR);
    await expect(names.at(-1)).toBeVisible();
  },
};

/** The smaller cards of a narrow screen. */
export const PhoneSize: Story = {
  args: {
    protocol: protocolOf(NAME_GENERATOR, 'Ego Form', 'Not Taking Part'),
    names: undefined,
    isPhone: true,
  },
};
