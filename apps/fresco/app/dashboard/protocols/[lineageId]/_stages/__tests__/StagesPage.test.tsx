import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import template from '@codaco/protocols/templates/transnational-networks';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

import { renderInWorkspace } from '../../_shell/__tests__/renderInWorkspace';
import StagesPage from '../StagesPage';

const { pathname, router } = vi.hoisted(() => ({
  pathname: { current: '' },
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => router,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));

const protocol = CurrentProtocolSchema.parse(template);
const idOf = (label: string) => {
  const stage = protocol.stages.find((one) => one.label === label);
  if (stage === undefined) throw new Error(`There is no stage ${label}`);
  return stage.id;
};

const LANGUAGE = 'Language';
const CONSENT = 'Welcome and consent';
const BACKGROUND = 'Your background and migration history';
const FINISH = 'Finish Interview';
const NOT_TAKING_PART = 'Not Taking Part';

const open = async ({
  stored = protocol,
  source = 'draft',
  isSaved = true,
}: {
  stored?: CurrentProtocol;
  source?: SourceId;
  /** Whether the server accepts a change. */
  isSaved?: boolean;
} = {}) => {
  pathname.current = `/dashboard/protocols/study/${source}/stages`;
  const client = createFakeClient({ protocol: stored });
  if (!isSaved) {
    vi.spyOn(client.host(source), 'edit').mockResolvedValue({
      status: 'failed',
      retryable: true,
    });
  }
  const element = (page: 'map' | 'stage', stageId?: string) =>
    page === 'map' ? <StagesPage stageId={stageId} /> : null;
  const { show } = renderInWorkspace(element('map'), {
    client,
    source,
    hasAppProviders: true,
  });
  await screen.findByRole('main');
  return {
    host: client.host(source),
    show: (page: 'map' | 'stage', stageId?: string) =>
      show(element(page, stageId)),
  };
};

const map = () => screen.getByRole('region', { name: 'Map of the stages' });
const card = (label: string) =>
  within(map()).getByRole('button', { name: new RegExp(`^${label}, `) });
const skipLogic = () =>
  within(map()).getByRole('button', { name: `Skip logic of “${BACKGROUND}”` });
const pushed = () => router.push.mock.calls.map(([to]) => String(to));
const key = (name: string, options = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key: name,
    ...options,
  });

const openMenu = async (item: HTMLElement) => {
  fireEvent.contextMenu(item, { clientX: 20, clientY: 20 });
  return screen.findByRole('menu');
};
const commands = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map(({ textContent }) => textContent);
const choose = async (item: HTMLElement, command: string) => {
  const menu = await openMenu(item);
  fireEvent.click(within(menu).getByRole('menuitem', { name: command }));
};

/** Where an item is on the screen. The map has its own element for the view. */
const placeOnScreen = (item: HTMLElement) => {
  const box = item.closest<HTMLElement>('[data-map-key]');
  const content = map().querySelector<HTMLElement>('.group\\/map');
  const at = (name: string) =>
    Number(
      new RegExp(`${name}\\((-?[\\d.]+)`, 'u').exec(
        content?.style.transform ?? '',
      )?.[1] ?? 0,
    );
  expect(content).not.toBeNull();
  const scale = at('scale') || 1;
  return Math.round(
    at('translateY') + scale * Number.parseFloat(box?.style.top ?? ''),
  );
};
const removal = () =>
  screen.findByRole('dialog', {
    name: `Remove the skip logic of “${BACKGROUND}”?`,
  });
const drawn = () => act(() => vi.dynamicImportSettled());

afterEach(() => {
  MotionGlobalConfig.skipAnimations = false;
});

