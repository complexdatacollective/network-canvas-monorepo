import { Toast } from '@base-ui/react/toast';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react';
import {
  Activity,
  type ComponentProps,
  type MouseEvent,
  useState,
} from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import { NotLockHolder } from '@codaco/protocol-builder-core/contract/errors';
import { UnresolvedAssetsError } from '@codaco/protocol-builder-core/download/bundleProtocol';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '@codaco/protocol-builder/testing/memoryEditorHost';
import {
  fixtureProtocol,
  fixtureStageId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import { createPreviewOpener } from '~/components/preview/createPreviewOpener';
import { isFrescoPreviewPayload } from '~/components/preview/frescoPreviewPayload';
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
const { saveBlob } = vi.hoisted(() => ({
  saveBlob: vi.fn((_file: Blob, _name: string) =>
    Promise.resolve({ saved: true }),
  ),
}));
vi.mock('@codaco/fresco-ui/utils/saveBlob', () => ({ saveBlob }));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => router,
}));
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    onNavigate,
    replace,
    scroll: _scroll,
    ...props
  }: ComponentProps<'a'> & {
    href: string;
    replace?: boolean;
    scroll?: boolean;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      href={href}
      {...props}
      onClick={(event: MouseEvent) => {
        event.preventDefault();
        if (event.metaKey) return;
        let prevented = false;
        onNavigate?.({
          preventDefault: () => {
            prevented = true;
          },
        });
        if (!prevented) router[replace ? 'replace' : 'push'](href);
      }}
    >
      {children}
    </a>
  ),
}));
const { zipProtocol } = vi.hoisted(() => ({ zipProtocol: vi.fn() }));
vi.mock(
  '@codaco/protocol-builder-core/download/bundleProtocol',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    zipProtocol,
  }),
);
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));

