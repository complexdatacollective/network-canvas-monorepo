import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { type ReactNode, useMemo } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import type { StageHistoryStore } from '@codaco/protocol-builder/stage-editor-contract';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { LeaseView, SourceId } from '~/lib/protocol-editing/viewModels';

import { useStageToolbar } from '../PageSlots';
import { useProtocol } from '../ProtocolContext';
import { renderInWorkspace } from './renderInWorkspace';
import { ana, following, studySummary } from './summaries';

const { pathname, router, readDraftSummary } = vi.hoisted(() => ({
  readDraftSummary: vi.fn(),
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
vi.mock(
  'next/link',
  () => import('~/components/navigation/testing/nextLinkStub'),
);
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary }));

/** Nothing in it is an issue, unless a change makes one. */
const cleanProtocol = (
  change: Partial<CurrentProtocol> = {},
): CurrentProtocol => ({
  ...createEmptyProtocol({ name: 'Study' }),
  ...change,
});
const unusedImage: CurrentProtocol['assetManifest'] = {
  logo: { id: 'logo', name: 'Logo', type: 'image', source: 'logo.png' },
};
const twoLanguages: CurrentProtocol['localization'] = {
  defaultLocale: 'en',
  locales: ['en', 'fr'],
};

const open = async ({
  source = 'draft',
  page = 'stages',
  client = createFakeClient({ protocol: fixtureProtocol() }),
  children,
}: {
  source?: SourceId;
  page?: string;
  client?: ReturnType<typeof createFakeClient>;
  children?: ReactNode;
} = {}) => {
  pathname.current = `/dashboard/protocols/study/${source}/${page}`;
  const view = renderInWorkspace(<main>{children}</main>, { client, source });
  const menu = await screen.findByRole('complementary', {
    name: 'Transnational Networks',
  });
  return {
    client,
    menu: within(menu),
    unmount: view.unmount,
    show: (next: ReactNode) => view.show(<main>{next}</main>),
  };
};

/** The start of the bar at the bottom: what is done with the whole protocol. */
const actions = () =>
  within(screen.getByRole('toolbar', { name: 'Protocol actions' }));
/** The end of it: the history, and what starts and ends the editing. */
const editing = () => within(screen.getByRole('toolbar', { name: 'Editing' }));
/** All of it. It has no role, and it follows the row of the menu and the page. */
const bottomBar = () => {
  const bar =
    screen.getByTestId('protocol-page').parentElement?.nextElementSibling;
  if (!(bar instanceof HTMLElement)) throw new Error('There is no bottom bar');
  return within(bar);
};

const buttonNames = (part: ReturnType<typeof actions>) =>
  part
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);

const historyGroup = () =>
  screen.queryByRole('group', { name: 'History controls' });
const giveHistory = (
  client: ReturnType<typeof createFakeClient>,
  source: SourceId = 'draft',
) => {
  const { history } = client.host(source);
  vi.spyOn(history.state, 'getSnapshot').mockReturnValue(state);
  return history;
};

const sociogramName =
  fixtureProtocol().stages.find(
    ({ id }) => id === fixtureStageId('sociogram-1'),
  )?.label ?? '';

const steps = { undo: vi.fn(() => true), redo: vi.fn(() => true) };
const state = { canUndo: true, canRedo: true };
const stageHistory: StageHistoryStore = {
  subscribe: () => () => undefined,
  getSnapshot: () => state,
  getServerSnapshot: () => state,
  ...steps,
};
const onCancel = vi.fn();
const save = vi.fn(() => Promise.resolve(true));

const OpenStage = ({
  changed,
  pending = false,
}: {
  changed: boolean;
  pending?: boolean;
}) => {
  const slot = useMemo(
    () => ({
      history: stageHistory,
      finish: { disabled: !changed, pending, formId: 'stage', save },
      isUnchanged: !changed,
      onCancel,
    }),
    [changed, pending],
  );
  useStageToolbar(slot);
  return null;
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  readDraftSummary.mockReset().mockResolvedValue(studySummary.draft);
});