beforeEach(() => {
  vi.clearAllMocks();
  // The stages appear one after another when the map opens.
  MotionGlobalConfig.skipAnimations = true;
  Object.defineProperties(HTMLElement.prototype, {
    clientWidth: { configurable: true, get: () => 1000 },
    clientHeight: { configurable: true, get: () => 700 },
    // The map cannot be moved past the end of what is drawn on it.
    offsetHeight: {
      configurable: true,
      get(this: HTMLElement) {
        return Number.parseFloat(this.style.height) || 600;
      },
    },
  });
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  });
});

describe('the stages of a protocol', () => {
  it('are a list in the order of the interview, with their skip logic', async () => {
    await open();
    const items = within(within(map()).getByRole('list')).getAllByRole(
      'listitem',
    );
    expect(items).toHaveLength(protocol.stages.length + 1);
    expect(
      within(items[3] ?? map()).getByRole('button', { name: /^Skip logic/ }),
    ).toHaveAccessibleDescription(/Skips to “Not Taking Part” when .+\./u);
    expect(card(BACKGROUND)).toBeVisible();
    expect(card(FINISH)).toHaveAccessibleName(
      `${FINISH}, Finish Screen, Completed`,
    );
  });

  it('have no numbers', async () => {
    await open();
    expect(card(CONSENT)).not.toHaveTextContent(/\d/u);
  });

  it('are one stop for the Tab key', async () => {
    await open();
    const stops = within(map())
      .getAllByRole('button')
      .filter(({ tabIndex }) => tabIndex === 0);
    // The first stage and its button for more actions.
    expect(stops).toHaveLength(2);
  });

  it('show the illustration of their interface', async () => {
    await open();
    expect(
      card(CONSENT).querySelector('svg[data-interface="EgoForm"]'),
    ).toBeInTheDocument();
  });

  it.each([
    ['draft', 'View stage'],
    ['v2', 'Edit stage'],
  ] as const)('of %s have no command “%s”', async (source, missing) => {
    await open({ source });
    const menu = await openMenu(card(CONSENT));
    expect(commands(menu)).not.toContain(missing);
  });

  it('open with a click', async () => {
    const { host } = await open();
    fireEvent.click(card(CONSENT));
    expect(host.places).toEqual([{ page: 'stage', stageId: idOf(CONSENT) }]);
  });

  it('open their skip logic with a click on it', async () => {
    await open();
    fireEvent.click(skipLogic());
    await waitFor(() =>
      expect(pushed()).toEqual([
        `/dashboard/protocols/study/draft/stages/${idOf(BACKGROUND)}#skip-logic`,
      ]),
    );
  });
});