const following: LeaseView = {
  status: 'following',
  editor: ana,
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};
const ownOtherTab: LeaseView = { ...following, tab: 'own-other-tab' };
const editing: LeaseView = { status: 'editing', request: null };
const asked: LeaseView = {
  status: 'editing',
  request: { person: ana, requestedAt: '2026-12-25T10:00:00.000Z' },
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

/** Why the stage can only be read, as the shared editor says it. */
const shellNotice = /so you can read this stage/;
const nameField = () =>
  screen.findByRole('textbox', { name: 'Stage name' }, { timeout: 10_000 });
const destinations = () =>
  [...router.push.mock.calls, ...router.replace.mock.calls].map(([to]) =>
    String(to),
  );

beforeEach(() => {
  vi.clearAllMocks();
  zipProtocol.mockResolvedValue(new Blob(['zip']));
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

  it('asks before another stage from the menu replaces it', async () => {
    open({ stageId });
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    const other = `/dashboard/protocols/study/draft/stages/${fixtureStageId('sociogram-1')}`;
    const link = within(
      screen.getByRole('list', { name: 'Stages in this protocol' }),
    )
      .getAllByRole('link')
      .find((entry) => entry.getAttribute('href') === other);
    if (link === undefined) throw new Error('The menu has no such stage');
    fireEvent.click(link);
    const dialog = await screen.findByRole('dialog', {
      name: 'Discard unsaved stage changes?',
    });
    expect(destinations()).toEqual([]);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Discard changes and leave' }),
    );
    await waitFor(() => expect(destinations()).toEqual([other]));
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

describe('the walkthrough of an open stage', () => {
  it('opens from the header, and marks the section that it is about', async () => {
    open({ stageId });
    await nameField();
    fireEvent.click(await screen.findByRole('button', { name: 'Walkthrough' }));
    const guide = await screen.findByRole('region', {
      name: 'What an information stage is',
    });
    const outline = within(
      screen.getByRole('navigation', { name: 'Stage sections' }),
    );
    for (let step = 0; step < 10; step += 1) {
      if (document.querySelector('[aria-current="step"]') !== null) break;
      fireEvent.click(within(guide).getByRole('button', { name: 'Next' }));
    }
    const current = outline
      .getAllByRole('button')
      .filter((entry) => entry.getAttribute('aria-current') === 'step');
    expect(current).toHaveLength(1);
  });

  it('opens at a section from the title of the section', async () => {
    open({ stageId });
    await nameField();
    const [atSection] = await screen.findAllByRole('button', {
      name: /^Walk me through/,
    });
    if (atSection === undefined) throw new Error('No section has a guide');
    fireEvent.click(atSection);
    await waitFor(() =>
      expect(document.querySelector('[aria-current="step"]')).not.toBeNull(),
    );
  });

  it('ends when the page is left', async () => {
    const client = open({ stageId });
    await nameField();
    fireEvent.click(await screen.findByRole('button', { name: 'Walkthrough' }));
    const name = 'What an information stage is';
    await screen.findByRole('region', { name });
    client.hidePage();
    client.showPage();
    await nameField();
    expect(screen.queryByRole('region', { name })).not.toBeInTheDocument();
  });
});

describe('the languages of the protocol in an open language chooser', () => {
  it('counts a heading that is not saved when its language is removed', async () => {
    const client = open(
      { type: 'LanguageChooser', at: 0 },
      {
        client: createFakeClient({
          protocol: {
            name: 'Study',
            schemaVersion: 9,
            localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
            assetManifest: {},
            codebook: {},
            stages: [
              createDefaultFinishSessionStage({
                id: createProtocolObjectId(),
                localization: { defaultLocale: 'fr', locales: ['fr'] },
              }),
            ],
          },
        }),
      },
    );
    const languages = () =>
      client.host('draft').protocol.getSnapshot().protocol.localization;
    await nameField();
    const heading = await screen.findByRole('textbox', { name: /^Heading/ });
    await waitFor(() => expect(heading).not.toHaveAttribute('readonly'));
    fireEvent.paste(heading, {
      clipboardData: {
        getData: (type: string) =>
          type === 'text/plain' ? 'Pick your language' : '',
      },
    });
    await waitFor(() =>
      expect(heading).toHaveTextContent('Pick your language'),
    );

    fireEvent.change(
      screen.getByRole('combobox', { name: 'Default language' }),
      { target: { value: 'fr' } },
    );
    await waitFor(() => expect(languages().defaultLocale).toBe('fr'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove English' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Remove English?',
    });
    // The other stage is written only in French, so this is the heading.
    expect(dialog).toHaveTextContent(
      'The 1 translation written in English will be deleted.',
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove language' }),
    );
    await waitFor(() => expect(languages().locales).toEqual(['fr']));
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
    // A browser opens a window only while it handles the click.
    expect(openPreview).toHaveBeenCalledOnce();
    const shown = await openPreview.mock.calls[0]?.[0];
    expect(shown?.protocol.stages[shown.startStage]).toMatchObject({
      id: stageId,
      label: 'Welcome back',
    });
  });

  it('gives the window the unsaved name and the three settings', async () => {
    const popup = { postMessage: vi.fn(), close: vi.fn(), closed: false };
    vi.stubGlobal(
      'open',
      vi.fn(() => popup),
    );
    try {
      const client = open({ stageId });
      const host = client.host('draft').preview;
      host.setOptions({
        useSyntheticData: false,
        earlierStageData: true,
        respectSkipLogic: true,
      });
      vi.spyOn(host, 'open').mockImplementation(
        createPreviewOpener({ summary: studySummary, source: 'draft' }),
      );
      fireEvent.change(await nameField(), {
        target: { value: 'Welcome back' },
      });
      await preview();
      const event = new MessageEvent('message', {
        data: { type: 'preview:ready' },
        origin: window.location.origin,
      });
      Object.defineProperty(event, 'source', { value: popup });
      window.dispatchEvent(event);
      const payload = await waitFor(() => {
        const sent: unknown = popup.postMessage.mock.lastCall?.[0];
        if (!isFrescoPreviewPayload(sent)) throw new Error('No payload');
        return sent;
      });
      expect(payload).toMatchObject({
        useSyntheticData: false,
        earlierStageData: true,
        respectSkipLogic: true,
        lineageId: 'study',
        source: 'draft',
        version: 4,
      });
      expect(payload.protocol.stages[payload.startStage]).toMatchObject({
        id: stageId,
        label: 'Welcome back',
      });
    } finally {
      vi.unstubAllGlobals();
    }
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
    await expect(openPreview.mock.calls[0]?.[0]).resolves.toBeNull();
  });

  it('is unavailable while the stage would start with nothing to show', async () => {
    const client = open({ stageId: fixtureStageId('sociogram-1') });
    const { preview: host } = client.host('draft');
    const openPreview = vi.spyOn(host, 'open');
    const button = await screen.findByRole('button', {
      name: 'Preview this stage',
    });
    expect(button).not.toHaveAttribute('aria-disabled');
    act(() =>
      host.setOptions({ useSyntheticData: false, earlierStageData: false }),
    );
    expect(button).toHaveAccessibleDescription(
      /there would be no nodes or edges for it to show/,
    );
    fireEvent.click(button);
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

  it('can be edited, as it is saved now, when the right to edit arrives', async () => {
    const client = open(
      { stageId },
      {
        client: createFakeClient({
          protocol: fixtureProtocol(),
          lease: following,
        }),
      },
    );
    expect(await nameField()).toHaveValue(savedName);
    act(() => {
      changeStages(client, (stages) =>
        stages.map((stage) =>
          stage.id === stageId ? { ...stage, label: 'Theirs' } : stage,
        ),
      );
      client.setLease(editing);
    });
    await waitFor(async () => {
      const field = await nameField();
      expect(field).toBeEnabled();
      expect(field).toHaveValue('Theirs');
    });
    await typeName('Mine');
    fireEvent.click(screen.getByRole('button', { name: 'Finished Editing' }));
    await waitFor(() => expect(storedName(client)).toBe('Mine'), {
      timeout: 5000,
    });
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
      await screen.findByText(
        'Ana Ruiz Ortega is editing now, and your unsaved changes are kept',
      ),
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
    expect(save).toHaveAccessibleDescription(
      /Ana Ruiz Ortega is editing this protocol/,
    );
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

describe('a stage that another person removes', () => {
  const remove = (
    client: ReturnType<typeof createFakeClient>,
    removedId = stageId,
  ) =>
    act(() => {
      const { protocol } = client.host('draft').protocol.getSnapshot();
      client.setProtocol({
        ...protocol,
        stages: protocol.stages.filter(({ id }) => id !== removedId),
      });
    });

  it('is not found when nothing in it was changed', async () => {
    const client = open({ stageId });
    await nameField();
    act(() => client.setLease(following));
    remove(client);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Stage not found' }),
    ).toBeVisible();
  });

  it('keeps the changes on the screen, and offers to copy or download them', async () => {
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: write },
    });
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
    remove(client);

    await screen.findByRole('alert', {
      name: 'This stage was removed, and your unsaved changes are kept',
    });
    // Once, and where the person can see it.
    expect(screen.getAllByText(/^This stage was removed/)).toHaveLength(1);
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({
      block: 'center',
    });
    expect(await nameField()).toHaveValue('Welcome back');
    expect(screen.queryByText(shellNotice)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy the stage' }));
    expect(write).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('"label": "Welcome back"'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Download the stage' }));
    expect(saveBlob).toHaveBeenCalledOnce();
    const [file, name] = saveBlob.mock.calls[0] ?? [];
    expect(name).toBe('Welcome back.json');
    expect(await file?.text()).toContain('"label": "Welcome back"');

    act(() => client.setLease({ status: 'editing', request: null }));
    expect(await nameField()).toHaveValue('Welcome back');
    expect(
      screen.queryByRole('button', { name: 'Finished Editing' }),
    ).not.toBeInTheDocument();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('reports a failed copy of a stage that was taken over and not removed', async () => {
    const refusal = new Error('The browser refuses');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(refusal) },
    });
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    const reportError = vi.spyOn(client.host('draft'), 'reportError');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy the stage' }),
    );
    await waitFor(() =>
      expect(reportError).toHaveBeenCalledExactlyOnceWith(
        refusal,
        'copyKeptStage',
      ),
    );
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('leaves Preview to the protocol, which starts at its first stage', async () => {
    const client = open({ stageId });
    fireEvent.change(await nameField(), { target: { value: 'Welcome back' } });
    await screen.findByRole('button', { name: 'Preview this stage' });
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Finished Editing' }),
      ).not.toHaveAttribute('aria-disabled'),
    );
    act(() => client.setLease(following));
    remove(client);
    await screen.findByRole('alert', {
      name: 'This stage was removed, and your unsaved changes are kept',
    });

    const openPreview = vi.spyOn(client.host('draft').preview, 'open');
    fireEvent.click(await screen.findByRole('button', { name: 'Preview' }));
    expect(openPreview).toHaveBeenCalledOnce();
    const shown = await openPreview.mock.calls[0]?.[0];
    expect(shown?.startStage).toBe(0);
    expect(shown?.protocol.stages.map(({ id }) => id)).not.toContain(stageId);
  });

  it('keeps a string in an open dialog, and asks before it is lost', async () => {
    const sociogram = fixtureStageId('sociogram-1');
    const client = open({ stageId: sociogram });
    await nameField();
    fireEvent.click(await screen.findByRole('button', { name: 'Create new' }));
    const dialog = await screen.findByRole('dialog');
    const typeName = await within(dialog).findByRole('textbox', {
      name: /name/i,
    });
    fireEvent.change(typeName, { target: { value: 'Clinic' } });
    act(() => client.setLease(following));
    remove(client, sociogram);

    await screen.findByText(
      'This stage was removed, and your unsaved changes are kept',
    );
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(typeName).toBeInTheDocument();
    expect(typeName).toHaveValue('Clinic');

    act(() => client.setLease({ status: 'editing', request: null }));
    expect(typeName).toBeInTheDocument();
    expect(typeName).toHaveValue('Clinic');
    // The page behind the dialog is hidden from the accessibility tree.
    fireEvent.click(
      screen.getByRole('button', { name: 'Close the stage', hidden: true }),
    );
    expect(
      await screen.findByRole('dialog', {
        name: 'Discard unsaved stage changes?',
      }),
    ).toBeVisible();
    expect(destinations()).toEqual([]);
  });

  it('keeps an open prompt, which can no longer be saved', async () => {
    const sociogram = fixtureStageId('sociogram-1');
    const client = open({ stageId: sociogram });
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
    remove(client, sociogram);
    await screen.findByText(
      'This stage was removed, and your unsaved changes are kept',
    );
    // Editing again does not bring the stage back.
    act(() => client.setLease({ status: 'editing', request: null }));

    const save = within(dialog).getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'true'));
    expect(save).toHaveAccessibleDescription(/This stage is read-only/);
    expect(option).toBeInTheDocument();
    expect(option).toHaveAttribute('aria-checked', changed);
  });
});

describe('the interface of a new stage', () => {
  const chooser = () =>
    screen.findByRole(
      'dialog',
      { name: 'Select an Interface Type' },
      { timeout: 10_000 },
    );
  const chooseSociogram = async () =>
    fireEvent.click(
      await within(await chooser()).findByRole('button', {
        name: /^Sociogram/,
      }),
    );

  it('is chosen first, and then takes the place of the choice', async () => {
    open({ type: '', at: 2 });
    await chooseSociogram();
    await waitFor(() =>
      expect(router.replace.mock.calls.map(([to]) => String(to))).toEqual([
        '/dashboard/protocols/study/draft/stages/new?type=Sociogram&at=2',
      ]),
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it('is for the end of the protocol when the address has no position', async () => {
    open({ type: '', at: null });
    await chooseSociogram();
    await waitFor(() =>
      expect(destinations()).toEqual([
        '/dashboard/protocols/study/draft/stages/new?type=Sociogram',
      ]),
    );
  });

  it('leads back to the stages when nothing is chosen', async () => {
    open({ type: '', at: 2 });
    fireEvent.click(
      within(await chooser()).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() =>
      expect(destinations()).toEqual([
        '/dashboard/protocols/study/draft/stages',
      ]),
    );
  });

  it('can be chosen again when the page is shown again', async () => {
    const page = open({ type: '', at: 2 });
    fireEvent.click(
      within(await chooser()).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(destinations()).toHaveLength(1));
    page.hidePage();
    page.showPage();
    expect(await chooser()).toBeVisible();
    expect(destinations()).toHaveLength(1);
  });

  it('is not asked for while another person is editing', async () => {
    const client = open({ type: '', at: 2 });
    await chooser();
    act(() => client.setLease(following));
    expect(
      await screen.findByRole('heading', {
        name: 'You cannot add a stage now',
      }),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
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

  it('can only be read while another person is editing, and is kept', async () => {
    const client = open({ type: 'LanguageChooser', at: 0 });
    await typeName('Welcome');
    act(() => client.setLease(following));
    await waitFor(() => expect(finishButton()).not.toBeInTheDocument());
    const name = await nameField();
    expect(name).toHaveValue('Welcome');
    expect(name).toBeDisabled();
    expect(
      screen.getByText(
        'Ana Ruiz Ortega is editing now, and your unsaved changes are kept',
      ),
    ).toBeVisible();

    act(() => client.setLease(editing));
    await waitFor(() => expect(name).toBeEnabled());
    expect(name).toHaveValue('Welcome');
    await typeName('Welcome back');
    fireEvent.click(screen.getByRole('button', { name: 'Finished Editing' }));
    await waitFor(
      () =>
        expect(
          client.host('draft').protocol.getSnapshot().protocol.stages[0]?.label,
        ).toBe('Welcome back'),
      { timeout: 5000 },
    );
  });

  it('is previewed with its changes while another person is editing', async () => {
    const client = open({ type: 'LanguageChooser', at: 0 });
    await typeName('Welcome');
    act(() => client.setLease(following));
    await waitFor(async () => expect(await nameField()).toBeDisabled());
    const openPreview = vi.spyOn(client.host('draft').preview, 'open');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Preview this stage' }),
    );
    await waitFor(() => expect(openPreview).toHaveBeenCalledOnce());
    const shown = await openPreview.mock.calls[0]?.[0];
    expect(shown?.protocol.stages[shown.startStage]?.label).toBe('Welcome');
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

const storedStage = (client: ReturnType<typeof createFakeClient>) =>
  client
    .host('draft')
    .protocol.getSnapshot()
    .protocol.stages.find(({ id }) => id === stageId);
const storedName = (client: ReturnType<typeof createFakeClient>) =>
  storedStage(client)?.label;
/** What another person saves while this tab follows. */
const changeStages = (
  client: ReturnType<typeof createFakeClient>,
  change: (stages: CurrentProtocol['stages']) => CurrentProtocol['stages'],
) => {
  const { protocol } = client.host('draft').protocol.getSnapshot();
  client.setProtocol({ ...protocol, stages: change(protocol.stages) });
};
const finishButton = () =>
  screen.queryByRole('button', { name: 'Finished Editing' });
const keptChanges = () =>
  screen.queryByRole('region', { name: 'Your unsaved changes' });
const typeName = async (name: string) => {
  fireEvent.change(await nameField(), { target: { value: name } });
  await waitFor(() =>
    expect(finishButton()).not.toHaveAttribute('aria-disabled'),
  );
};
/** The cells of the table of unsaved changes, without its heading. */
const changedRows = () =>
  within(screen.getByRole('region', { name: 'Your unsaved changes' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );

describe('a stage without unsaved changes', () => {
  it.each([
    [
      'another person',
      following,
      'Ana Ruiz Ortega is editing this protocol, so you can read this stage but not change it.',
    ],
    [
      'another tab of the same person',
      ownOtherTab,
      'You are editing this protocol in another tab, so you can read this stage here but not change it.',
    ],
  ])('says once that %s edits the protocol', async (_, lease, notice) => {
    const client = open({ stageId });
    await nameField();
    act(() => client.setLease(lease));
    expect(await screen.findByText(notice)).toBeVisible();
    expect(screen.getAllByText(shellNotice)).toHaveLength(1);
    expect(keptChanges()).not.toBeInTheDocument();
  });
});

describe('the right to edit is lost with an unsaved stage', () => {
  it('shows the changes, and says why they cannot be restored yet', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    expect(
      await screen.findByText(
        'Ana Ruiz Ortega is editing now, and your unsaved changes are kept',
      ),
    ).toBeVisible();
    await waitFor(async () => expect(await nameField()).toBeDisabled());
    expect(screen.queryByText(shellNotice)).not.toBeInTheDocument();
    expect(changedRows()).toEqual([['Stage name', savedName, 'Welcome back']]);
    const restore = screen.getByRole('button', { name: 'Restore my changes' });
    expect(restore).toHaveAttribute('aria-disabled', 'true');
    expect(restore).toHaveAccessibleDescription(
      'You can restore your changes when you can edit again.',
    );
    await waitFor(() => expect(finishButton()).not.toBeInTheDocument());
    expect(storedName(client)).toBe(savedName);
  });

  it('goes on with the form when nobody has changed the stage', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease({ status: 'free' }));
    expect(
      await screen.findByText(
        'You are no longer editing, and your unsaved changes are kept',
      ),
    ).toBeVisible();
    act(() => client.setLease(editing));
    await waitFor(() => expect(finishButton()).toBeVisible());
    expect(keptChanges()).not.toBeInTheDocument();
    expect(await nameField()).toHaveValue('Welcome back');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Finished Editing' }),
    );
    await waitFor(() => expect(storedName(client)).toBe('Welcome back'), {
      timeout: 5000,
    });
  });

  const wakeAfterTheirChange = async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    act(() =>
      changeStages(client, (stages) =>
        stages.map((stage) =>
          stage.id === stageId ? { ...stage, label: 'Theirs' } : stage,
        ),
      ),
    );
    act(() => client.setLease(editing));
    expect(
      await screen.findByText(
        'You can edit again, and your unsaved changes are kept',
      ),
    ).toBeVisible();
    return client;
  };

  it('asks before it goes on when another person has changed the stage', async () => {
    const client = await wakeAfterTheirChange();
    expect(changedRows()).toEqual([
      ['Stage name', 'TheirsAlso changed by another person', 'Welcome back'],
    ]);
    expect(finishButton()).not.toBeInTheDocument();
    expect(await nameField()).toBeDisabled();
    expect(
      screen.queryByText(/so you can read (it|this stage) but not change it/),
    ).not.toBeInTheDocument();
    expect(storedName(client)).toBe('Theirs');

    fireEvent.click(screen.getByRole('button', { name: 'Restore my changes' }));
    await waitFor(() => expect(keptChanges()).not.toBeInTheDocument());
    expect(await nameField()).toHaveValue('Welcome back');
    expect(storedName(client)).toBe('Theirs');
    await waitFor(() =>
      expect(finishButton()).not.toHaveAttribute('aria-disabled'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Finished Editing' }));
    await waitFor(() => expect(storedName(client)).toBe('Welcome back'), {
      timeout: 5000,
    });
  });

  const withScript = () => {
    const protocol = fixtureProtocol();
    return createFakeClient({
      protocol: {
        ...protocol,
        stages: protocol.stages.map((stage) =>
          stage.id === stageId
            ? { ...stage, interviewScript: 'Read this aloud' }
            : stage,
        ),
      },
    });
  };
  const restore = async () => {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Restore my changes' }),
    );
    await waitFor(() => expect(keptChanges()).not.toBeInTheDocument());
    await waitFor(() =>
      expect(finishButton()).not.toHaveAttribute('aria-disabled'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Finished Editing' }));
  };

  it('asks before it replaces shared wording that another person has changed', async () => {
    const composerId = fixtureStageId('network-composer-1');
    const client = open({ stageId: composerId });
    await nameField();
    fireEvent.click(
      await screen.findByRole('switch', { name: 'Customize built-in wording' }),
    );
    const hint = await screen.findByRole('textbox', {
      name: 'Name box placeholder',
    });
    fireEvent.paste(hint, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Mine.' : ''),
      },
    });
    await waitFor(() =>
      expect(finishButton()).not.toHaveAttribute('aria-disabled'),
    );
    const typed = hint.textContent;
    expect(typed).toContain('Mine.');

    const word = () =>
      client.host('draft').protocol.getSnapshot().protocol.interfaceText
        ?.networkComposer?.addNamePlaceholder;
    const changeWord = (key: string) => {
      const { protocol } = client.host('draft').protocol.getSnapshot();
      client.setProtocol({
        ...protocol,
        interfaceText: {
          ...protocol.interfaceText,
          networkComposer: {
            ...protocol.interfaceText?.networkComposer,
            [key]: { 'en-US': 'Theirs' },
          },
        },
      });
    };

    act(() => client.setLease(following));
    act(() => changeWord('connection'));
    act(() => client.setLease(editing));
    await waitFor(() => expect(finishButton()).toBeVisible());
    expect(keptChanges()).not.toBeInTheDocument();

    act(() => client.setLease(following));
    act(() => changeWord('addNamePlaceholder'));
    act(() => client.setLease(editing));
    expect(
      await screen.findByText(
        'You can edit again, and your unsaved changes are kept',
      ),
    ).toBeVisible();
    expect(changedRows()).toEqual([
      ['Other settings', 'As savedAlso changed by another person', 'Changed'],
    ]);
    expect(word()).toEqual({ 'en-US': 'Theirs' });

    await restore();
    await waitFor(() => expect(word()).toEqual({ 'en-US': typed }), {
      timeout: 5000,
    });
  });

  it('restores a setting that the other person emptied', async () => {
    const client = open({ stageId }, { client: withScript() });
    await nameField();
    const field = await screen.findByRole('textbox', {
      name: 'Interviewer script text',
    });
    fireEvent.paste(field, {
      clipboardData: {
        getData: (type: string) => (type === 'text/plain' ? 'Mine.' : ''),
      },
    });
    await waitFor(() =>
      expect(finishButton()).not.toHaveAttribute('aria-disabled'),
    );
    const typed = field.textContent;
    expect(typed).toContain('Mine.');

    act(() => client.setLease(following));
    act(() =>
      changeStages(client, (stages) =>
        stages.map((stage) => {
          if (stage.id !== stageId) return stage;
          const { interviewScript: _script, ...rest } = stage;
          return rest;
        }),
      ),
    );
    act(() => client.setLease(editing));
    await restore();
    await waitFor(
      () => expect(storedStage(client)?.interviewScript).toBe(typed),
      { timeout: 5000 },
    );
  });

  it('keeps what the other person changed in other settings', async () => {
    const client = open({ stageId }, { client: withScript() });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    act(() =>
      changeStages(client, (stages) =>
        stages.map((stage) =>
          stage.id === stageId
            ? { ...stage, interviewScript: 'Their script' }
            : stage,
        ),
      ),
    );
    act(() => client.setLease(editing));
    await restore();
    await waitFor(() => expect(storedName(client)).toBe('Welcome back'), {
      timeout: 5000,
    });
    expect(storedStage(client)?.interviewScript).toEqual('Their script');
  });

  it('shows the saved stage after the changes are discarded', async () => {
    const client = await wakeAfterTheirChange();
    const typed = await nameField();
    fireEvent.click(screen.getByRole('button', { name: 'Discard my changes' }));
    const question = await screen.findByRole('dialog', {
      name: 'Discard your changes?',
    });
    expect(typed).toHaveValue('Welcome back');
    fireEvent.click(
      within(question).getByRole('button', { name: 'Discard my changes' }),
    );
    await waitForElementToBeRemoved(question);
    await waitFor(async () => expect(await nameField()).toHaveValue('Theirs'), {
      timeout: 5000,
    });
    expect(keptChanges()).not.toBeInTheDocument();
    expect(storedName(client)).toBe('Theirs');
  });

  it('downloads the protocol with the changes in it', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Download the protocol' }),
    );
    await waitFor(() => expect(saveBlob).toHaveBeenCalledOnce());
    const { assetManifest, stages } = fixtureProtocol();
    expect(zipProtocol.mock.calls[0]?.slice(0, 2)).toEqual([
      expect.objectContaining({
        assetManifest,
        stages: stages.map((stage) =>
          stage.id === stageId
            ? expect.objectContaining({ label: 'Welcome back' })
            : expect.objectContaining({ id: stage.id }),
        ),
      }),
      assetManifest,
    ]);
    expect(saveBlob.mock.calls[0]?.[1]).toBe(
      'Transnational Networks.netcanvas',
    );
  });

  it('keeps the text when a save comes too late', async () => {
    const client = createFakeClient({ protocol: fixtureProtocol() });
    const { rpcCall } = client.host('draft').adapter;
    vi.spyOn(client.host('draft').adapter, 'rpcCall').mockImplementation(
      (tag, payload, signal) =>
        tag === 'Submit'
          ? Promise.reject(
              new NotLockHolder({
                sectionId: sectionId({ kind: 'stage', stageId }),
              }),
            )
          : rpcCall(tag, payload, signal),
    );
    open({ stageId }, { client });
    await typeName('Welcome back');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Finished Editing' }),
    );
    await waitFor(() =>
      expect(client.host('draft').adapter.rpcCall).toHaveBeenCalledWith(
        'Submit',
        expect.anything(),
        undefined,
      ),
    );
    expect(await nameField()).toHaveValue('Welcome back');
    act(() => client.setLease(following));
    await waitFor(() => expect(keptChanges()).toBeVisible());
    expect(await nameField()).toHaveValue('Welcome back');
  });

  it('keeps the changes to a stage that another person removes', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    act(() =>
      changeStages(client, (stages) =>
        stages.filter(({ id }) => id !== stageId),
      ),
    );
    expect(
      await screen.findByText(
        'This stage was removed, and your unsaved changes are kept',
      ),
    ).toBeVisible();
    expect(changedRows()).toEqual([['Stage name', savedName, 'Welcome back']]);
    expect(
      screen.queryByRole('button', { name: 'Restore my changes' }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Download the protocol' }),
    );
    await waitFor(() => expect(zipProtocol).toHaveBeenCalledOnce());
    expect(zipProtocol.mock.calls[0]?.[0]).toMatchObject({
      stages: expect.arrayContaining([
        expect.objectContaining({ id: stageId, label: 'Welcome back' }),
      ]),
    });
  });

  it('keeps the changes when the removed stage comes back', async () => {
    const client = open({ stageId });
    const before = client.host('draft').protocol.getSnapshot().protocol;
    await typeName('Welcome back');
    act(() => client.setLease(following));
    act(() =>
      changeStages(client, (stages) =>
        stages.filter(({ id }) => id !== stageId),
      ),
    );
    await screen.findByText(/^This stage was removed, and/);
    act(() => client.setProtocol(before));
    act(() =>
      changeStages(client, (stages) =>
        stages.map((stage) =>
          stage.id === stageId ? { ...stage, label: 'Theirs' } : stage,
        ),
      ),
    );
    expect(
      await screen.findByText(
        'This stage was removed and added again, and your unsaved changes are kept',
      ),
    ).toBeVisible();
    expect(changedRows()).toEqual([
      ['Stage name', 'TheirsAlso changed by another person', 'Welcome back'],
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Discard my changes' }));
    fireEvent.click(
      within(
        await screen.findByRole('dialog', { name: 'Discard your changes?' }),
      ).getByRole('button', { name: 'Discard my changes' }),
    );
    await waitFor(async () => expect(await nameField()).toHaveValue('Theirs'), {
      timeout: 5000,
    });
    expect(keptChanges()).not.toBeInTheDocument();
  });

  it('puts the changes in the copy of a deleted protocol', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease({ status: 'deleted' }));
    expect(
      await screen.findByRole('heading', { name: 'This protocol was deleted' }),
    ).toBeVisible();
    expect(
      screen.getByText(
        'The copy includes the changes to the open stage that you had not saved. What you entered in an open dialog, and files that you added and did not save, are not included.',
      ),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Download a copy' }));
    await waitFor(() => expect(zipProtocol).toHaveBeenCalledOnce());
    expect(zipProtocol.mock.calls[0]?.[0]).toMatchObject({
      stages: expect.arrayContaining([
        expect.objectContaining({ id: stageId, label: 'Welcome back' }),
      ]),
    });
  });

  it('puts them in that copy also when the stage was removed first', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(following));
    act(() =>
      changeStages(client, (stages) =>
        stages.filter(({ id }) => id !== stageId),
      ),
    );
    await screen.findByText(/^This stage was removed, and/);
    act(() => client.setLease({ status: 'deleted' }));
    expect(
      await screen.findByText(/The copy includes the changes/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Download a copy' }));
    await waitFor(() => expect(zipProtocol).toHaveBeenCalledOnce());
    expect(zipProtocol.mock.calls[0]?.[0]).toMatchObject({
      stages: expect.arrayContaining([
        expect.objectContaining({ id: stageId, label: 'Welcome back' }),
      ]),
    });
  });

  it('asks what to do when files cannot be read', async () => {
    zipProtocol.mockRejectedValueOnce(new UnresolvedAssetsError(['Logo']));
    const client = open({ stageId });
    await nameField();
    act(() => client.setLease({ status: 'deleted' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Download a copy' }),
    );
    const question = await screen.findByRole('dialog', {
      name: 'Some files are not available',
    });
    expect(saveBlob).not.toHaveBeenCalled();
    fireEvent.click(
      within(question).getByRole('button', { name: 'Download without files' }),
    );
    await waitFor(() => expect(saveBlob).toHaveBeenCalledOnce());
    expect(zipProtocol.mock.calls[1]?.[1]).toBeUndefined();
  });

  it.each(
    [
      ...new Map(fixtureProtocol().stages.map((stage) => [stage.type, stage])),
    ].map(([type, { id }]) => ({ type, id })),
  )('lists only what was changed in $type', async ({ id }) => {
    const client = open({ stageId: id });
    await typeName('Another name');
    act(() => client.setLease(following));
    await waitFor(() => expect(keptChanges()).toBeVisible());
    expect(changedRows().map(([setting]) => setting)).toEqual(['Stage name']);
    act(() => client.setLease(editing));
    await waitFor(() => expect(keptChanges()).not.toBeInTheDocument());
    expect(await nameField()).toHaveValue('Another name');
  });
});

describe('another person asks to edit', () => {
  const handOver = async () =>
    fireEvent.click(
      await screen.findByRole('button', { name: 'Save and hand over' }),
    );

  it('saves the stage before it hands over', async () => {
    const client = open({ stageId });
    await typeName('Welcome back');
    act(() => client.setLease(asked));
    expect(
      await screen.findByText(/changes that you have not saved/),
    ).toBeVisible();
    await handOver();
    await waitFor(
      () => expect(client.lease.getSnapshot().status).toBe('following'),
      { timeout: 5000 },
    );
    expect(storedName(client)).toBe('Welcome back');
    expect(await nameField()).toHaveValue('Welcome back');
    expect(keptChanges()).not.toBeInTheDocument();
    expect(destinations()).toEqual([]);
  });

  it('adds a new stage before it hands over', async () => {
    const client = open({ type: 'LanguageChooser', at: 0 });
    await typeName('Welcome');
    act(() => client.setLease(asked));
    await handOver();
    await waitFor(
      () => expect(client.lease.getSnapshot().status).toBe('following'),
      { timeout: 5000 },
    );
    const { stages } = client.host('draft').protocol.getSnapshot().protocol;
    expect(stages[0]?.label).toBe('Welcome');
  });

  it('keeps editing a stage that has a problem', async () => {
    const client = open({ stageId });
    await typeName('');
    act(() => client.setLease(asked));
    await handOver();
    expect(
      await screen.findByText(/This stage could not be saved/),
    ).toBeVisible();
    expect(client.lease.getSnapshot().status).toBe('editing');
    expect(storedName(client)).toBe(savedName);
  });
});

describe('the issues of an open stage', () => {
  it('open with a refused save, and lead to the control', async () => {
    open({ stageId });
    await typeName('');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Finished Editing' }),
    );
    const list = await screen.findByRole('dialog', { name: /issue/ });
    const [row] = within(list).getAllByRole('link', { name: /Stage name/ });
    if (row === undefined) throw new Error('The name is not in the list');
    fireEvent.click(row);
    const field = await nameField();
    await waitFor(() => expect(field).toHaveFocus());
  });
});
