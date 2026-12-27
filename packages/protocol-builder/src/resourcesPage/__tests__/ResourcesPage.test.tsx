import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ASSET_KEY_PLACEHOLDER } from '@codaco/protocol-builder-core/sections/protocol-document';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import type { EditorAccess } from '../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import ResourcesPage from '../ResourcesPage.tsx';
import {
  CHIME,
  csv,
  findAction,
  PARTICIPANTS,
  protocolWith,
  withResources,
} from './resourcesFixture.tsx';

const READ_ONLY: EditorAccess = {
  state: 'readOnly',
  reason: { kind: 'ownOtherTab' },
};

const makeHost = (access: EditorAccess = { state: 'editing' }) =>
  createMemoryEditorHost({
    protocol: protocolWith({
      participants: PARTICIPANTS,
      chime: CHIME,
      key: { type: 'apikey', name: 'Mapbox key', value: 'pk.test' },
    }),
    access,
    resources: { chime: new Blob(['sound']) },
  });

const renderPage = (
  host: MemoryEditorHost = makeHost(),
  undoScope: 'whileOpen' | 'whileEditing' = 'whileEditing',
) => renderWithEditorHost(<ResourcesPage undoScope={undoScope} />, { host });

const manifestOf = (host: MemoryEditorHost) =>
  host.protocol.getSnapshot().protocol.assetManifest ?? {};

const upload = () => screen.getByRole('button', { name: 'Upload file' });
const picker = () =>
  screen.getByLabelText('Choose the missing file for this resource');
const choose = (file: File) =>
  fireEvent.change(picker(), { target: { files: [file] } });
const drop = (file: File) =>
  fireEvent.drop(upload(), {
    dataTransfer: {
      files: [file],
      items: [{ kind: 'file', type: file.type, getAsFile: () => file }],
      types: ['Files'],
    },
  });
const getCard = async (name: string) => {
  const card = (await screen.findByRole('heading', { name })).closest(
    '[role="gridcell"]',
  );
  if (card === null) throw new Error(`No card for ${name}.`);
  return card;
};

afterEach(() => vi.restoreAllMocks());

describe('the Resources page', () => {
  it('has a heading, unless its host shows one', () => {
    const { unmount } = renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Resource Library' }),
    ).toBeInTheDocument();
    unmount();

    renderWithEditorHost(
      <ResourcesPage undoScope="whileEditing" showHeading={false} />,
      { host: makeHost() },
    );
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('link', { name: /documentation/ })).toBeNull();
  });

  it('skips no level of heading', () => {
    renderPage();
    expect(
      new Set(screen.getAllByRole('heading').map(({ tagName }) => tagName)),
    ).toEqual(new Set(['H1', 'H2', 'H3']));
  });

  it('opens the resource that a link names, and tells its host when that is closed', async () => {
    const onLinkClosed = vi.fn();
    renderWithEditorHost(
      <ResourcesPage
        undoScope="whileEditing"
        linkedId="chime"
        onLinkClosed={onLinkClosed}
      />,
      { host: makeHost() },
    );
    const dialog = await screen.findByRole('dialog', { name: /chime/i });
    expect(onLinkClosed).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getAllByRole('button', { name: 'Close' })[0]!,
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onLinkClosed).toHaveBeenCalledOnce();
  });

  it('opens nothing for a link to a resource that is gone', () => {
    renderWithEditorHost(
      <ResourcesPage undoScope="whileEditing" linkedId="gone" />,
      { host: makeHost() },
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('adds a dropped file to the library', async () => {
    renderPage();
    drop(csv('roster.csv'));
    expect(await getCard('roster.csv')).toHaveTextContent('Unused');
  });

  it('says why a file could not be added, and returns focus to the drop zone', async () => {
    const importFile = vi.fn(async () => ({
      status: 'failed' as const,
      failure: {
        fileName: 'a.csv',
        code: 'NETWORK_EMPTY',
        message: 'It is empty.',
      },
    }));
    renderPage(withResources(makeHost(), { importFile }));
    drop(csv('a.csv'));

    const dialog = await screen.findByRole('dialog', {
      name: 'That file could not be added',
    });
    expect(dialog).toHaveTextContent(
      'a.csv could not be added to your resource library.',
    );
    expect(dialog).toHaveTextContent('It is empty.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(upload()).toHaveFocus());
  });

  it('links to the documentation when the content of a data file is wrong', async () => {
    const importFile = vi.fn(async () => ({
      status: 'failed' as const,
      failure: {
        fileName: 'a.csv',
        code: 'VARIABLE_NAME',
        message: 'Rename "a b".',
      },
    }));
    renderPage(withResources(makeHost(), { importFile }));
    drop(csv('a.csv'));

    const dialog = await screen.findByRole('dialog', {
      name: 'Error: a.csv is not formatted correctly',
    });
    expect(dialog).toHaveTextContent('Rename "a b".');
    expect(
      within(dialog).getByRole('link', { name: /View documentation/ }),
    ).toBeInTheDocument();
  });

  it.each(['added', 'supplied'])(
    'warns about the duplicate rows of a file that was %s',
    async (how) => {
      const outcome = async () => ({
        status: 'imported' as const,
        resourceId: 'participants',
        duplicateRows: 12345,
      });
      renderPage(
        withResources(makeHost(), {
          importFile: outcome,
          replaceFile: outcome,
        }),
      );
      if (how === 'added') drop(csv());
      else {
        await userEvent.click(
          await findAction('participants.csv', 'Add the missing file'),
        );
        choose(csv());
      }
      expect(
        await screen.findByRole('dialog', {
          name: 'Warning: participants.csv contains duplicate rows',
        }),
      ).toHaveTextContent('The file contains 12,345 duplicate rows.');
    },
  );

  it('filters the library by type', async () => {
    renderPage(makeHost(READ_ONLY));
    await getCard('participants.csv');

    await userEvent.click(screen.getByRole('button', { name: 'Audio' }));

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'participants.csv' }),
      ).toBeNull(),
    );
    await getCard('chime.mp3');
  });
});

