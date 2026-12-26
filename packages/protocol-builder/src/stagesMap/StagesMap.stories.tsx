import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import {
  expect,
  fireEvent,
  fn,
  screen,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import transnational from '@codaco/protocols/templates/transnational-networks';

import type { EditorAccess, EditorPlace } from '../host/editorHost.ts';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import {
  MapStoryHost,
  mapViewports,
  sampleProtocol,
} from '../testing/mapStories.tsx';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../testing/memoryEditorHost.tsx';
import { longProtocol } from './__tests__/longProtocol.ts';
import { createMapViewMemory } from './mapViewMemory.ts';
import StagesMap from './StagesMap.tsx';

type ExampleProps = Readonly<{
  protocol: CurrentProtocol;
  access?: EditorAccess;
  /** The name of the stage that was open before. */
  startsAt?: string;
  /** Is given each change to the protocol. */
  onEdit: (operation: Parameters<MemoryEditorHost['edit']>[0]) => void;
  /** Is given each page that the map leads to through the host. */
  onNavigate: (place: EditorPlace) => void;
  onAddStage: (position: number) => void;
  onOpenSkipLogic: (stageId: string) => void;
}>;

const wholeProtocol = (protocol: CurrentProtocol) => protocol;

const StoredMap = ({
  startsAt,
  onAddStage,
  onOpenSkipLogic,
}: Pick<ExampleProps, 'startsAt' | 'onAddStage' | 'onOpenSkipLogic'>) => {
  const protocol = useEditorProtocol(wholeProtocol);
  const [viewMemory] = useState(createMapViewMemory);
  return (
    <div className="h-dvh">
      <StagesMap
        protocol={protocol}
        startsAt={protocol.stages.find(({ label }) => label === startsAt)?.id}
        viewMemory={viewMemory}
        onAddStage={onAddStage}
        onOpenSkipLogic={onOpenSkipLogic}
      />
    </div>
  );
};

const Example = ({
  protocol,
  access,
  onEdit,
  onNavigate,
  ...map
}: ExampleProps) => {
  const [host] = useState(() => {
    const memory = createMemoryEditorHost({ protocol, access });
    return {
      ...memory,
      edit: (operation: Parameters<MemoryEditorHost['edit']>[0]) => {
        onEdit(operation);
        return memory.edit(operation);
      },
      links: {
        ...memory.links,
        navigate: (place: EditorPlace) => {
          onNavigate(place);
          memory.links.navigate(place);
        },
      },
    };
  });
  return (
    <MapStoryHost host={host}>
      <StoredMap {...map} />
    </MapStoryHost>
  );
};

const protocol = CurrentProtocolSchema.parse(transnational);

const meta = {
  title: 'Stages map/StagesMap',
  component: Example,
  args: {
    protocol,
    onEdit: fn(),
    onNavigate: fn(),
    onAddStage: fn(),
    onOpenSkipLogic: fn(),
  },
  parameters: { viewport: mapViewports },
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The stages and the skip logic, in the order of the interview. */
const itemsOf = (map: HTMLElement) =>
  within(map)
    .getAllByRole('listitem')
    .flatMap(
      (item) =>
        within(item)
          .getAllByRole('button')
          .find(({ ariaLabel }) => !ariaLabel?.startsWith('Add a stage')) ?? [],
    );
const openMap = async (canvasElement: HTMLElement) => {
  const map = await within(canvasElement).findByRole(
    'region',
    { name: 'Map of the stages' },
    { timeout: 15_000 },
  );
  await waitFor(() => expect(itemsOf(map)[0]).toBeVisible());
  return map;
};
const cardOf = (map: HTMLElement, name: string) =>
  within(map).getByRole('button', { name: new RegExp(`^${name}, `, 'u') });
const order = (map: HTMLElement) =>
  itemsOf(map).map(({ ariaLabel }) => ariaLabel);
const middleOf = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { clientX: left + width / 2, clientY: top + height / 2 };
};

const pointer = {
  pointerId: 1,
  pointerType: 'mouse',
  isPrimary: true,
  button: 0,
  buttons: 1,
};
const pickUp = async (card: HTMLElement) => {
  const { clientX, clientY } = middleOf(card);
  const pressed = document.elementFromPoint(clientX, clientY);
  await expect(card).toBe(pressed?.closest('button'));
  await fireEvent.pointerDown(pressed ?? card, {
    ...pointer,
    clientX,
    clientY,
  });
  await fireEvent.pointerMove(card, {
    ...pointer,
    clientX,
    clientY: clientY + 12,
  });
  return pressed;
};
const carryTo = (card: HTMLElement, target: Element) =>
  fireEvent.pointerMove(card, { ...pointer, ...middleOf(target) });
const letGo = (card: HTMLElement, target: Element) =>
  fireEvent.pointerUp(card, { ...pointer, buttons: 0, ...middleOf(target) });

const LANGUAGE = 'Language';
const CONSENT = 'Welcome and consent';
const BACKGROUND = 'Your background and migration history';
const LAST = 'Not Taking Part';
const idOf = (name: string) =>
  protocol.stages.find(({ label }) => label === name)?.id;

/** A protocol with one skip to a second end. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    const card = cardOf(map, CONSENT);
    const picture = card.querySelector('svg[data-interface="EgoForm"]');
    if (picture === null) throw new Error('The card has no picture');
    // The whole picture is shown, without empty space beside it.
    const box = picture.getBoundingClientRect();
    const frame = picture.parentElement?.getBoundingClientRect();
    await expect(box.width / box.height).toBeCloseTo(4 / 3, 1);
    await expect(box.width).toBeLessThanOrEqual((frame?.width ?? 0) + 0.5);
    await expect(box.height).toBeLessThanOrEqual((frame?.height ?? 0) + 0.5);

    await userEvent.pointer({ keys: '[MouseRight]', target: card });
    const menu = await screen.findByRole('menu');
    await expect(
      within(menu).getByRole('menuitem', { name: 'Edit stage' }),
    ).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(card).toHaveFocus());
  },
};

/** A press on the map, beside its stages, gives the map its keys. */
export const PressOnTheMap: Story = {
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    const { left, top, height } = map.getBoundingClientRect();
    const beside = { clientX: left + 20, clientY: top + height / 2 };
    const pressed = document.elementFromPoint(beside.clientX, beside.clientY);
    if (pressed === null || !map.contains(pressed) || pressed.closest('button'))
      throw new Error('There is no empty place on the map');
    await userEvent.pointer({
      keys: '[MouseLeft]',
      target: pressed,
      coords: beside,
    });
    await expect(map).toHaveFocus();
    await userEvent.keyboard('{End}');
    await expect(cardOf(map, LAST)).toHaveFocus();
  },
};

