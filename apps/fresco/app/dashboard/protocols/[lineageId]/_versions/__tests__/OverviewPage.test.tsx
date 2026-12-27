import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  LeaseView,
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { reviewedProtocol } from '../../_pages/__tests__/fixtures';
import { renderInWorkspace } from '../../_shell/__tests__/renderInWorkspace';
import { following, studySummary } from '../../_shell/__tests__/summaries';
import OverviewPage from '../OverviewPage';

const { router, download } = vi.hoisted(() => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  },
  download: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/draft/overview',
  useRouter: () => router,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));
vi.mock(
  import('~/lib/protocol-editing/downloadProtocol'),
  async (original) => ({
    ...(await original()),
    downloadProtocol: download,
  }),
);

const participants = [
  { id: 'p1', identifier: 'P-001', label: null },
  { id: 'p2', identifier: 'P 002', label: 'Second' },
];

const open = ({
  summary = studySummary,
  source = 'draft' as SourceId,
  allowsAnonymous = true,
  protocol = fixtureProtocol(),
  lease = undefined as LeaseView | undefined,
} = {}) => {
  const client = createFakeClient({ protocol, lease });
  const onSearch = vi.fn<(search: string) => void>();
  const page = (
    <OverviewPage
      participants={participants}
      allowsAnonymous={allowsAnonymous}
    />
  );
  const { show, unmount } = renderInWorkspace(page, {
    client,
    summary,
    source,
    onSearch,
  });
  return {
    client,
    onSearch,
    leave: unmount,
    update: (next: ProtocolSummary) => show(page, next),
  };
};

const rowOf = (name: string) => {
  const list = screen
    .getAllByRole('listitem')
    .find(
      (item) =>
        item.closest('main') !== null &&
        within(item).queryByRole('button', { name: `Actions: ${name}` }),
    );
  if (!list) throw new Error(`There is no row for ${name}`);
  return within(list);
};