describe('the menu of a protocol', () => {
  it('is beside the content and not inside it', async () => {
    await open();
    const aside = screen.getByRole('complementary');
    expect(aside).toHaveAttribute('id', 'protocol-menu');
    expect(aside).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('main')).not.toContainElement(aside);
  });

  it('starts with the way out to all protocols', async () => {
    const { menu } = await open();
    const exit = menu.getByRole('link', { name: 'All protocols' });
    expect(exit).toHaveAttribute('href', '/dashboard/protocols');
    expect(menu.getAllByRole('link')[0]).toBe(exit);
  });

  it('has the way out of a version that can only be read', async () => {
    const { menu } = await open({ source: 'v2' });
    expect(menu.getByRole('link', { name: 'All protocols' })).toBeVisible();
  });

  it('leads to the sections, and marks the one that is open', async () => {
    const { menu } = await open({ page: 'codebook' });
    const links = within(menu.getByRole('navigation', { name: 'Sections' }))
      .getAllByRole('link')
      .map((link) => [
        link.getAttribute('href')?.split('/draft/')[1],
        link.getAttribute('aria-current'),
      ]);
    expect(links).toEqual([
      ['overview', null],
      ['stages', null],
      ['codebook', 'page'],
      ['resources', null],
      ['languages', null],
      ['summary', null],
      ['details', null],
    ]);
  });

  it('names the draft after the version that it will become', async () => {
    const { menu } = await open();
    expect(
      menu.getByRole('button', { name: /^Draft of version 4/ }),
    ).toBeVisible();
    expect(bottomBar().getByText('Saved')).toBeVisible();
    expect(actions().getByRole('button', { name: 'Publish' })).toBeVisible();
  });

  it('opens another version at the same section', async () => {
    const { menu } = await open({ page: 'codebook' });
    fireEvent.click(menu.getByRole('button', { name: /^Draft of version 4/ }));
    const list = await screen.findByRole('menu');
    expect(
      within(list)
        .getAllByRole('menuitemradio')
        .map((item) => item.textContent),
    ).toEqual([
      expect.stringMatching(/^Draft of version 4.*Changed since version 3/),
      expect.stringMatching(/^Version 3.*Live.*9 interviews/),
      expect.stringMatching(/^Version 2.*9 interviews/),
      expect.stringMatching(/^Version 1.*9 interviews/),
    ]);
    fireEvent.click(
      within(list).getByRole('menuitemradio', { name: /^Version 2/ }),
    );
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/v2/codebook',
      ),
    );
  });

  const openSources = async (
    menu: Awaited<ReturnType<typeof open>>['menu'],
  ) => {
    fireEvent.click(menu.getByRole('button', { name: /^Draft of version 4/ }));
    return within(await screen.findByRole('menu')).getByRole('menuitemradio', {
      name: /^Draft/,
    });
  };

  it('reads the state of the draft again when the sources open, after the last change is saved', async () => {
    const { client, menu } = await open();
    let settle: (saved: boolean) => void = () => undefined;
    vi.spyOn(client.saves, 'settled').mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    readDraftSummary.mockResolvedValue({
      ...studySummary.draft,
      sequence: 14,
      changedSincePublish: 0,
    });
    const draft = await openSources(menu);
    await act(async () => Promise.resolve());
    expect(readDraftSummary).not.toHaveBeenCalled();
    expect(draft).toHaveTextContent('Changed since version 3');

    act(() => settle(true));
    await waitFor(() =>
      expect(draft).toHaveTextContent('No changes since version 3'),
    );
    expect(readDraftSummary).toHaveBeenCalledExactlyOnceWith('study', 'draft');
  });

  it('keeps the state that it has when the server does not answer', async () => {
    readDraftSummary.mockRejectedValue(new Error('offline'));
    const { menu } = await open();
    const draft = await openSources(menu);
    await waitFor(() => expect(readDraftSummary).toHaveBeenCalledOnce());
    await act(async () => Promise.resolve());
    expect(draft).toHaveTextContent('Changed since version 3');
  });

  it('opens the menu of the protocol from a button on a narrow screen', async () => {
    await open();
    const opener = screen.getByRole('button', {
      name: 'Open the menu of Transnational Networks',
    });
    expect(opener).toHaveAttribute('id', 'protocol-menu');
    fireEvent.click(opener);
    const drawer = await screen.findByRole('dialog', {
      name: 'Transnational Networks',
    });
    expect(
      within(drawer).getByRole('link', { name: /^Codebook/ }),
    ).toBeInTheDocument();
  });

  it('closes the menu on a narrow screen when another page opens', async () => {
    const { show } = await open();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Open the menu of Transnational Networks',
      }),
    );
    const drawer = await screen.findByRole('dialog', {
      name: 'Transnational Networks',
    });
    fireEvent.click(within(drawer).getByRole('link', { name: /^Codebook/ }));
    await waitFor(() => expect(router.push).toHaveBeenCalledOnce());
    expect(drawer).toBeInTheDocument();

    pathname.current = String(router.push.mock.calls[0]?.[0]);
    show(null);
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
  });
});

describe('the bar on a narrow screen', () => {
  const bar = () => {
    const opener = screen.getByRole('button', {
      name: 'Open the menu of Transnational Networks',
    });
    // The menu beside it is not displayed on a narrow screen.
    const around = opener.closest<HTMLElement>('[data-protocol-bar]');
    if (around === null) throw new Error('The button is not in a bar');
    return within(around);
  };

  it('has the way out beside the button that opens the menu', async () => {
    await open();
    fireEvent.click(bar().getByRole('link', { name: 'All protocols' }));
    expect(router.push).toHaveBeenCalledWith('/dashboard/protocols');
  });

  it('shows and announces that another person took over', async () => {
    const { client } = await open();
    const empty = screen
      .getAllByRole('status')
      .find(
        (region) =>
          region.textContent === '' &&
          region.closest('aside, [aria-hidden="true"]') === null,
      );
    expect(empty).toBeDefined();
    act(() => client.setLease(following));
    expect(empty).toBeInTheDocument();
    expect(empty).toHaveTextContent(
      'Ana Ruiz Ortega is editing, so you can only view the draft.',
    );
  });
});