describe('the menu of a stage', () => {
  it('has every action', async () => {
    await open();
    expect(commands(await openMenu(card(CONSENT)))).toEqual([
      'Edit stage',
      'Preview from this stage',
      'Duplicate',
      'Move…',
      'Skip this stage when…',
      'Insert before',
      'Insert after',
      'Delete stage',
    ]);
  });

  it('has nothing for after a stage that ends the interview', async () => {
    await open();
    const menu = await openMenu(card(FINISH));
    expect(commands(menu)).toContain('Insert before');
    expect(commands(menu)).not.toContain('Insert after');
    expect(commands(menu)).not.toContain('Skip this stage when…');
  });

  it.each([
    ['F10', { shiftKey: true }],
    ['ContextMenu', { shiftKey: false }],
  ])('opens with the key %s', async (name, options) => {
    await open();
    act(() => card(CONSENT).focus());
    key(name, options);
    expect(
      await screen.findByRole('menuitem', { name: 'Edit stage' }),
    ).toBeVisible();
  });

  it('opens a preview that begins at the stage', async () => {
    const { host } = await open();
    const launch = vi.spyOn(host.preview, 'open');
    await choose(card(CONSENT), 'Preview from this stage');
    await waitFor(() => expect(launch).toHaveBeenCalledOnce());
    expect(await launch.mock.calls[0]?.[0]).toMatchObject({
      startStage: protocol.stages.findIndex(({ label }) => label === CONSENT),
    });
  });

  it('opens with the button and returns the focus to the stage', async () => {
    await open();
    act(() => card(CONSENT).focus());
    fireEvent.click(
      within(map()).getByRole('button', {
        name: `More actions for “${CONSENT}”`,
      }),
    );
    const menu = await screen.findByRole('menu');
    fireEvent.keyDown(menu, { key: 'Escape' });
    await waitFor(() => expect(card(CONSENT)).toHaveFocus());
  });

  it.each([
    ['Insert before', 2],
    ['Insert after', 3],
  ])('%s adds a stage at position %i', async (command, position) => {
    await open();
    await choose(card(CONSENT), command);
    await waitFor(() =>
      expect(pushed()).toEqual([
        `/dashboard/protocols/study/draft/stages/new?at=${position}`,
      ]),
    );
  });

  it('Duplicate adds a copy and focuses it', async () => {
    const { host } = await open();
    await choose(card(CONSENT), 'Duplicate');
    await waitFor(() => expect(card(`${CONSENT} \\(copy\\)`)).toHaveFocus());
    expect(host.operations).toMatchObject([
      { type: 'duplicateStage', stageId: idOf(CONSENT) },
    ]);
  });

  it('has the commands for skip logic on a decision', async () => {
    const { host } = await open();
    expect(commands(await openMenu(skipLogic()))).toEqual([
      'Edit skip logic',
      'Remove skip logic',
    ]);
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Remove skip logic' }),
    );
    fireEvent.click(
      within(await removal()).getByRole('button', {
        name: 'Remove skip logic',
      }),
    );
    await waitFor(() => expect(card(BACKGROUND)).toHaveFocus());
    expect(
      within(map()).queryByRole('button', { name: /^Skip logic of/ }),
    ).toBeNull();
    expect(
      host.protocol
        .getSnapshot()
        .protocol.stages.some((stage) => 'skipLogic' in stage),
    ).toBe(false);
  });
});

describe('deleting the skip logic of a stage', () => {
  it.each(['Delete', 'Backspace'])('asks first with %s', async (name) => {
    const { host } = await open();
    act(() => skipLogic().focus());
    key(name);
    const dialog = await removal();
    expect(host.operations).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(skipLogic()).toHaveFocus());
    expect(host.operations).toEqual([]);
  });
});

describe('deleting a stage', () => {
  it('asks first, and then focuses the next stage', async () => {
    const { host } = await open();
    act(() => card(LANGUAGE).focus());
    key('Delete');
    const dialog = await screen.findByRole('dialog', {
      name: `Delete “${LANGUAGE}”?`,
    });
    expect(host.protocol.getSnapshot().protocol.stages).toHaveLength(
      protocol.stages.length,
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Delete stage' }),
    );
    await waitFor(() => expect(card(CONSENT)).toHaveFocus());
    expect(
      host.protocol.getSnapshot().protocol.stages.map(({ label }) => label),
    ).not.toContain(LANGUAGE);
  });

  it('says why a stage that skip logic leads to cannot be deleted', async () => {
    const { host } = await open();
    await choose(card(NOT_TAKING_PART), 'Delete stage');
    expect(
      await screen.findByText(
        `The skip logic of “${BACKGROUND}” leads to this stage. Change that skip logic first.`,
      ),
    ).toBeVisible();
    expect(host.protocol.getSnapshot().revision).toBe('0');
  });
});