const choose = async (row: string, item: string) => {
  fireEvent.click(rowOf(row).getByRole('button', { name: `Actions: ${row}` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};

const pushed = async (path: string) => {
  await waitFor(() => expect(router.push).toHaveBeenCalled());
  expect(router.push.mock.calls.at(-1)?.[0]).toBe(path);
};

const dismissLostNames = async () => {
  const notice = await screen.findByRole('dialog', {
    name: 'The names of the resources could not be recovered',
  });
  expect(router.push).not.toHaveBeenCalled();
  fireEvent.click(within(notice).getByRole('button', { name: 'OK' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  download.mockResolvedValue({ status: 'downloaded' });
});

describe('the overview of a protocol', () => {
  it('shows the interviews of each version', () => {
    const [live, second, first] = studySummary.versions;
    if (!live || !second || !first) throw new Error('A version is missing');
    open({
      summary: {
        ...studySummary,
        versions: [
          live,
          {
            ...second,
            interviews: {
              total: 20,
              completed: 20,
              inProgress: 0,
              notExported: 0,
            },
          },
          first,
        ],
      },
    });
    expect(rowOf('Version 3').getByText('9 interviews')).toBeVisible();
    expect(rowOf('Version 3').getByText('2 in progress')).toBeVisible();
    expect(rowOf('Version 3').getByText('Live')).toBeVisible();
    expect(rowOf('Version 2').getByText('20 interviews')).toBeVisible();
    expect(rowOf('Version 2').getByText('All completed')).toBeVisible();
    expect(rowOf('Version 2').getByText('Earlier version')).toBeVisible();
  });

  it('reads the draft again when it opens', async () => {
    open();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  const withDraft = (
    changes: Partial<NonNullable<ProtocolSummary['draft']>>,
  ) => {
    const { draft } = studySummary;
    if (draft === null) throw new Error('The draft is missing');
    return { ...studySummary, draft: { ...draft, ...changes } };
  };

  it.each([
    ['the live version', 3],
    ['an earlier version', 2],
  ])(
    'leads from a draft that is the same as %s to the live version',
    async (_, basedOnVersion) => {
      open({
        summary: withDraft({ changedSincePublish: 0, basedOnVersion }),
        lease: { status: 'free' },
      });
      await waitFor(() =>
        expect(router.replace).toHaveBeenCalledExactlyOnceWith(
          '/dashboard/protocols/study/v3/overview',
        ),
      );
    },
  );

  it.each([
    ['has changes', withDraft({}), { status: 'free' }],
    ['is edited', withDraft({ changedSincePublish: 0 }), undefined],
    [
      'was never published',
      {
        ...withDraft({ changedSincePublish: 0, basedOnVersion: null }),
        live: null,
      },
      { status: 'free' },
    ],
  ] as const)('stays at a draft that %s', async (_, summary, lease) => {
    open({ summary, lease });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('has nothing to discard in a draft from an earlier version without changes', () => {
    open({ summary: withDraft({ changedSincePublish: 0, basedOnVersion: 2 }) });
    expect(
      screen.getByRole('button', { name: 'Discard draft' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('opens the dialog that publishes the draft from Review changes', async () => {
    const { onSearch } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
    await waitFor(() =>
      expect(onSearch).toHaveBeenCalledWith('?dialog=publish'),
    );
  });

  it('opens the draft first when Review changes is used on a version', async () => {
    open({ source: 'v2' });
    fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
    await pushed('/dashboard/protocols/study/draft/overview?dialog=publish');
  });

  it('downloads the draft and each version', () => {
    open();
    fireEvent.click(
      screen.getByRole('button', { name: 'Download: Draft of version 4' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Download: Version 1' }),
    );
    expect(download.mock.calls).toEqual([
      ['/api/protocol-drafts/study/file', 'Transnational Networks'],
      ['/api/protocol-versions/row-1/file', 'Transnational Networks'],
    ]);
  });

  it('names the files that a download needs', async () => {
    download.mockResolvedValue({
      status: 'missingFiles',
      names: ['map.png', 'roster.csv'],
    });
    open();
    fireEvent.click(
      screen.getByRole('button', { name: 'Download: Version 3' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'The protocol was not downloaded',
      }),
    );
    expect(dialog.getByText('map.png')).toBeVisible();
    expect(dialog.getByText('roster.csv')).toBeVisible();
  });

  it('says what stops a download, in the words of the Issues panel', async () => {
    download.mockResolvedValue({
      status: 'refused',
      refusals: [
        { kind: 'fallbackLanguage', locale: 'sw' },
        { kind: 'labelCollisions' },
      ],
    });
    open();
    fireEvent.click(
      screen.getByRole('button', { name: 'Download: Version 3' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'The protocol was not downloaded',
      }),
    );
    expect(
      dialog.getByText(/no built-in wording in Swahili.*fallback language/),
    ).toBeVisible();
    expect(dialog.getByText(/have the same label/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'OK' })).toHaveFocus();
  });

  it('asks before a version is used, names it and speaks of existing interviews', async () => {
    const { client } = open();
    const makeLive = vi.spyOn(client.versions, 'makeLive');
    await choose('Version 2', 'Use for new interviews');
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Use version 2 for new interviews?',
      }),
    );
    expect(dialog.getByText(/Existing interviews do not change/)).toBeVisible();
    expect(makeLive).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Use version 2' }));
    await waitFor(() => expect(makeLive).toHaveBeenCalledWith('row-2'));
  });

  it('keeps the question open with the reason when a version cannot be used', async () => {
    const { client } = open();
    vi.spyOn(client.versions, 'makeLive').mockResolvedValue({
      data: null,
      error: 'The server gave no answer.',
    });
    await choose('Version 2', 'Use for new interviews');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Use version 2' }),
    );
    expect(await screen.findByText('The server gave no answer.')).toBeVisible();
  });

  it('offers only what a version allows', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Actions: Version 3' }));
    const live = await screen.findByRole('menu');
    expect(
      within(live)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Open the stages',
      'Compare with the draft',
      'Edit from this version',
    ]);
    fireEvent.keyDown(live, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Actions: Version 1' }));
    expect(
      within(await screen.findByRole('menu'))
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Open the stages',
      'Compare with the draft',
      'Use for new interviews',
    ]);
  });

  it('opens the upgrade of an older version when there is no draft', async () => {
    open({ summary: { ...studySummary, draft: null }, source: 'v3' });
    await choose('Version 1', 'Edit from this version');
    await pushed('/dashboard/protocols/study/v1/stages?dialog=upgrade');
  });

  it('asks before it replaces a draft with changes', async () => {
    const { client } = open();
    const editFrom = vi
      .spyOn(client.versions, 'editFrom')
      .mockResolvedValueOnce({ data: { status: 'hasChanges' }, error: null })
      .mockResolvedValueOnce({
        data: { status: 'open', namesLost: true },
        error: null,
      });
    await choose('Version 2', 'Edit from this version');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Keep a copy and continue' }),
    );
    await dismissLostNames();
    await pushed('/dashboard/protocols/study/draft/stages');
    expect(editFrom.mock.calls).toEqual([
      [{ rowId: 'row-2', replaceChanges: false }],
      [{ rowId: 'row-2', replaceChanges: true }],
    ]);
  });

  it('shows that the draft is being made, and stays where the person went meanwhile', async () => {
    const { client, leave } = open();
    let answer = () => {};
    vi.spyOn(client.versions, 'editFrom').mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({ data: { status: 'open' }, error: null });
      }),
    );
    await choose('Version 2', 'Edit from this version');
    const actions = rowOf('Version 2').getByRole('button', {
      name: 'Actions: Version 2',
      hidden: true,
    });
    await waitFor(() => expect(actions).toHaveAttribute('aria-busy', 'true'));

    leave();
    await act(async () => answer());
    expect(router.push).not.toHaveBeenCalled();
  });

  it('compares the draft with the live version', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Compare versions' }));
    await pushed('/dashboard/protocols/study/draft/compare?with=v3');
  });

  it.each(['draft', 'v3'] as const)(
    'leads to the review of %s when the protocol allows reviews',
    (source) => {
      open({ source, protocol: reviewedProtocol });
      expect(
        screen.getByRole('link', { name: 'Review protocol' }),
      ).toHaveAttribute('href', `/dashboard/protocols/study/${source}/review`);
    },
  );

  it('does not mention reviews when the protocol does not allow them', () => {
    open();
    expect(
      screen.queryByRole('link', { name: 'Review protocol' }),
    ).not.toBeInTheDocument();
  });

  it('asks before it discards the draft', async () => {
    const { client } = open();
    const discard = vi.spyOn(client.versions, 'discard');
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Discard the draft?' }),
    );
    expect(
      dialog.getByText(/All unpublished changes are removed/),
    ).toBeVisible();
    expect(discard).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Discard draft' }));
    await waitFor(() => expect(discard).toHaveBeenCalledOnce());
  });

  it('makes the person the editor only when they confirm that the draft is discarded', async () => {
    const { client } = open({ lease: { status: 'free' } });
    const discard = vi.spyOn(client.versions, 'discard');
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Discard the draft?' }),
    );
    expect(client.lease.getSnapshot().status).toBe('free');
    fireEvent.click(dialog.getByRole('button', { name: 'Discard draft' }));
    await waitFor(() => expect(discard).toHaveBeenCalledOnce());
    expect(client.lease.getSnapshot().status).toBe('editing');
    await pushed('/dashboard/protocols/study/v3/overview');
  });

  it('leaves the protocol when discarding the draft deletes it', async () => {
    const { client } = open({
      summary: { ...studySummary, live: null, versions: [], versionCount: 0 },
    });
    vi.spyOn(client.versions, 'discard').mockResolvedValue({
      data: 'deleted',
      error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Delete protocol' }),
    );
    await pushed('/dashboard/protocols');
  });

  it('says why the draft cannot be discarded by a person who only follows', async () => {
    const { client } = open();
    client.setLease(following);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Discard draft' }),
      ).toHaveAccessibleDescription(/Ana Ruiz Ortega is editing/),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says that names are lost before it opens the copy', async () => {
    const { client } = open();
    vi.spyOn(client.versions, 'duplicate').mockResolvedValue({
      data: { lineageId: 'copy', namesLost: true },
      error: null,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    await dismissLostNames();
    await pushed('/dashboard/protocols/copy/draft/overview');
  });

  it('opens the copy of the protocol', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    await pushed('/dashboard/protocols/copy/draft/overview');
  });
});

describe('the links for participants', () => {
  const link = `${window.location.origin}/onboard/study`;

  it('stay the same when a version is published', () => {
    const { update } = open();
    expect(screen.getByText(link)).toBeVisible();
    const [live] = studySummary.versions;
    if (!live) throw new Error('There is no live version');
    const next = { ...live, rowId: 'row-4', versionNumber: 4 };
    update({
      ...studySummary,
      live: next,
      versions: [
        next,
        ...studySummary.versions.map((version) => ({
          ...version,
          isLive: false,
        })),
      ],
    });
    expect(rowOf('Version 4').getByText('Live')).toBeVisible();
    expect(screen.getByText(link)).toBeVisible();
  });

  it('are saved for the participants who are chosen', async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (blob: Blob) => {
          blobs.push(blob);
          return 'blob:links';
        },
        revokeObjectURL: () => undefined,
      }),
    );
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Create links' }));
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Links for individual participants',
      }),
    );
    expect(
      dialog.getByRole('button', { name: 'Download links' }),
    ).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(dialog.getByRole('combobox', { name: /Participants/ }));
    fireEvent.click(await screen.findByRole('option', { name: /P 002/ }));
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Download 1 link',
        hidden: true,
      }),
    );
    const text = await blobs[0]?.text();
    expect(text).toContain(`${link}/?participantIdentifier=P%20002`);
    expect(text).not.toContain('P-001');
  });

  it('cannot be copied while anonymous participation is off', () => {
    open({ allowsAnonymous: false });
    expect(
      screen.getByRole('button', { name: 'Copy link' }),
    ).toHaveAccessibleDescription(
      'Anonymous participation is turned off in the settings.',
    );
  });
});