/** A click on a stage opens it, and a click on skip logic opens that. */
export const OpeningAStage: Story = {
  play: async ({ canvasElement, args: { onNavigate, onOpenSkipLogic } }) => {
    const map = await openMap(canvasElement);
    await userEvent.click(cardOf(map, CONSENT));
    await expect(onNavigate).toHaveBeenLastCalledWith({
      page: 'stage',
      stageId: idOf(CONSENT),
    });
    await userEvent.click(
      within(map).getByRole('button', {
        name: `Skip logic of “${BACKGROUND}”`,
      }),
    );
    await expect(onOpenSkipLogic).toHaveBeenLastCalledWith(idOf(BACKGROUND));
  },
};

/** The stage that was open before has the focus, and is in view. */
export const ReturningFromAStage: Story = {
  args: { startsAt: 'Place people on the map' },
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    await waitFor(() =>
      expect(cardOf(map, 'Place people on the map')).toHaveFocus(),
    );
  },
};

/** The line between two stages has a button that adds a stage there. */
export const AddingAStage: Story = {
  play: async ({ canvasElement, args: { onAddStage } }) => {
    const map = await openMap(canvasElement);
    const add = within(map).getByRole('button', {
      name: `Add a stage after “${LANGUAGE}”`,
    });
    add.focus();
    await expect(add).toBeVisible();
    await userEvent.keyboard('{Enter}');
    await expect(onAddStage).toHaveBeenLastCalledWith(2);
  },
};

/** The arrow keys choose a place, and Enter moves the stage there. */
export const MovingWithKeys: Story = {
  play: async ({ canvasElement, args: { onEdit } }) => {
    const map = await openMap(canvasElement);
    const before = order(map);
    cardOf(map, LANGUAGE).focus();
    await userEvent.keyboard('{Control>}d{/Control}');
    await expect(
      await screen.findByText(/^Moving “Language”/u, { selector: 'span' }),
    ).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(cardOf(map, LANGUAGE)).toHaveFocus());
    await expect(order(map)).toEqual(before);

    await userEvent.keyboard('{Control>}d{/Control}{Enter}');
    await waitFor(() => expect(onEdit).toHaveBeenCalledOnce());
    await waitFor(() => expect(order(map)).not.toEqual(before));

    // The picture of this story is a stage that is being moved.
    await waitFor(() => expect(cardOf(map, LANGUAGE)).toHaveFocus());
    await userEvent.keyboard('{Control>}d{/Control}');
    await screen.findByText(/^Moving “Language”/u, { selector: 'span' });
  },
};