describe('a missing file', () => {
  it('is asked for when its card is activated', async () => {
    const openPicker = vi.spyOn(HTMLInputElement.prototype, 'click');
    renderPage();
    const card = await getCard('participants.csv');
    expect(card).toHaveTextContent('File missing');
    fireEvent.click(card);
    await waitFor(() => expect(openPicker).toHaveBeenCalledOnce());
    // Activating a card opens it, so no card is ever selected.
    expect(card).toHaveAttribute('aria-selected', 'false');
  });

  it('is supplied under the same id', async () => {
    const { host } = renderPage();
    await userEvent.click(
      await findAction('participants.csv', 'Add the missing file'),
    );
    choose(csv());
    await waitFor(() =>
      expect(host.resources.missing.getSnapshot().size).toBe(0),
    );
    expect(Object.keys(manifestOf(host))).toEqual([
      'participants',
      'chime',
      'key',
    ]);
    await waitFor(() => expect(screen.queryByText('File missing')).toBeNull());
  });

  it('is not replaced by a file of another type', async () => {
    const { host } = renderPage();
    const before = manifestOf(host);
    await userEvent.click(
      await findAction('participants.csv', 'Add the missing file'),
    );
    expect(picker()).toHaveAttribute('accept', '.csv,.json');
    choose(new File(['pixels'], 'photo.png', { type: 'image/png' }));

    expect(
      await screen.findByRole('dialog', { name: 'Could not add the file' }),
    ).toHaveTextContent('must be the same type');
    expect(manifestOf(host)).toBe(before);
  });
});