describe('a stage without a name', () => {
  const UNNAMED = 'Stage without a name';
  const unnamed: CurrentProtocol = {
    ...protocol,
    stages: protocol.stages.map((stage) =>
      stage.label === FINISH ? { ...stage, label: '' } : stage,
    ),
  };
  const isSaid = (sentence: string) =>
    waitFor(() => expect(document.body).toHaveTextContent(sentence));

  it('is called that in the question before it is deleted', async () => {
    await open({ stored: unnamed });
    await choose(card(UNNAMED), 'Delete stage');
    expect(
      await screen.findByRole('dialog', { name: `Delete “${UNNAMED}”?` }),
    ).toBeVisible();
  });

  it('is called that after a stage was moved', async () => {
    const { host } = await open({ stored: unnamed });
    for (const [index, arrow] of ['ArrowUp', 'ArrowDown'].entries()) {
      act(() => card(NOT_TAKING_PART).focus());
      key('d', { ctrlKey: true });
      await screen.findByRole('button', { name: 'Cancel' });
      key(arrow);
      key('Enter');
      await waitFor(() => expect(host.operations).toHaveLength(index + 1));
    }
    await isSaid(`“${NOT_TAKING_PART}” is now after “${UNNAMED}”.`);
  });

  it('gets a copy that has no name either', async () => {
    const { host } = await open({ stored: unnamed });
    await choose(card(UNNAMED), 'Duplicate');
    await isSaid(`A copy was added after “${UNNAMED}”.`);
    expect(host.operations).toMatchObject([
      { type: 'duplicateStage', stageId: idOf(FINISH), label: '' },
    ]);
  });
});

describe('moving a stage with the keyboard', () => {
  it('chooses a place with the arrows and moves the stage with Enter', async () => {
    const { host } = await open();
    act(() => card(LANGUAGE).focus());
    key('d', { ctrlKey: true });
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeVisible();
    key('ArrowDown');
    key('Enter');
    await waitFor(() => expect(host.operations).toHaveLength(1));
    expect(host.operations[0]).toMatchObject({
      type: 'moveStage',
      stageId: idOf(LANGUAGE),
    });
    await waitFor(() => expect(card(LANGUAGE)).toHaveFocus());
    expect(pushed()).toEqual([]);
  });

  it('changes nothing after Escape', async () => {
    const { host } = await open();
    act(() => card(LANGUAGE).focus());
    key('d', { ctrlKey: true });
    await screen.findByRole('button', { name: 'Cancel' });
    key('ArrowDown');
    key('Escape');
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull(),
    );
    expect(card(LANGUAGE)).toHaveFocus();
    expect(host.operations).toEqual([]);
  });

  it('puts the stage back and says so when the move is not saved', async () => {
    const { host } = await open({ isSaved: false });
    const order = () =>
      within(map())
        .getAllByRole('listitem')
        .map((item) => within(item).getAllByRole('button')[0]?.ariaLabel);
    const before = order();
    act(() => card(LANGUAGE).focus());
    key('d', { ctrlKey: true });
    await screen.findByRole('button', { name: 'Cancel' });
    key('ArrowDown');
    key('Enter');
    expect(
      await screen.findByText('The change could not be saved. Try again.'),
    ).toBeVisible();
    expect(host.edit).toHaveBeenCalledOnce();
    expect(order()).toEqual(before);
  });
});

describe('the keys on the map', () => {
  it('go to the first and the lowest stage, and along the path', async () => {
    await open();
    act(() => card(CONSENT).focus());
    key('End');
    // The last stage of the list is on a branch, above this one.
    expect(card(FINISH)).toHaveFocus();
    key('Home');
    expect(card('Template notes \\(delete before deploying\\)')).toHaveFocus();
    key('ArrowDown');
    // The button that adds a stage is between two stages.
    expect(
      within(map()).getByRole('button', {
        name: /^Add a stage after “Template/,
      }),
    ).toHaveFocus();
    fireEvent.click(document.activeElement ?? document.body);
    await waitFor(() =>
      expect(pushed()).toEqual([
        '/dashboard/protocols/study/draft/stages/new?at=1',
      ]),
    );
  });
});

