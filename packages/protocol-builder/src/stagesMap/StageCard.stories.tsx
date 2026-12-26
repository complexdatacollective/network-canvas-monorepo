import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useMemo } from 'react';
import { expect, fireEvent, fn, userEvent, within } from 'storybook/test';

import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { INTERFACE_NAMES } from '../interfaces/interfaceNames.ts';
import { STAGE_TYPES } from '../stage-types.ts';
import {
  isFar,
  MapPiece,
  phoneControl,
  sampleProtocol,
  SKIP_LOGIC_STAGES,
  useItemParts,
  zoomControl,
} from '../testing/mapStories.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import { mapItems } from './mapItems.ts';
import StageCard, { StageFace } from './StageCard.tsx';

type Stage = CurrentProtocol['stages'][number];
type FinishStage = Extract<Stage, { type: 'FinishSession' }>;

type ExampleProps = Readonly<{
  interfaceType: Stage['type'];
  name: string;
  outcome: FinishStage['outcome'];
  skipLogic: 'none' | keyof typeof SKIP_LOGIC_STAGES;
  hasFilter: boolean;
  state: 'normal' | 'menu open' | 'moving' | 'carried';
  zoom: number;
  isPhone: boolean;
  handlers: ComponentProps<typeof StageCard>['handlers'];
}>;

const allInterfaces = fixtureProtocol();

/** The sample protocol, with its first stage of this type changed. A stage of
 * an interface that the sample does not use is added to the start. */
const protocolWith = ({
  interfaceType,
  name,
  outcome,
  skipLogic,
}: ExampleProps) => {
  const isType = ({ type }: Stage) => type === interfaceType;
  const inSample = sampleProtocol.stages.find(isType);
  const changed = inSample ?? allInterfaces.stages.find(isType);
  const all =
    inSample === undefined && changed !== undefined
      ? [changed, ...sampleProtocol.stages]
      : sampleProtocol.stages;
  const source = sampleProtocol.stages.find(
    ({ label }) =>
      skipLogic !== 'none' && label === SKIP_LOGIC_STAGES[skipLogic],
  );
  const stages = all.map((stage): Stage => {
    if (stage !== changed) return stage;
    if (stage.type === 'FinishSession') {
      return { ...stage, label: name, outcome };
    }
    return {
      ...stage,
      label: name,
      skipLogic:
        source === undefined || source.type === 'FinishSession'
          ? undefined
          : source.skipLogic,
    };
  });
  return { protocol: { ...sampleProtocol, stages }, stageId: changed?.id };
};

const Example = (props: ExampleProps) => {
  const { state, zoom, isPhone, handlers, hasFilter } = props;
  const { protocol, stageId } = protocolWith(props);
  const items = useMemo(
    () =>
      mapItems(protocol).map((item) =>
        item.kind === 'stage' && item.id === stageId
          ? { ...item, hasFilter }
          : item,
      ),
    [protocol, stageId, hasFilter],
  );
  const { drawing, text, metrics, hasFonts } = useItemParts(
    protocol,
    items,
    isPhone,
  );
  const node = drawing.nodes.find(({ id }) => id === stageId);
  if (!hasFonts || node?.item.kind !== 'stage') return null;
  return (
    <DndStoreProvider>
      <div className="p-10">
        <MapPiece width={node.width} height={node.height} scale={zoom}>
          {state === 'carried' ? (
            <StageFace
              stage={node.item}
              metrics={metrics}
              text={text}
              look="lifted"
            />
          ) : (
            <StageCard
              node={{ ...node, x: 0, y: 0 }}
              stage={node.item}
              metrics={metrics}
              text={text}
              isTabStop
              isMenuOpen={state === 'menu open'}
              isMoving={state === 'moving'}
              handlers={handlers}
            />
          )}
        </MapPiece>
      </div>
    </DndStoreProvider>
  );
};

const meta = {
  title: 'Stages map/StageCard',
  component: Example,
  args: {
    interfaceType: 'NameGeneratorQuickAdd',
    name: 'People you know',
    outcome: 'completed',
    skipLogic: 'none',
    hasFilter: false,
    state: 'normal',
    zoom: 1,
    isPhone: false,
    handlers: { open: fn(), openMenu: fn(), drag: fn(), endDrag: fn() },
  },
  argTypes: {
    interfaceType: {
      control: { type: 'select', labels: INTERFACE_NAMES },
      options: STAGE_TYPES.toSorted((a, b) =>
        INTERFACE_NAMES[a].localeCompare(INTERFACE_NAMES[b], 'en'),
      ),
    },
    name: {
      control: 'text',
      description:
        'The name of the stage. A long name makes the card taller, and a stage without a name is described instead.',
    },
    outcome: {
      control: 'inline-radio',
      options: ['completed', 'ineligible', 'terminated'],
      description: 'How the interview ends at this stage',
      if: { arg: 'interfaceType', eq: 'FinishSession' },
    },
    skipLogic: {
      control: 'inline-radio',
      options: ['none', ...Object.keys(SKIP_LOGIC_STAGES)],
      description:
        'The skip logic of the stage. The card looks the same, and screen readers are told when the stage is skipped or shown.',
      if: { arg: 'interfaceType', neq: 'FinishSession' },
    },
    hasFilter: {
      control: 'boolean',
      description:
        'Whether the stage has a filter, which is shown by an icon below the name',
    },
    state: {
      control: 'inline-radio',
      options: ['normal', 'menu open', 'moving', 'carried'],
      description:
        '“moving” is the place that the stage leaves, and “carried” is the card that follows the pointer.',
    },
    zoom: zoomControl,
    isPhone: phoneControl,
    handlers: { control: false },
  },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A click opens the stage, a drag moves it, and the button opens its menu. */
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const { handlers, name, state, zoom } = args;
    if (state !== 'normal' || name === '' || isFar(zoom)) return;
    const canvas = within(canvasElement);
    const more = await canvas.findByRole('button', {
      name: `More actions for “${name}”`,
    });
    const card = canvas.getAllByRole('button').find((one) => one !== more);
    if (card === undefined) throw new Error('There is no card');
    await userEvent.click(card);
    await expect(handlers.open).toHaveBeenCalledOnce();
    await userEvent.click(more);
    await expect(handlers.openMenu).toHaveBeenCalledOnce();

    const { left, top, width, height } = card.getBoundingClientRect();
    const pointer = {
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: left + width / 2,
      clientY: top + height / 2,
    };
    await fireEvent.pointerDown(card, pointer);
    await fireEvent.pointerMove(card, {
      ...pointer,
      clientY: pointer.clientY + 20,
    });
    await fireEvent.pointerUp(card, { ...pointer, buttons: 0 });
    await expect(handlers.drag).toHaveBeenCalledOnce();
    await expect(handlers.endDrag).toHaveBeenCalledOnce();
    more.blur();
  },
};
