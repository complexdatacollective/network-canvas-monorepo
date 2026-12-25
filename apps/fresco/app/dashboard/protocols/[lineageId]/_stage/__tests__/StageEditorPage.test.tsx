import { Toast } from '@base-ui/react/toast';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Activity, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '@codaco/protocol-builder/testing/memoryEditorHost';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { LeaseView, SourceId } from '~/lib/protocol-editing/viewModels';

import { ana, studySummary } from '../../_shell/__tests__/summaries';
import ProtocolWorkspace from '../../_shell/ProtocolWorkspace';
import StageEditorPage, { type StageAddress } from '../StageEditorPage';

const { pathname, router } = vi.hoisted(() => ({
  pathname: { current: '' },
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
    bfcacheId: 'entry',
  },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => router,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));

const following: LeaseView = {
  status: 'following',
  editor: ana,
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};
const stageId = fixtureStageId('information-1');
const savedName =
  fixtureProtocol().stages.find(({ id }) => id === stageId)?.label ?? '';

const open = (
  address: StageAddress,
  {
    source = 'draft',
    client = createFakeClient({ protocol: fixtureProtocol() }),
  }: { source?: SourceId; client?: ReturnType<typeof createFakeClient> } = {},
) => {
  const page = 'stageId' in address ? address.stageId : 'new';
  pathname.current = `/dashboard/protocols/study/${source}/stages/${page}`;
  const Page = () => {
    const [shown] = useState(address);
    return <StageEditorPage address={shown} />;
  };
  const shownPage = (mode: 'visible' | 'hidden') => (
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        requested: ['en'],
        userId: 'user',
      }}
      messages={{}}
    >
      <Toast.Provider>
        <TooltipProvider>
          <LeaveGuardProvider>
            <ProtocolWorkspace
              summary={studySummary}
              source={source}
              client={client}
            >
              <Activity mode={mode}>
                <Page />
              </Activity>
            </ProtocolWorkspace>
          </LeaveGuardProvider>
        </TooltipProvider>
      </Toast.Provider>
    </FrescoI18nProvider>
  );
  const view = render(shownPage('visible'));
  // Next hides a page that was left, and shows it again with its state.
  return {
    ...client,
    hidePage: () => view.rerender(shownPage('hidden')),
    showPage: () => view.rerender(shownPage('visible')),
  };
};

const renameStage = async (host: MemoryEditorHost, label: string) => {
  const { protocol, revision } = host.protocol.getSnapshot();
  const { status } = await host.edit({
    type: 'replaceProtocol',
    base: revision,
    protocol: {
      ...protocol,
      stages: protocol.stages.map((stage) =>
        stage.id === stageId ? { ...stage, label } : stage,
      ),
    },
  });
  expect(status).toBe('saved');
};

const nameField = () =>
  screen.findByRole('textbox', { name: 'Stage name' }, { timeout: 10_000 });
const destinations = () =>
  [...router.push.mock.calls, ...router.replace.mock.calls].map(([to]) =>
    String(to),
  );

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});

