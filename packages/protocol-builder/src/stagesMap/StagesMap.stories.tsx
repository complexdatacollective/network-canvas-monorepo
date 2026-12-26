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

import type { EditorPlace } from '../host/editorHost.ts';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import {
  isRevealed,
  MapStoryHost,
  mapViewports,
  READ_ONLY_ACCESS,
  sampleProtocol,
  SEE_THROUGH_A11Y,
} from '../testing/mapStories.tsx';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../testing/memoryEditorHost.tsx';
import { longProtocol } from './__tests__/longProtocol.ts';
import { createMapViewMemory } from './mapViewMemory.ts';
import StagesMap from './StagesMap.tsx';

const oneSkip = CurrentProtocolSchema.parse(transnational);
const PROTOCOLS = {
  'one skip': oneSkip,
  'several skips': sampleProtocol,
  '200 stages': longProtocol,
};

type ExampleProps = Readonly<{
  example: keyof typeof PROTOCOLS;
  isReadOnly: boolean;
  startsAt: 'none' | 'middle' | 'last';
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
  const { length } = protocol.stages;
  const index = { none: -1, middle: Math.floor(length / 2), last: length - 1 };
  const startsAtId = protocol.stages[index[startsAt]]?.id;
  return (
    <div className="h-dvh">
      <StagesMap
        protocol={protocol}
        startsAt={startsAtId}
        viewMemory={viewMemory}
        onAddStage={onAddStage}
        onOpenSkipLogic={onOpenSkipLogic}
      />
    </div>
  );
};