describe('the bar at the bottom', () => {
  it('shows and announces whether the draft is saved', async () => {
    const retry = vi.fn();
    const { client } = await open();
    const status = bottomBar().getByText('Saved').closest('[role="status"]');
    expect(status).toBeVisible();
    act(() => client.setSaves('saving'));
    expect(status).toHaveTextContent('Saving…');
    act(() => client.setSaves({ failed: true, retry }));
    expect(bottomBar().getByRole('alert')).toHaveTextContent('Not saved');
    fireEvent.click(bottomBar().getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('has the button that opens the issues on a narrow screen, while there are any', async () => {
    vi.stubGlobal('matchMedia', (query: string) =>
      Object.assign(new EventTarget(), { matches: false, media: query }),
    );
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    const clean = cleanProtocol();
    const { client } = await open({
      client: createFakeClient({
        protocol: cleanProtocol({ assetManifest: unusedImage }),
      }),
    });
    fireEvent.click(actions().getByRole('button', { name: '1 issue' }));
    expect(
      await screen.findByRole('dialog', { name: '1 issue' }),
    ).toBeInTheDocument();
    act(() => client.setProtocol(clean));
    await waitFor(() =>
      expect(
        bottomBar().queryByRole('button', { name: /issue/ }),
      ).not.toBeInTheDocument(),
    );
  });

  it('has the actions at the start, the state of saving, and the editing at the end', async () => {
    const client = createFakeClient({
      protocol: cleanProtocol({ assetManifest: unusedImage }),
    });
    giveHistory(client);
    await open({ client });
    expect(buttonNames(actions())).toEqual([
      'Preview',
      'Preview settings',
      'Publish',
      '1 issue',
    ]);
    expect(buttonNames(editing())).toEqual(['Undo', 'Redo']);

    const saved = bottomBar().getByRole('status');
    expect(saved).toHaveTextContent('Saved');
    const [start, end] = bottomBar().getAllByRole('toolbar');
    expect(start).toHaveAccessibleName('Protocol actions');
    expect(end).toHaveAccessibleName('Editing');
    expect(start?.compareDocumentPosition(saved)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(end?.compareDocumentPosition(saved)).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
  });

  it('has the buttons that close a stage at the end, after the history', async () => {
    await open({
      client: createFakeClient({ protocol: cleanProtocol() }),
      page: `stages/${fixtureStageId('sociogram-1')}`,
      children: <OpenStage changed />,
    });
    expect(buttonNames(actions())).toEqual(['Preview', 'Preview settings']);
    expect(
      editing()
        .getAllByRole('group')
        .map((group) => [
          group.getAttribute('aria-label'),
          buttonNames(within(group)),
        ]),
    ).toEqual([
      ['History controls', ['Undo', 'Redo']],
      ['Close the stage', ['Cancel', 'Finished Editing']],
    ]);
  });

  it('has Print at the start and Edit from this version at the end', async () => {
    await open({ source: 'v2', page: 'summary' });
    expect(buttonNames(actions())).toEqual(['Print']);
    expect(editing().getAllByRole('button')).toEqual([
      editing().getByRole('button', { name: 'Edit from this version' }),
    ]);
  });
});

describe('the menu beside the page', () => {
  it('collapses to icons and expands again, and keeps the focus on its button', async () => {
    const { menu } = await open({ page: 'codebook' });
    const sectionLinks = () =>
      within(menu.getByRole('navigation', { name: 'Sections' })).getAllByRole(
        'link',
      );
    const names = sectionLinks().map((link) => link.textContent);
    const toggle = menu.getByRole('button', { name: 'Collapse menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const versions = menu.getByRole('button', { name: /^Draft of version 4/ });
    const controlled = document.getElementById(
      toggle.getAttribute('aria-controls') ?? '',
    );
    expect(controlled).toContainElement(versions);

    act(() => toggle.focus());
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAccessibleName('Expand menu');
    expect(toggle).toHaveFocus();
    await waitFor(() => expect(versions).not.toBeInTheDocument());
    expect(sectionLinks().map((link) => link.textContent)).toEqual(names);
    expect(menu.getByRole('link', { name: /^Codebook/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(menu.getByRole('link', { name: 'All protocols' })).toHaveAttribute(
      'href',
      '/dashboard/protocols',
    );

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAccessibleName('Collapse menu');
    expect(toggle).toHaveFocus();
    expect(
      await menu.findByRole('button', { name: /^Draft of version 4/ }),
    ).toBeVisible();
  });

  it('announces who took over while it is collapsed', async () => {
    const { client, menu } = await open({ page: 'codebook' });
    fireEvent.click(menu.getByRole('button', { name: 'Collapse menu' }));
    const region = menu.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    act(() => client.setLease(following));
    expect(region).toBeInTheDocument();
    expect(region).toHaveTextContent(
      'Ana Ruiz Ortega is editing, so you can only view the draft.',
    );
  });

  it('is still collapsed when the protocol opens again', async () => {
    const client = createFakeClient({ protocol: fixtureProtocol() });
    const { menu, unmount } = await open({ client });
    fireEvent.click(menu.getByRole('button', { name: 'Collapse menu' }));
    unmount();
    const again = await open({ client });
    expect(
      again.menu.getByRole('button', { name: 'Expand menu' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('a request to edit', () => {
  it('that gets no answer is explained, and can be repeated', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: following,
    });
    vi.spyOn(client.lease, 'request').mockRejectedValue(new Error('offline'));
    await open({ client });
    const ask = editing().getByRole('button', { name: 'Ask to edit' });
    fireEvent.click(ask);
    const dialog = await screen.findByRole('dialog', {
      name: 'You cannot edit the draft now',
    });
    expect(dialog).toHaveTextContent('Fresco could not reach the server.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(ask).not.toHaveAttribute('aria-disabled', 'true');
  });
});

describe('a published version', () => {
  it('can only be read', async () => {
    const client = createFakeClient({
      protocol: cleanProtocol({ assetManifest: unusedImage }),
    });
    giveHistory(client, 'v2');
    const { menu } = await open({ source: 'v2', client });
    expect(menu.getByRole('button', { name: /^Version 2/ })).toHaveTextContent(
      'Read only',
    );
    expect(
      editing().getByRole('button', { name: 'Edit from this version' }),
    ).toBeVisible();
    expect(historyGroup()).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /issue/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('says why a version with an older schema has no preview', async () => {
    await open({ source: 'v1' });
    expect(actions().getByRole('button', { name: 'Preview' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      actions().getByRole('button', { name: 'Preview' }),
    ).toHaveAccessibleDescription(/schema 8/);
  });
});

describe('the lease', () => {
  it('starts with the page and ends with it', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: { status: 'free' },
    });
    pathname.current = '/dashboard/protocols/study/draft/stages';
    const view = renderInWorkspace(null, { client });
    await screen.findByRole('button', { name: 'Publish' });
    expect(client.lease.getSnapshot().status).toBe('editing');
    view.unmount();
    expect(client.lease.getSnapshot().status).toBe('free');
  });

  it.each(['overview', 'compare', 'summary', 'review'])(
    'is not taken by a person who opens the %s of the draft',
    async (page) => {
      const client = createFakeClient({
        protocol: fixtureProtocol(),
        lease: { status: 'free' },
      });
      const acquire = vi.spyOn(client.lease, 'acquire');
      await open({ client, page });
      expect(acquire).not.toHaveBeenCalled();
    },
  );

  it('is taken on the overview by the dialog that publishes', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: { status: 'free' },
    });
    pathname.current = '/dashboard/protocols/study/draft/overview';
    renderInWorkspace(null, { client, search: '?dialog=publish' });
    await screen.findByRole('complementary');
    expect(client.lease.getSnapshot().status).toBe('editing');
    expect(
      screen.queryByRole('button', { name: 'Start editing' }),
    ).not.toBeInTheDocument();
  });

  it('stays when the person goes from a page that they edited to the overview', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: { status: 'free' },
    });
    const release = vi.spyOn(client.lease, 'release');
    const { show } = await open({ client, page: 'codebook' });
    pathname.current = '/dashboard/protocols/study/draft/overview';
    show(null);
    expect(client.lease.getSnapshot().status).toBe('editing');
    expect(release).not.toHaveBeenCalled();
  });

  it('begins from the overview by opening the stages', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: { status: 'free' },
    });
    await open({ client, page: 'overview' });
    fireEvent.click(editing().getByRole('button', { name: 'Start editing' }));
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/draft/stages',
      ),
    );
  });

  it('is not taken by a person who reads a version', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: { status: 'free' },
    });
    await open({ source: 'v2', client });
    expect(client.lease.getSnapshot().status).toBe('free');
  });

  it('names the person who is editing, in full, to a follower', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: following,
    });
    giveHistory(client);
    const { menu } = await open({ client });
    expect(
      menu.getByText(
        'Ana Ruiz Ortega is editing, so you can only view the draft.',
      ),
    ).toBeVisible();
    expect(historyGroup()).not.toBeInTheDocument();
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();

    const ask = editing().getByRole('button', { name: 'Ask to edit' });
    ask.focus();
    fireEvent.click(ask);
    await waitFor(() => expect(ask).toHaveAttribute('aria-disabled', 'true'));
    expect(ask).toHaveFocus();
    expect(ask).toHaveAccessibleDescription(/You have asked Ana Ruiz Ortega/);
    expect(client.lease.getSnapshot()).toMatchObject({ requested: true });
  });

  it('gives the pages the draft that belongs to the new lease', async () => {
    const seen: (string | null)[] = [];
    const Reader = () => {
      const { readOnly, readOnlyReason } = useProtocol();
      seen.push(readOnly ? readOnlyReason : null);
      return null;
    };
    const { client } = await open({ children: <Reader /> });
    expect(seen.at(-1)).toBeNull();
    act(() => client.setLease(following));
    expect(seen.at(-1)).toBe(
      'Ana Ruiz Ortega is editing, so you can only view the draft.',
    );
  });
});