describe('deleting a resource', () => {
  it('deletes after a confirmation and moves focus to the library', async () => {
    const { host } = renderPage();
    await userEvent.click(await findAction('chime.mp3', 'Delete resource'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete Resource?',
    });
    expect(dialog).toHaveTextContent('until you stop editing this protocol');
    expect(manifestOf(host)).toHaveProperty('chime');

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete Resource' }),
    );
    await waitFor(() => expect(manifestOf(host)).not.toHaveProperty('chime'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() =>
      expect(
        screen.getByRole('grid', { name: 'Resource library' }),
      ).toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      ),
    );
  });

  it('says that Undo works while the protocol is open, where that is so', async () => {
    renderPage(makeHost(), 'whileOpen');
    await userEvent.click(await findAction('chime.mp3', 'Delete resource'));
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'while this protocol remains open',
    );
  });

  it('keeps the dialog open and says so when nothing was deleted', async () => {
    renderPage(
      withResources(makeHost(), {
        remove: async () => ({ status: 'failed', retryable: true }),
      }),
    );
    await userEvent.click(await findAction('chime.mp3', 'Delete resource'));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete Resource' }),
    );
    expect(
      await within(dialog).findByText(/^This change could not be saved/),
    ).toBeInTheDocument();
  });

  it('refuses while a stage uses the resource', async () => {
    const host = createMemoryEditorHost({
      protocol: protocolWith({ chime: CHIME }, [
        {
          id: testId('information'),
          type: 'Information',
          label: 'Info',
          content: { en: '![](asset:chime)' },
        },
      ]),
      resources: { chime: new Blob(['sound']) },
    });
    renderPage(host);
    await userEvent.click(await findAction('chime.mp3', 'Delete resource'));
    await screen.findByRole('dialog', { name: 'Cannot delete resource' });
    expect(manifestOf(host)).toHaveProperty('chime');
  });

  it('refuses when a stage started to use the resource after the question', async () => {
    const { host } = renderPage();
    await userEvent.click(await findAction('chime.mp3', 'Delete resource'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Delete Resource?',
    });
    const { protocol, revision } = host.protocol.getSnapshot();
    await act(async () => {
      await host.edit({
        type: 'replaceProtocol',
        base: revision,
        protocol: {
          ...protocol,
          stages: [
            {
              id: testId('information'),
              type: 'Information',
              label: 'Info',
              content: { en: '![](asset:chime)' },
            },
          ],
        },
      });
    });

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Delete Resource' }),
    );
    expect(
      await within(dialog).findByText(/^Cannot delete this resource because/),
    ).toBeInTheDocument();
    expect(manifestOf(host)).toHaveProperty('chime');
  });
});

// A file is replaced from a stage or a list of resources by adding a new
// resource, so that whoever still reads the old one is not affected.
it('shows the old resource as unused after a new version replaced it, and lets it be removed', async () => {
  const { host } = renderPage(
    createMemoryEditorHost({
      protocol: protocolWith({ chime: CHIME }, [
        {
          id: testId('information'),
          type: 'Information',
          label: 'Info',
          content: { en: '![](asset:chime)' },
        },
      ]),
      resources: { chime: new Blob(['sound']) },
    }),
  );
  expect(await getCard('chime.mp3')).not.toHaveTextContent('Unused');

  await act(async () => {
    await host.resources.replaceFile({
      resourceId: 'chime',
      file: new File(['new sound'], 'bell.mp3', { type: 'audio/mpeg' }),
      mode: 'newVersion',
    });
  });

  expect(await getCard('bell.mp3')).not.toHaveTextContent('Unused');
  expect(await getCard('chime.mp3')).toHaveTextContent('Unused');
  expect(screen.getByText('1 unused resource')).toBeInTheDocument();

  await userEvent.click(await findAction('chime.mp3', 'Delete resource'));
  await userEvent.click(
    await screen.findByRole('button', { name: 'Delete Resource' }),
  );
  await waitFor(() =>
    expect(Object.values(manifestOf(host)).map(({ name }) => name)).toEqual([
      'bell.mp3',
    ]),
  );
});