describe('the keys that need no stage', () => {
  it('move the map by a part of the screen', async () => {
    await open();
    act(() => map().focus());
    expect(map()).toHaveFocus();
    const start = placeOnScreen(card(CONSENT));
    key('PageDown');
    await waitFor(() =>
      expect(placeOnScreen(card(CONSENT))).toBeLessThan(start),
    );
    key('PageUp');
    await waitFor(() => expect(placeOnScreen(card(CONSENT))).toBe(start));
  });

  it.each([
    ['Home', 'Template notes \\(delete before deploying\\)'],
    ['End', FINISH],
  ])('%s goes to the stage at that end', async (name, label) => {
    await open();
    act(() => map().focus());
    key(name);
    expect(card(label)).toHaveFocus();
  });

  it('0 shows the whole interview', async () => {
    await open();
    act(() => map().focus());
    key('0');
    await drawn();
    const whole = placeOnScreen(card(NOT_TAKING_PART));
    key('+');
    key('+');
    await waitFor(() =>
      expect(placeOnScreen(card(NOT_TAKING_PART))).not.toBe(whole),
    );
    key('0');
    await waitFor(() =>
      expect(placeOnScreen(card(NOT_TAKING_PART))).toBe(whole),
    );
  });
});

describe('a protocol that cannot be changed', () => {
  it('has no commands and no buttons that change it', async () => {
    const { host } = await open({ source: 'v2' });
    expect(
      within(map()).queryByRole('button', { name: /^Add a stage/ }),
    ).toBeNull();
    expect(commands(await openMenu(card(CONSENT)))).toEqual([
      'View stage',
      'Preview from this stage',
    ]);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(card(CONSENT)).toHaveFocus());
    key('d', { ctrlKey: true });
    key('Delete');
    await drawn();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(host.operations).toEqual([]);
  });
});

describe('a protocol without stages', () => {
  const empty: CurrentProtocol = { ...protocol, stages: [] };

  it('has a button for the first stage', async () => {
    await open({ stored: empty });
    expect(
      screen.getByRole('heading', { name: 'Add the first stage' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add stage' }));
    await waitFor(() =>
      expect(pushed()).toEqual([
        '/dashboard/protocols/study/draft/stages/new?at=0',
      ]),
    );
  });

  it('has no button when it cannot be changed', async () => {
    await open({ stored: empty, source: 'v2' });
    expect(
      screen.getByRole('heading', { name: 'This protocol has no stages' }),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add stage' })).toBeNull();
  });
});

describe('the part of the map that is on the screen', () => {
  it('is the same after a stage was open, and the stage has the focus', async () => {
    const { show } = await open();
    const first = placeOnScreen(card(FINISH));
    act(() => card(FINISH).focus());
    key('ArrowUp');
    key('ArrowDown');
    expect(card(FINISH)).toHaveFocus();
    await waitFor(() => expect(placeOnScreen(card(FINISH))).toBeLessThan(700));
    const before = placeOnScreen(card(FINISH));
    expect(before).not.toBe(first);
    show('stage');
    expect(
      screen.queryByRole('region', { name: 'Map of the stages' }),
    ).toBeNull();
    show('map', idOf(FINISH));
    await waitFor(() => expect(card(FINISH)).toHaveFocus());
    expect(placeOnScreen(card(FINISH))).toBe(before);
  });

  it('stays when another person adds a stage above it', async () => {
    const { host } = await open();
    act(() => card(LANGUAGE).focus());
    key('End');
    await drawn();
    const before = placeOnScreen(card(NOT_TAKING_PART));
    const top =
      card(NOT_TAKING_PART).closest<HTMLElement>('[data-map-key]')?.style.top;
    await act(() =>
      host.edit({
        type: 'duplicateStage',
        stageId: idOf(LANGUAGE),
        newStageId: crypto.randomUUID(),
        label: 'Another',
      }),
    );
    expect(card('Another')).toBeInTheDocument();
    expect(
      card(NOT_TAKING_PART).closest<HTMLElement>('[data-map-key]')?.style.top,
    ).not.toBe(top);
    await waitFor(() =>
      expect(placeOnScreen(card(NOT_TAKING_PART))).toBe(before),
    );
  });
});