describe('undo', () => {
  it('steps through the protocol, and opens the page with the result', async () => {
    const client = createFakeClient({ protocol: fixtureProtocol() });
    const { history } = client.host('draft');
    const undo = vi.spyOn(history, 'undo').mockResolvedValue({
      applied: true,
      movedTo: { page: 'codebook' },
    });
    vi.spyOn(history.state, 'getSnapshot').mockReturnValue({
      canUndo: true,
      canRedo: false,
    });
    await open({ client });
    fireEvent.click(
      within(
        editing().getByRole('group', { name: 'History controls' }),
      ).getByRole('button', { name: 'Undo' }),
    );
    expect(undo).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/draft/codebook',
      ),
    );
    expect(
      await screen.findByText('A change to the codebook was undone.'),
    ).toBeInTheDocument();
    expect(steps.undo).not.toHaveBeenCalled();
  });

  it.each([
    {
      change: 'a stage',
      page: 'overview',
      movedTo: { page: 'stages', stageId: fixtureStageId('sociogram-1') },
      announced: `A change to the stage “${sociogramName}” was made again.`,
    },
    {
      change: 'a stage that is gone',
      page: 'overview',
      movedTo: { page: 'stages', stageId: 'gone' },
      announced: 'A change to the stages was made again.',
    },
    {
      change: 'the page that is open',
      page: 'details',
      movedTo: null,
      announced: 'A change to the details of the protocol was made again.',
    },
  ] as const)(
    'announces a change to $change',
    async ({ page, movedTo, announced }) => {
      const client = createFakeClient({ protocol: fixtureProtocol() });
      const { history } = client.host('draft');
      vi.spyOn(history, 'redo').mockResolvedValue({ applied: true, movedTo });
      vi.spyOn(history.state, 'getSnapshot').mockReturnValue({
        canUndo: false,
        canRedo: true,
      });
      await open({ client, page });
      fireEvent.click(editing().getByRole('button', { name: 'Redo' }));
      expect(await screen.findByText(announced)).toBeInTheDocument();
    },
  );

  it('steps through the open stage instead', async () => {
    const { client } = await open({
      page: `stages/${fixtureStageId('sociogram-1')}`,
      children: <OpenStage changed />,
    });
    const undo = vi.spyOn(client.host('draft').history, 'undo');
    fireEvent.click(editing().getByRole('button', { name: 'Undo' }));
    expect(steps.undo).toHaveBeenCalledOnce();
    expect(undo).not.toHaveBeenCalled();
  });
});