describe('while files cannot be added', () => {
  const REASON = 'File storage is not available.';
  const unavailable = () =>
    withResources(makeHost(), {
      importUnavailable: {
        subscribe: () => () => {},
        getSnapshot: () => REASON,
      },
    });

  it('shows the reason and disables every way to add a file', async () => {
    const openPicker = vi.spyOn(HTMLInputElement.prototype, 'click');
    const { host } = renderPage(unavailable());
    const before = manifestOf(host);

    expect(screen.getByText(REASON, { selector: 'p' })).toBeVisible();
    expect(upload()).toHaveAttribute('aria-disabled', 'true');
    expect(upload()).toHaveAccessibleDescription(REASON);
    expect(picker()).toBeDisabled();
    fireEvent.click(await getCard('participants.csv'));
    await Promise.resolve();
    expect(openPicker).not.toHaveBeenCalled();
    expect(manifestOf(host)).toBe(before);

    const replace = await findAction(
      'participants.csv',
      'Add the missing file',
    );
    expect(replace).toHaveAttribute('aria-disabled', 'true');
    expect(replace).toHaveAccessibleDescription(REASON);
    expect(
      screen.getByRole('menuitem', { name: 'Delete resource' }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('ignores a dropped file, and accepts one once files can be added', async () => {
    const editing = makeHost();
    const importFile = vi.fn(editing.resources.importFile);
    let reason: string | null = REASON;
    let notify = () => {};
    renderPage(
      withResources(editing, {
        importFile,
        importUnavailable: {
          subscribe: (listener) => {
            const previous = notify;
            notify = () => {
              previous();
              listener();
            };
            return () => {};
          },
          getSnapshot: () => reason,
        },
      }),
    );

    drop(csv('refused.csv'));
    // A drop is read asynchronously, so one that was not ignored would only be
    // imported after this.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(importFile).not.toHaveBeenCalled();

    act(() => {
      reason = null;
      notify();
    });
    drop(csv('roster.csv'));
    await getCard('roster.csv');
    expect(importFile.mock.calls.map(([{ file }]) => file.name)).toEqual([
      'roster.csv',
    ]);
  });
});

describe('while the protocol is read-only', () => {
  it('disables every way to add a file, with the reason', async () => {
    const openPicker = vi.spyOn(HTMLInputElement.prototype, 'click');
    renderPage(makeHost(READ_ONLY));

    expect(upload()).toHaveAttribute('aria-disabled', 'true');
    expect(upload()).toHaveAccessibleDescription(/in another tab/);
    expect(picker()).toBeDisabled();
    fireEvent.click(upload());
    fireEvent.click(await getCard('participants.csv'));
    await Promise.resolve();
    expect(openPicker).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ignores a dropped file', async () => {
    const host = makeHost(READ_ONLY);
    const importFile = vi.fn(host.resources.importFile);
    renderPage(withResources(host, { importFile }));
    drop(csv('refused.csv'));
    // A drop is read asynchronously, so one that was not ignored would only be
    // imported after this.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(importFile).not.toHaveBeenCalled();
  });

  it('ignores a file from a picker that was open before', async () => {
    const editing = makeHost();
    const replaceFile = vi.fn(editing.resources.replaceFile);
    let access: EditorAccess = { state: 'editing' };
    let notify = () => {};
    let snapshot = editing.protocol.getSnapshot();
    renderPage({
      ...withResources(editing, { replaceFile }),
      protocol: {
        subscribe: (listener) => {
          const previous = notify;
          notify = () => {
            previous();
            listener();
          };
          return () => {};
        },
        getSnapshot: () => {
          if (snapshot.access !== access) snapshot = { ...snapshot, access };
          return snapshot;
        },
      },
    });
    await userEvent.click(
      await findAction('participants.csv', 'Add the missing file'),
    );
    act(() => {
      access = READ_ONLY;
      notify();
    });
    expect(picker()).toBeDisabled();

    choose(csv());
    await Promise.resolve();
    expect(replaceFile).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('an API key', () => {
  it('is shown and can be copied', async () => {
    renderPage(makeHost(READ_ONLY));
    await userEvent.click(await findAction('Mapbox key', 'Preview resource'));
    const dialog = await screen.findByRole('dialog', { name: 'Mapbox key' });
    expect(dialog).toHaveTextContent('pk.test');
    expect(
      within(dialog).getByRole('button', { name: 'Copy API Key' }),
    ).toBeEnabled();
  });

  it('is not shown or copied when the host withholds it', async () => {
    renderPage(
      createMemoryEditorHost({
        protocol: protocolWith({
          key: {
            type: 'apikey',
            name: 'Mapbox key',
            value: ASSET_KEY_PLACEHOLDER,
          },
        }),
      }),
    );
    await userEvent.click(await findAction('Mapbox key', 'Preview resource'));
    const dialog = await screen.findByRole('dialog', { name: 'Mapbox key' });
    expect(dialog).toHaveTextContent('The value of this API key is not shown.');
    expect(dialog).not.toHaveTextContent(ASSET_KEY_PLACEHOLDER);
    expect(
      within(dialog).queryByRole('button', { name: 'Copy API Key' }),
    ).toBeNull();
  });
});