const HostedMap = ({
  example,
  isReadOnly,
  onEdit,
  onNavigate,
  ...map
}: ExampleProps) => {
  const [host] = useState(() => {
    const memory = createMemoryEditorHost({
      protocol: PROTOCOLS[example],
      access: isReadOnly ? READ_ONLY_ACCESS : undefined,
    });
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

/** The map starts again when a control changes what it opens with. */
const Example = (props: ExampleProps) => (
  <HostedMap
    key={`${props.example} ${props.isReadOnly} ${props.startsAt}`}
    {...props}
  />
);

const meta = {
  title: 'Stages map/StagesMap',
  component: Example,
  args: {
    example: 'one skip',
    isReadOnly: false,
    startsAt: 'none',
    onEdit: fn(),
    onNavigate: fn(),
    onAddStage: fn(),
    onOpenSkipLogic: fn(),
  },
  argTypes: {
    example: {
      control: 'select',
      options: Object.keys(PROTOCOLS),
      description: 'The protocol',
    },
    isReadOnly: { control: 'boolean' },
    startsAt: {
      control: 'inline-radio',
      options: ['none', 'middle', 'last'],
      description:
        'The stage that was open before the map. The map starts there, and the stage has the focus.',
    },
  },
  parameters: { viewport: mapViewports },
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
  await waitFor(() => expect(isRevealed(map)).toBe(true));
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

/** The commands in the menu that a right-click on an item opens. */
const commandsFor = async (item: HTMLElement) => {
  await userEvent.pointer({ keys: '[MouseRight]', target: item });
  const menu = await screen.findByRole('menu');
  const commands = within(menu)
    .getAllByRole('menuitem')
    .map(({ textContent }) => textContent);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(item).toHaveFocus());
  return commands;
};

const LANGUAGE = 'Language';
const CONSENT = 'Welcome and consent';
const BACKGROUND = 'Your background and migration history';
const LAST = 'Not Taking Part';
const LOWEST = 'Finish Interview';
const idOf = (name: string) =>
  oneSkip.stages.find(({ label }) => label === name)?.id;

/** The width of the window is chosen with the viewport button in the toolbar. */
export const Default: Story = {};

/** What a person does on the map with a mouse. The story ends during a drag. */
export const Pointer: Story = {
  globals: { viewport: { value: 'wide' } },
  parameters: { a11y: SEE_THROUGH_A11Y },
  // Without its release, the click that ends a drag would be waited for, and
  // the first click of the next story ignored.
  beforeEach: () => () => {
    fireEvent.pointerUp(window, { ...pointer, buttons: 0 });
    fireEvent.click(document.body);
  },
  play: async ({ canvasElement, args }) => {
    const { onNavigate, onOpenSkipLogic, onAddStage } = args;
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

    const stage = cardOf(map, BACKGROUND);
    const skipLogic = within(map).getByRole('button', {
      name: `Skip logic of “${BACKGROUND}”`,
    });
    const finish = cardOf(map, LAST);
    await expect(stage).toHaveAccessibleDescription(/^Skipped when /u);
    await expect(skipLogic).toHaveAccessibleDescription(/Not Taking Part/u);
    await expect(finish).toHaveAccessibleName(/, Ended early$/u);

    // The commands depend on what was right-clicked.
    await expect(await commandsFor(card)).toContain('Skip this stage when…');
    await expect(await commandsFor(stage)).toContain('Edit skip logic');
    await expect(await commandsFor(finish)).not.toContain('Insert after');
    await expect(await commandsFor(skipLogic)).toEqual([
      'Edit skip logic',
      'Remove skip logic',
    ]);

    await userEvent.click(cardOf(map, CONSENT));
    await expect(onNavigate).toHaveBeenLastCalledWith({
      page: 'stage',
      stageId: idOf(CONSENT),
    });
    await userEvent.click(skipLogic);
    await expect(onOpenSkipLogic).toHaveBeenLastCalledWith(idOf(BACKGROUND));

    const add = within(map).getByRole('button', {
      name: `Add a stage after “${LANGUAGE}”`,
    });
    add.focus();
    await expect(add).toBeVisible();
    await userEvent.keyboard('{Enter}');
    await expect(onAddStage).toHaveBeenLastCalledWith(2);

    const before = order(map);

    // Let go where it started, a card stays there and nothing is written.
    const language = cardOf(map, LANGUAGE);
    const pressed = await pickUp(language);
    await waitFor(() =>
      expect(map.querySelector('[data-map-place]')).toBeInTheDocument(),
    );
    // The map would move with the pointer if what was pressed had gone.
    await expect(pressed).toBeInTheDocument();
    await letGo(language, language);
    await waitFor(() =>
      expect(map.querySelector('[data-map-place]')).toBeNull(),
    );
    await expect(order(map)).toEqual(before);
    await expect(args.onEdit).not.toHaveBeenCalled();

    await pickUp(language);
    const place = await within(map).findByRole('button', {
      name: `Between “${CONSENT}” and “${BACKGROUND}”`,
    });
    await carryTo(language, place);
    await letGo(language, place);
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
    const belowLast = { clientX: end.clientX, clientY: end.clientY + 90 };
    await fireEvent.pointerMove(moved, { ...pointer, ...belowLast });
    await waitFor(() =>
      expect(map.querySelector('[data-map-place]')).toBeInTheDocument(),
    );
    await fireEvent.pointerUp(moved, { ...pointer, buttons: 0, ...belowLast });
    const refused = await screen.findByText(
      /have to stay together after all other stages/u,
    );
    await expect(args.onEdit).toHaveBeenCalledOnce();
    // Until it has the focus, a toast is hidden from assistive technology.
    await userEvent.click(screen.getByLabelText('Close'));
    await waitFor(() => expect(refused).not.toBeInTheDocument());

    // Escape ends a move too.
    await pickUp(moved);
    await waitFor(() =>
      expect(map.querySelector('[data-map-place]')).toBeInTheDocument(),
    );
    await fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() =>
      expect(map.querySelector('[data-map-place]')).toBeNull(),
    );
    await letGo(moved, moved);

    // It is left in the hand of the person, as the picture of this story.
    await pickUp(moved);
    await carryTo(moved, cardOf(map, BACKGROUND));
  },
};

/** What a person does on the map with the keyboard. The story ends with the
 * whole interview in view. */
export const Keyboard: Story = {
  globals: { viewport: { value: 'wide' } },
  play: async ({ canvasElement, args: { onEdit } }) => {
    const map = await openMap(canvasElement);
    // A press beside the stages gives the map its keys.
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
    await expect(cardOf(map, LOWEST)).toHaveFocus();

    // Skip logic leads to this stage, so the map says why it stays.
    cardOf(map, LAST).focus();
    await userEvent.keyboard('{Delete}');
    await expect(
      await screen.findByText(`“${LAST}” cannot be deleted`),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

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

    // The stage stays, and the path past it goes away.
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

    cardOf(map, CONSENT).focus();
    await userEvent.keyboard('0');
    await waitFor(() => {
      const box = map.getBoundingClientRect();
      const cards = itemsOf(map);
      const last = cards.at(-1)?.getBoundingClientRect();
      const first = cards[0]?.getBoundingClientRect();
      return Promise.all([
        expect(first?.top).toBeGreaterThanOrEqual(box.top),
        expect(last?.bottom).toBeLessThanOrEqual(box.bottom),
      ]);
    });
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

/** On a narrow screen, a finger moves the map wherever it lands, and moves a
 * stage by the menu. */
export const TouchScreen: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement, args }) => {
    const map = await openMap(canvasElement);
    const { width } = cardOf(map, CONSENT).getBoundingClientRect();
    await expect(width).toBeLessThanOrEqual(map.clientWidth);
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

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