describe('an open stage', () => {
  it('offers no Undo until its editor has loaded', async () => {
    const client = createFakeClient({ protocol: fixtureProtocol() });
    const undo = vi.spyOn(giveHistory(client), 'undo');
    const { show } = await open({ client, page: stagePage });
    for (const name of ['Undo', 'Redo']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    expect(undo).not.toHaveBeenCalled();

    show(<OpenStage changed />);
    fireEvent.click(editing().getByRole('button', { name: 'Undo' }));
    expect(steps.undo).toHaveBeenCalledOnce();
  });

  const stagePage = `stages/${fixtureStageId('sociogram-1')}`;

  it('replaces Publish by the ways to leave it', async () => {
    const { show } = await open();
    expect(actions().getByRole('button', { name: 'Publish' })).toBeVisible();
    pathname.current = `/dashboard/protocols/study/draft/${stagePage}`;
    show(<OpenStage changed />);
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Publish' }),
      ).not.toBeInTheDocument(),
    );
    const leave = within(
      editing().getByRole('group', { name: 'Close the stage' }),
    );
    expect(
      leave.getByRole('button', { name: 'Finished Editing' }),
    ).toHaveAttribute('form', 'stage');
    fireEvent.click(leave.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('has Cancel and Finished Editing only when something changed', async () => {
    const { show } = await open({
      page: stagePage,
      children: <OpenStage changed={false} />,
    });
    const leave = editing().getByRole('button', { name: 'Return to Stages' });
    expect(leave).toBeVisible();
    for (const name of ['Cancel', 'Finished Editing']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
    act(() => leave.focus());
    show(<OpenStage changed />);
    expect(editing().getByRole('button', { name: 'Cancel' })).toBe(leave);
    expect(leave).toHaveFocus();
    expect(
      screen.getAllByRole('status').map((status) => status.textContent),
    ).toContain('Cancel');
    expect(
      editing().getByRole('button', { name: 'Finished Editing' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('keeps Finished Editing in place while the stage is being saved, and says why', async () => {
    const { show } = await open({
      page: stagePage,
      children: <OpenStage changed />,
    });
    const finish = editing().getByRole('button', { name: 'Finished Editing' });
    act(() => finish.focus());
    show(<OpenStage changed={false} pending />);
    expect(finish).toBeInTheDocument();
    expect(finish).toHaveFocus();
    expect(finish).toHaveAttribute('aria-disabled', 'true');
    expect(finish).toHaveAccessibleDescription('The stage is being saved.');
  });

  it('moves the focus to the heading of the page when the buttons go away', async () => {
    const pageWith = (isOpen: boolean) => (
      <>
        <h1 {...routeFocusTargetProps}>Stages</h1>
        {isOpen && <OpenStage changed />}
      </>
    );
    const { show } = await open({
      page: stagePage,
      children: pageWith(true),
    });
    editing().getByRole('button', { name: 'Finished Editing' }).focus();
    show(pageWith(false));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'Stages' }),
      ).toHaveFocus(),
    );
  });

  it('is marked in the list of stages', async () => {
    const { menu } = await open({ page: stagePage });
    const list = menu.getByRole('list', { name: 'Stages in this protocol' });
    const current = within(list)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAttribute(
      'href',
      `/dashboard/protocols/study/draft/${stagePage}`,
    );
    expect(menu.getByRole('link', { name: /^Stages/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });
});

describe('issues', () => {
  const change = async (
    client: ReturnType<typeof createFakeClient>,
    protocol: CurrentProtocol,
  ) => {
    const host = client.host('draft');
    const { revision } = host.protocol.getSnapshot();
    const { status } = await host.edit({
      type: 'replaceProtocol',
      base: revision,
      protocol,
    });
    expect(status).toBe('saved');
  };

  it('says that the number changed, but not the number at the start', async () => {
    const one = cleanProtocol({ assetManifest: unusedImage });
    const { client } = await open({
      client: createFakeClient({ protocol: one }),
    });
    expect(actions().getByRole('button', { name: '1 issue' })).toBeVisible();
    expect(screen.queryByText(/The draft now has/)).not.toBeInTheDocument();

    await act(() => change(client, { ...one, localization: twoLanguages }));
    expect(
      await screen.findByText(/^The draft now has \d+ issues\.$/),
    ).toBeInTheDocument();
    await act(() => change(client, one));
    expect(await screen.findByText('1 issue left.')).toBeInTheDocument();
    await act(() => change(client, cleanProtocol()));
    expect(
      await screen.findByText('The last issue is gone.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: /issue/ }),
      ).not.toBeInTheDocument(),
    );
  });

  it('has no button in a protocol without issues', async () => {
    await open({
      client: createFakeClient({ protocol: cleanProtocol() }),
    });
    expect(actions().getByRole('button', { name: 'Preview' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /issue/ }),
    ).not.toBeInTheDocument();
  });

  it('marks the section that has one', async () => {
    const { menu } = await open({
      client: createFakeClient({
        protocol: cleanProtocol({ assetManifest: unusedImage }),
      }),
    });
    expect(
      menu.getByRole('link', { name: /Resources.*Has an issue/ }),
    ).toBeVisible();
    expect(
      menu.getByRole('link', { name: /^Codebook/ }),
    ).not.toHaveAccessibleName(/Has an issue/);
  });

  it('leaves out an issue that was dismissed', async () => {
    await open({
      client: createFakeClient({
        protocol: cleanProtocol({
          assetManifest: unusedImage,
          localization: twoLanguages,
        }),
      }),
    });
    fireEvent.click(actions().getByRole('button', { name: '3 issues' }));
    const list = within(
      await screen.findByRole('dialog', { name: '3 issues' }),
    );
    for (const name of [
      'Dismiss the note that participants can’t choose a language',
      'Dismiss the note about missing translations',
    ]) {
      fireEvent.click(list.getByRole('button', { name }));
      await waitFor(() =>
        expect(list.queryByRole('button', { name })).not.toBeInTheDocument(),
      );
    }
    expect(
      await within(
        screen.getByRole('toolbar', { name: 'Protocol actions' }),
      ).findByRole('button', { name: '1 issue' }),
    ).toBeVisible();
  });

  it('opens the page of an issue after the question about unsaved work', async () => {
    const { client } = await open({
      client: createFakeClient({
        protocol: cleanProtocol({ assetManifest: unusedImage }),
      }),
    });
    act(() => client.setSaves({ failed: true, retry: vi.fn() }));
    fireEvent.click(actions().getByRole('button', { name: '1 issue' }));
    const list = await screen.findByRole('dialog', { name: '1 issue' });
    fireEvent.click(
      within(list).getByRole('link', { name: 'Go to the Resource Library' }),
    );
    const question = await screen.findByRole('dialog', {
      name: 'Your last change is not saved',
    });
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(
      within(question).getByRole('button', { name: 'Leave without saving' }),
    );
    await waitFor(() =>
      expect(router.replace.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/draft/resources',
      ),
    );
  });
});

describe('two people', () => {
  const asked: LeaseView = {
    status: 'editing',
    request: { person: ana, requestedAt: '2026-12-25T10:00:00.000Z' },
  };
  const card = () =>
    screen.findByRole('alertdialog', {
      name: 'Ana Ruiz Ortega would like to edit',
    });

  it('shows a request without taking the focus from a text field', async () => {
    const { client } = await open({ children: <input aria-label="Notes" /> });
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    act(() => client.setLease(asked));
    const request = within(await card());
    expect(
      request.getByRole('button', { name: 'Save and hand over' }),
    ).toBeVisible();
    expect(request.getByRole('button', { name: 'Keep editing' })).toBeVisible();
    expect(notes).toHaveFocus();
    expect((await card()).closest('[aria-live="assertive"]')).not.toBeNull();
  });

  it('gives the focus back when the request is answered', async () => {
    const { client } = await open({ children: <input aria-label="Notes" /> });
    const notes = screen.getByRole('textbox', { name: 'Notes' });
    notes.focus();
    act(() => client.setLease(asked));
    const keep = within(await card()).getByRole('button', {
      name: 'Keep editing',
    });
    act(() => keep.focus());
    fireEvent.click(keep);
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
    expect(client.lease.getSnapshot()).toEqual({
      status: 'editing',
      request: null,
    });
    expect(notes).toHaveFocus();
  });

  it('hands over only after the last change is saved', async () => {
    const { client } = await open();
    let settle: (saved: boolean) => void = () => undefined;
    vi.spyOn(client.saves, 'settled').mockImplementation(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    act(() => client.setLease(asked));
    const handOver = within(await card()).getByRole('button', {
      name: 'Save and hand over',
    });
    fireEvent.click(handOver);
    await waitFor(() =>
      expect(handOver).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(client.lease.getSnapshot().status).toBe('editing');

    await act(async () => settle(false));
    expect(
      await screen.findByText(/Your last change could not be saved/),
    ).toBeVisible();
    expect(client.lease.getSnapshot().status).toBe('editing');

    fireEvent.click(handOver);
    await act(async () => settle(true));
    await waitFor(() =>
      expect(client.lease.getSnapshot()).toMatchObject({
        status: 'following',
        editor: ana,
      }),
    );
  });

  it('does not hand over a stage that cannot be saved', async () => {
    save.mockResolvedValueOnce(false);
    const { client } = await open({
      page: `stages/${fixtureStageId('sociogram-1')}`,
      children: <OpenStage changed />,
    });
    act(() => client.setLease(asked));
    fireEvent.click(
      within(await card()).getByRole('button', { name: 'Save and hand over' }),
    );
    expect(
      await screen.findByText(/This stage could not be saved/),
    ).toBeVisible();
    expect(client.lease.getSnapshot().status).toBe('editing');
  });

  it('still undoes with the keyboard while a request waits', async () => {
    const { client } = await open({
      page: `stages/${fixtureStageId('sociogram-1')}`,
      children: <OpenStage changed />,
    });
    act(() => client.setLease(asked));
    await card();
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    expect(steps.undo).toHaveBeenCalledOnce();
  });

  it('shows a follower which stage is open and when it was saved', async () => {
    const { menu } = await open({
      client: createFakeClient({
        protocol: fixtureProtocol(),
        lease: {
          ...following,
          openStageId: fixtureStageId('sociogram-1'),
          savedAt: new Date().toISOString(),
        },
      }),
    });
    expect(
      menu.getByText(`The stage “${sociogramName}” is open.`),
    ).toBeVisible();
    expect(menu.getByText(/^Last saved:/)).toBeVisible();
    expect(
      actions().getByRole('button', { name: 'Preview' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('lets a follower start when the editor is idle', async () => {
    const { client } = await open({
      client: createFakeClient({
        protocol: fixtureProtocol(),
        lease: following,
      }),
    });
    expect(
      screen.queryByRole('button', { name: 'Start editing' }),
    ).not.toBeInTheDocument();
    act(() => client.setLease({ ...following, canStartNow: true }));
    fireEvent.click(editing().getByRole('button', { name: 'Start editing' }));
    await waitFor(() =>
      expect(client.lease.getSnapshot().status).toBe('editing'),
    );
  });

  it('continues here when the same person is editing in another tab', async () => {
    const { client, menu } = await open({
      client: createFakeClient({
        protocol: fixtureProtocol(),
        lease: { ...following, tab: 'own-other-tab' },
      }),
    });
    expect(menu.getByText(/You are editing in another tab/)).toBeVisible();
    fireEvent.click(
      editing().getByRole('button', { name: 'Edit here instead' }),
    );
    await waitFor(() =>
      expect(client.lease.getSnapshot().status).toBe('editing'),
    );
  });

  it('offers a copy when somebody deletes the protocol', async () => {
    const { client } = await open({ children: <p>The page</p> });
    act(() => client.setSaves({ failed: true, retry: vi.fn() }));
    act(() => client.setLease({ status: 'deleted' }));
    expect(
      await screen.findByRole('heading', { name: 'This protocol was deleted' }),
    ).toBeVisible();
    expect(screen.queryByText('The page')).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download a copy' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('link', { name: 'All protocols' }));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith('/dashboard/protocols'),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('a draft that somebody discards while no other draft remains', () => {
  const seeDiscarded = async () => {
    const { client } = await open({ children: <p>The page</p> });
    act(() => client.setSaves({ failed: true, retry: vi.fn() }));
    act(() => client.setLease({ status: 'discarded' }));
    expect(
      await screen.findByRole('heading', { name: 'The draft was discarded' }),
    ).toBeVisible();
  };

  it('offers a copy, and says that the protocol still exists', async () => {
    await seeDiscarded();
    expect(screen.getByRole('link', { name: 'All protocols' })).toHaveAttribute(
      'href',
      '/dashboard/protocols',
    );
    expect(
      screen.getByText(/The published versions of the protocol stay/),
    ).toBeVisible();
    expect(screen.queryByText(/was deleted/)).not.toBeInTheDocument();
    expect(screen.queryByText('The page')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download a copy' }),
    ).toBeVisible();
  });

  it('leads to the protocol without a question about the lost change', async () => {
    await seeDiscarded();
    const link = screen.getByRole('link', { name: 'Open the protocol' });
    expect(link).toHaveAttribute(
      'href',
      `/dashboard/protocols/${studySummary.lineageId}`,
    );
    // The browser loads the page: the router can show this one again.
    let isLeftToBrowser = false;
    window.addEventListener(
      'click',
      (event) => {
        isLeftToBrowser = !event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );
    fireEvent.click(link);
    expect(isLeftToBrowser).toBe(true);
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('saving', () => {
  it('shows a change that was not saved, and saves it again', async () => {
    const retry = vi.fn();
    const { client } = await open();
    act(() => client.setSaves('saving'));
    expect(bottomBar().getByText('Saving…')).toBeVisible();
    act(() => client.setSaves({ failed: true, retry }));
    expect(bottomBar().getByText('Not saved')).toBeVisible();
    fireEvent.click(bottomBar().getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('asks before a page is left with a change that was not saved', async () => {
    const retry = vi.fn();
    const { client, menu } = await open();
    act(() => client.setSaves({ failed: true, retry }));
    fireEvent.click(menu.getByRole('link', { name: /^Codebook/ }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Your last change is not saved',
    });
    expect(router.push).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(retry).toHaveBeenCalledOnce());
    fireEvent.click(
      within(
        await screen.findByRole('dialog', {
          name: 'Your last change is not saved',
        }),
      ).getByRole('button', { name: 'Leave without saving' }),
    );
    // The guard's own copy of the page gives its place to the next page.
    await waitFor(() => expect(router.replace).toHaveBeenCalledOnce());
  });

  it('waits for a change that is being saved', async () => {
    const { client, menu } = await open();
    let settle: (saved: boolean) => void = () => undefined;
    vi.spyOn(client.saves, 'settled').mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    act(() => client.setSaves('saving'));
    fireEvent.click(menu.getByRole('link', { name: /^Codebook/ }));
    await act(async () => Promise.resolve());
    expect(router.push).not.toHaveBeenCalled();
    act(() => settle(true));
    await waitFor(() => expect(router.push).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('a change that is lost while the page is left', () => {
  it('keeps the person on the page when it is lost while it is being saved', async () => {
    const { client, menu } = await open();
    const settled = vi.spyOn(client.saves, 'settled').mockResolvedValue(false);
    act(() => client.setSaves('saving'));
    fireEvent.click(menu.getByRole('link', { name: /^Codebook/ }));
    act(() => client.setSaves('saved'));
    await waitFor(() => expect(settled).toHaveBeenCalled());
    await act(async () => Promise.resolve());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('keeps the person on the page when it is lost while the dialog is open', async () => {
    const { client, menu } = await open();
    act(() => client.setSaves({ failed: true, retry: vi.fn() }));
    fireEvent.click(menu.getByRole('link', { name: /^Codebook/ }));
    const dialog = await screen.findByRole('dialog');
    act(() => client.setSaves('saved'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('preview', () => {
  it('opens at the first stage with the settings', async () => {
    const { client } = await open();
    const { preview } = client.host('draft');
    const openPreview = vi.spyOn(preview, 'open');
    fireEvent.click(
      actions().getByRole('button', { name: 'Preview settings' }),
    );
    fireEvent.click(
      await screen.findByRole('switch', { name: 'Respect skip logic' }),
    );
    fireEvent.click(actions().getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(openPreview).toHaveBeenCalledOnce());
    expect(openPreview.mock.calls[0]?.[0]).toMatchObject({
      startStage: 0,
      respectSkipLogic: false,
    });
  });

  it('keeps the focus on the button while it opens', async () => {
    const { client } = await open();
    let opened: () => void = () => undefined;
    vi.spyOn(client.host('draft').preview, 'open').mockReturnValue(
      new Promise((resolve) => {
        opened = () => resolve({ kind: 'delivered' });
      }),
    );
    const button = actions().getByRole('button', { name: 'Preview' });
    button.focus();
    fireEvent.click(button);
    await waitFor(() =>
      expect(button).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(button).toHaveFocus();
    act(() => opened());
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'));
    expect(button).toHaveFocus();
  });

  it('says how to continue when the browser blocked the window', async () => {
    const { client } = await open();
    vi.spyOn(client.host('draft').preview, 'open').mockResolvedValue({
      kind: 'popup-blocked',
    });
    fireEvent.click(actions().getByRole('button', { name: 'Preview' }));
    expect(
      await screen.findByRole('dialog', {
        name: 'Preview popup blocked',
      }),
    ).toBeVisible();
  });

  it('shows no raw error when the window could not be opened', async () => {
    const { client } = await open();
    vi.spyOn(client.host('draft').preview, 'open').mockRejectedValue(
      new Error('postMessage could not be cloned'),
    );
    fireEvent.click(actions().getByRole('button', { name: 'Preview' }));
    expect(
      await screen.findByRole('dialog', { name: 'Preview Failed' }),
    ).toHaveTextContent('Failed to open preview');
  });
});