/** A stage is deleted only after a confirmation. */
export const DeletingAStage: Story = {
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    cardOf(map, LANGUAGE).focus();
    await userEvent.keyboard('{Delete}');
    const dialog = await screen.findByRole('dialog', {
      name: `Delete “${LANGUAGE}”?`,
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete stage' }),
    );
    await waitFor(() =>
      expect(
        within(map).queryByRole('button', { name: /^Language, /u }),
      ).toBeNull(),
    );
  },
};

/** Skip logic leads to this stage, so the map says why it stays. */
export const StageThatCannotBeDeleted: Story = {
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    cardOf(map, LAST).focus();
    await userEvent.keyboard('{Delete}');
    await expect(
      await screen.findByText(`“${LAST}” cannot be deleted`),
    ).toBeVisible();
  },
};

/** The stage stays, and the path past it goes away. */
export const RemovingSkipLogic: Story = {
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    const name = `Skip logic of “${BACKGROUND}”`;
    within(map).getByRole('button', { name }).focus();
    await userEvent.keyboard('{Delete}');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove skip logic' }),
    );
    await waitFor(() =>
      expect(within(map).queryByRole('button', { name })).toBeNull(),
    );
    await expect(cardOf(map, BACKGROUND)).toBeInTheDocument();
  },
};

/** Several stages with skip logic, which skip to different stages. */
export const Branching: Story = {
  args: { protocol: sampleProtocol },
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    await expect(
      within(map).getAllByRole('button', { name: /^Skip logic of/u }),
    ).toHaveLength(5);
  },
};

/** 200 stages and 500 attributes. */
export const Long: Story = {
  args: { protocol: longProtocol },
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    await expect(
      within(map).getAllByRole('button', { name: /^More actions for “/u }),
    ).toHaveLength(200);
  },
};

export const ReadOnly: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'publishedVersion', versionNumber: 2 },
    },
  },
  play: async ({ canvasElement, args }) => {
    const map = await openMap(canvasElement);
    await expect(
      within(map).queryByRole('button', { name: /^Add a stage/u }),
    ).not.toBeInTheDocument();
    const before = order(map);
    const card = cardOf(map, LANGUAGE);
    await pickUp(card);
    await carryTo(card, cardOf(map, BACKGROUND));
    await letGo(card, cardOf(map, BACKGROUND));
    await expect(order(map)).toEqual(before);
    await expect(args.onEdit).not.toHaveBeenCalled();
  },
};

/** A stage that is being moved to another place. */
export const Dragging: Story = {
  // The story ends during a drag. Without its release, the click that ends a
  // drag would be waited for, and the first click of the next story ignored.
  beforeEach: () => () => {
    fireEvent.pointerUp(window, { ...pointer, buttons: 0 });
    fireEvent.click(document.body);
  },
  play: async ({ canvasElement, args }) => {
    const map = await openMap(canvasElement);
    const before = order(map);

    // Let go where it started, a card stays there and nothing is written.
    const card = cardOf(map, LANGUAGE);
    const pressed = await pickUp(card);
    await waitFor(() =>
      expect(screen.getByText('The stage is here now.')).toBeInTheDocument(),
    );
    // The map would move with the pointer if what was pressed had gone.
    await expect(pressed).toBeInTheDocument();
    await letGo(card, card);
    await waitFor(() =>
      expect(screen.queryByText('The stage is here now.')).toBeNull(),
    );
    await expect(order(map)).toEqual(before);
    await expect(args.onEdit).not.toHaveBeenCalled();

    await pickUp(card);
    const place = await within(map).findByRole('button', {
      name: `Between “${CONSENT}” and “${BACKGROUND}”`,
    });
    await carryTo(card, place);
    await letGo(card, place);
    await waitFor(() =>
      expect(order(map).slice(1, 3)).toEqual([before[2], before[1]]),
    );
    await expect(args.onEdit).toHaveBeenCalledOnce();

    // A place that is refused says why, and the stage stays where it was.
    const moved = cardOf(map, LANGUAGE);
    const last = cardOf(map, LAST);
    await pickUp(moved);
    await carryTo(moved, last);
    const end = middleOf(last);
    await fireEvent.pointerMove(moved, {
      ...pointer,
      clientX: end.clientX,
      clientY: end.clientY + 90,
    });
    await waitFor(() =>
      expect(
        screen.getByText(/have to stay together after all other stages/u),
      ).toBeInTheDocument(),
    );
    await fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() =>
      expect(
        screen.queryByText(/have to stay together after all other stages/u),
      ).toBeNull(),
    );
    await letGo(moved, last);

    // It is left in the hand of the person, as the picture of this story.
    await pickUp(moved);
    await carryTo(moved, cardOf(map, BACKGROUND));
  },
};