describe('an open stage', () => {
  it('has the name of the stage as its heading, without a number', async () => {
    open({ stageId });
    expect(await nameField()).toHaveValue(savedName);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      savedName,
    );
    expect(screen.getByRole('main')).not.toHaveTextContent(/\d+ of \d+/);
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'target',
      '_blank',
    );
  });

  it('leads to its sections', async () => {
    open({ stageId });
    await nameField();
    const sections = screen.getByRole('navigation', { name: 'Stage sections' });
    expect(within(sections).getAllByRole('button').length).toBeGreaterThan(1);
  });

  it('opens at its skip logic when the address says so', async () => {
    window.history.replaceState(null, '', '#skip-logic');
    try {
      open({ stageId });
      await nameField();
      await waitFor(() =>
        expect(
          screen.getByRole('region', { name: 'Skip logic' }),
        ).toContainElement(
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null,
        ),
      );
    } finally {
      window.history.replaceState(null, '', '#');
    }
  });

  it('saves once with Finished Editing, and returns to the stages', async () => {
    const client = open({ stageId });
    const finish = await screen.findByRole('button', {
      name: 'Finished Editing',
    });
    expect(finish).toHaveAttribute('aria-disabled', 'true');
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    await waitFor(() => expect(finish).not.toHaveAttribute('aria-disabled'));

    const revisions = new Set([
      client.host('draft').protocol.getSnapshot().revision,
    ]);
    client
      .host('draft')
      .protocol.subscribe(() =>
        revisions.add(client.host('draft').protocol.getSnapshot().revision),
      );
    fireEvent.click(finish);
    await waitFor(
      () =>
        expect(destinations()).toEqual([
          `/dashboard/protocols/study/draft/stages?stage=${encodeURIComponent(stageId)}`,
        ]),
      { timeout: 5000 },
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(revisions.size).toBe(2);
    expect(
      client
        .host('draft')
        .protocol.getSnapshot()
        .protocol.stages.find(({ id }) => id === stageId)?.label,
    ).toBe('Welcome back');
  });

  it('closes without a question when nothing changed', async () => {
    open({ stageId });
    await nameField();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(destinations()).toHaveLength(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the saved values when it is opened again after Cancel', async () => {
    const client = open({ stageId });
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Discard changes and leave' }),
    );
    await waitFor(() => expect(destinations()).toHaveLength(1));

    client.hidePage();
    await act(() => renameStage(client.host('draft'), 'Saved since'));
    client.showPage();
    await waitFor(async () =>
      expect(await nameField()).toHaveValue('Saved since'),
    );
    expect(
      screen.getByRole('button', { name: 'Finished Editing' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('asks before changes are lost', async () => {
    open({ stageId });
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved stage changes?',
    });
    expect(destinations()).toEqual([]);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Keep editing' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(await nameField()).toHaveValue('Welcome back');
    expect(destinations()).toEqual([]);
  });

  it('undoes a change with the keyboard, but not from a text field', async () => {
    open({ stageId });
    const name = await nameField();
    fireEvent.keyDown(name, { key: '!' });
    fireEvent.change(name, { target: { value: `${savedName}!` } });
    await waitFor(() =>
      expect(
        within(
          screen.getByRole('toolbar', { name: 'Undo and redo' }),
        ).getByRole('button', { name: 'Undo' }),
      ).not.toHaveAttribute('aria-disabled', 'true'),
    );
    fireEvent.keyDown(name, { key: 'z', metaKey: true });
    expect(name).toHaveValue(`${savedName}!`);
    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    await waitFor(() => expect(name).toHaveValue(savedName));
  });
});

describe('the preview of an open stage', () => {
  const preview = async () =>
    fireEvent.click(
      await screen.findByRole('button', { name: 'Preview this stage' }),
    );

  it('starts at the stage, with the changes that are not saved', async () => {
    const client = open({ stageId });
    const openPreview = vi.spyOn(client.host('draft').preview, 'open');
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    await preview();
    await waitFor(() => expect(openPreview).toHaveBeenCalledOnce());
    const shown = openPreview.mock.calls[0]?.[0];
    expect(shown?.protocol.stages[shown.startStage]).toMatchObject({
      id: stageId,
      label: 'Welcome back',
    });
  });

  it('is refused while the stage has a problem', async () => {
    const client = open({ stageId });
    const openPreview = vi.spyOn(client.host('draft').preview, 'open');
    fireEvent.change(await nameField(), { target: { value: '' } });
    await preview();
    expect(
      await screen.findByRole('dialog', {
        name: 'The preview could not be opened',
      }),
    ).toHaveTextContent('This stage has problems.');
    expect(openPreview).not.toHaveBeenCalled();
  });
});

describe('a stage that cannot be edited', () => {
  it('can be read and closed', async () => {
    open(
      { stageId },
      {
        client: createFakeClient({
          protocol: fixtureProtocol(),
          lease: following,
        }),
      },
    );
    await nameField();
    expect(
      await screen.findByRole('button', { name: 'Close the stage' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Finished Editing' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('toolbar', { name: 'Undo and redo' }),
    ).not.toBeInTheDocument();
  });

  it('shows what the other person saves in it', async () => {
    const theirs = createMemoryEditorHost({ protocol: fixtureProtocol() });
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      lease: following,
    });
    open({ stageId }, { client: { ...client, host: () => theirs } });
    expect(await nameField()).toHaveValue(savedName);
    await act(() => renameStage(theirs, 'Changed'));
    await waitFor(async () => expect(await nameField()).toHaveValue('Changed'));
  });

  it('keeps what was typed when another person takes over', async () => {
    const client = open({ stageId });
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Finished Editing' }),
      ).not.toHaveAttribute('aria-disabled'),
    );
    act(() => client.setLease(following));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Finished Editing' }),
      ).not.toBeInTheDocument(),
    );
    expect(await nameField()).toHaveValue('Welcome back');
    expect(await nameField()).toBeDisabled();
  });

  it('keeps a dialog with changes when another person takes over', async () => {
    const client = open({ stageId: fixtureStageId('sociogram-1') });
    await nameField();
    fireEvent.click(await screen.findByRole('button', { name: 'Create new' }));
    const dialog = await screen.findByRole('dialog');
    const typeName = await within(dialog).findByRole('textbox', {
      name: /name/i,
    });
    fireEvent.change(typeName, { target: { value: 'Clinic' } });
    act(() => client.setLease(following));
    expect(
      await screen.findByText(/Ana Ruiz Ortega is editing this stage/),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(typeName).toBeInTheDocument();
    expect(typeName).toHaveValue('Clinic');
  });

  it('keeps a changed prompt when another person takes over, and saves it later', async () => {
    const client = open({ stageId: fixtureStageId('sociogram-1') });
    await nameField();
    const [edit] = await screen.findAllByRole('button', {
      name: 'Edit prompt',
    });
    if (edit === undefined) throw new Error('The stage has no prompt');
    fireEvent.click(edit);
    const dialog = await screen.findByRole('dialog');
    const [option] = await within(dialog).findAllByRole('switch');
    if (option === undefined) throw new Error('The prompt has no option');
    const changed = String(option.getAttribute('aria-checked') !== 'true');
    fireEvent.click(option);
    await waitFor(() =>
      expect(option).toHaveAttribute('aria-checked', changed),
    );

    act(() => client.setLease(following));
    const save = within(dialog).getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'true'));
    expect(save).toHaveAccessibleDescription(/Ana Ruiz Ortega is editing it/);
    expect(option).toBeInTheDocument();
    expect(option).toHaveAttribute('aria-checked', changed);

    act(() => client.setLease({ status: 'editing', request: null }));
    await waitFor(() => expect(save).not.toHaveAttribute('aria-disabled'));
    expect(option).toHaveAttribute('aria-checked', changed);
    fireEvent.click(save);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Finished Editing' }),
      ).not.toHaveAttribute('aria-disabled'),
    );
  });

  it('says why a stage of an older version is not shown', async () => {
    open({ stageId }, { source: 'v1' });
    expect(
      await screen.findByRole('heading', {
        name: 'This stage cannot be shown',
      }),
    ).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByText(/uses schema 8/),
    ).toBeVisible();
  });

  it('says that a deleted stage does not exist', async () => {
    open({ stageId: 'gone' });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Stage not found' }),
    ).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByRole('link', {
        name: 'Show all stages',
      }),
    ).toHaveAttribute('href', '/dashboard/protocols/study/draft/stages');
  });
});

describe('a new stage', () => {
  it('is added with the interface from the address', async () => {
    open({ type: 'Information', at: 0 });
    await nameField();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'New stage',
    );
    expect(
      await screen.findByRole('button', { name: 'Finished Editing' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('is refused for an interface that does not exist', async () => {
    open({ type: 'Anything', at: null });
    expect(
      await screen.findByRole('heading', { name: 'Stage not found' }),
    ).toBeVisible();
  });

  it('stays open when another person takes over', async () => {
    const client = open({ type: 'Information', at: 0 });
    fireEvent.change(await nameField(), { target: { value: 'Welcome' } });
    act(() => client.setLease(following));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Finished Editing' }),
      ).not.toBeInTheDocument(),
    );
    expect(await nameField()).toHaveValue('Welcome');
  });

  it('is refused while another person is editing', async () => {
    open(
      { type: 'Information', at: null },
      {
        client: createFakeClient({
          protocol: fixtureProtocol(),
          lease: following,
        }),
      },
    );
    expect(
      await screen.findByRole('heading', {
        name: 'You cannot add a stage now',
      }),
    ).toBeVisible();
    expect(
      within(screen.getByRole('main')).getByText(/Ana Ruiz Ortega is editing/),
    ).toBeVisible();
  });
});