/** So small that every stage is visible. The cards have only their names. */
export const ZoomedOut: Story = {
  args: { protocol: sampleProtocol },
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    await userEvent.click(
      within(canvasElement).getByRole('button', {
        name: 'Show the whole interview',
      }),
    );
    await waitFor(() => {
      const { top, bottom } = map.getBoundingClientRect();
      const cards = itemsOf(map);
      const last = cards.at(-1)?.getBoundingClientRect();
      const first = cards[0]?.getBoundingClientRect();
      return Promise.all([
        expect(first?.top).toBeGreaterThanOrEqual(top),
        expect(last?.bottom).toBeLessThanOrEqual(bottom),
      ]);
    });
  },
};

export const Phone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const map = await openMap(canvasElement);
    const { width } = cardOf(map, CONSENT).getBoundingClientRect();
    await expect(width).toBeLessThanOrEqual(map.clientWidth);
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  },
};

// The id stays that of the mouse, the only pointer that the browser lets the map
// capture without a real finger.
const finger = { ...pointer, pointerType: 'touch' };
/** What a browser sends for one finger that moves up or down the screen. */
const swipe = async (element: Element, distance: number) => {
  const { clientX, clientY } = middleOf(element);
  const steps = 10;
  const placeAt = (step: number) => ({
    clientX,
    clientY: clientY + (distance * step) / steps,
  });
  const touches = (step: number) => [
    new Touch({ identifier: 1, target: element, ...placeAt(step) }),
  ];
  await fireEvent.pointerDown(element, { ...finger, ...placeAt(0) });
  await fireEvent.touchStart(element, { touches: touches(0) });
  for (let step = 1; step <= steps; step += 1) {
    await fireEvent.pointerMove(element, { ...finger, ...placeAt(step) });
    await fireEvent.touchMove(element, { touches: touches(step) });
  }
  await fireEvent.pointerUp(element, {
    ...finger,
    buttons: 0,
    ...placeAt(steps),
  });
  await fireEvent.touchEnd(element, { touches: [] });
};

/** A finger moves the map wherever it lands, and moves a stage by the menu. */
export const TouchScreen: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement, args }) => {
    const map = await openMap(canvasElement);
    const before = order(map);
    const card = cardOf(map, CONSENT);

    for (const distance of [-200, 200]) {
      const { top } = card.getBoundingClientRect();
      await swipe(card.querySelector('svg[data-interface]') ?? card, distance);
      await waitFor(() =>
        expect(
          (card.getBoundingClientRect().top - top) / distance,
        ).toBeGreaterThan(0.8),
      );
      await expect(order(map)).toEqual(before);
      await expect(args.onEdit).not.toHaveBeenCalled();
    }

    // A still press opens the menu, and the map stays where it is under it.
    const pressed = middleOf(card);
    const touch = new Touch({ identifier: 1, target: card, ...pressed });
    await fireEvent.pointerDown(card, { ...finger, ...pressed });
    await fireEvent.touchStart(card, { touches: [touch] });
    const move = await screen.findByRole('menuitem', { name: 'Move…' });
    const slid = { ...pressed, clientY: pressed.clientY - 60 };
    await fireEvent.pointerMove(card, {
      ...finger,
      ...pressed,
      clientY: pressed.clientY - 20,
    });
    await fireEvent.pointerMove(card, { ...finger, ...slid });
    await fireEvent.pointerUp(card, { ...finger, buttons: 0, ...slid });
    await fireEvent.touchEnd(card, { touches: [] });
    // The map is drawn at its new place in the next frame.
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    await expect(middleOf(card)).toEqual(pressed);
    await userEvent.click(move);
    // The place that is chosen first can be tapped too.
    const chosen = await waitFor(() => {
      const mark = map.querySelector('[data-map-place]');
      if (mark === null) throw new Error('No place is chosen');
      return mark;
    });
    const place = middleOf(chosen);
    await userEvent.click(
      document.elementFromPoint(place.clientX, place.clientY) ?? chosen,
    );
    await waitFor(() => {
      const cards = itemsOf(map);
      return expect(cards.indexOf(cardOf(map, CONSENT))).toBe(
        cards.indexOf(cardOf(map, LANGUAGE)) - 1,
      );
    });
    await expect(args.onEdit).toHaveBeenCalledOnce();
  },
};
