import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ListedProtocol } from '~/queries/protocolSummary';

import ProtocolsList from '../ProtocolsList';
import { exampleTemplates } from '../testing/exampleTemplates';
import {
  ana,
  care,
  healthStudy,
  isolation,
  transnational,
  viewer,
} from '../testing/listedProtocols';
import ShowInFresco from '../testing/ShowInFresco';

const {
  push,
  startDraft,
  duplicateProtocol,
  createBlankProtocol,
  importProtocols,
  writeText,
  getDeletionSummary,
} = vi.hoisted(() => ({
  push: vi.fn(),
  startDraft: vi.fn(),
  duplicateProtocol: vi.fn(),
  createBlankProtocol: vi.fn(),
  importProtocols: vi.fn(),
  writeText: vi.fn<(text: string) => Promise<void>>(),
  getDeletionSummary: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => '/dashboard/protocols',
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/createProtocol', () => ({
  startDraft,
  duplicateProtocol,
  createBlankProtocol,
  createProtocolFromTemplate: vi.fn(),
}));
vi.mock('~/actions/protocols', () => ({
  getDeletionSummary,
  deleteProtocols: vi.fn(),
}));
vi.mock('~/hooks/useProtocolImport', () => ({
  useProtocolImport: () => ({ importProtocols, dialogs: null }),
}));

const show = (
  protocols: readonly ListedProtocol[],
  { allowAnonymousRecruitment = true } = {},
) =>
  render(
    <ShowInFresco>
      <ProtocolsList
        protocols={protocols}
        viewerId={viewer.userId}
        allowAnonymousRecruitment={allowAnonymousRecruitment}
        storageReady
        templates={exampleTemplates}
      />
    </ShowInFresco>,
  );

const rowOf = ({ name }: ListedProtocol) => {
  const row = screen
    .getAllByRole('listitem')
    .find((each) => within(each).queryByRole('link', { name }));
  if (!row) throw new Error(`${name} is not in the list`);
  return within(row);
};

const openMenuOf = async (protocol: ListedProtocol) => {
  fireEvent.click(
    rowOf(protocol).getByRole('button', {
      name: `Actions for ${protocol.name}`,
    }),
  );
  return within(await screen.findByRole('menu'));
};

beforeEach(() => {
  vi.resetAllMocks();
  writeText.mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});

describe('the list of protocols', () => {
  it('shows one row for all the versions of a protocol', () => {
    show([transnational, care, isolation, healthStudy]);

    expect(
      screen.getAllByRole('link', { name: 'Transnational Networks' }),
    ).toHaveLength(1);
    expect(screen.getByText('4 protocols')).toBeVisible();

    const row = rowOf(transnational);
    expect(row.getByRole('img', { name: 'Version 3' })).toBeVisible();
    expect(row.getByText('Live')).toBeVisible();
    expect(row.getByText(`${ana.username} is editing`)).toBeVisible();
    expect(row.getByText('41')).toBeVisible();
    expect(row.getByText('6 in progress')).toBeVisible();
  });

  it('says that a protocol is a draft or has an older schema', () => {
    show([isolation, healthStudy]);

    const draft = rowOf(isolation);
    expect(draft.getByText('Draft')).toBeVisible();
    expect(draft.getByText('Not published yet')).toBeVisible();
    expect(draft.queryByText('Live')).not.toBeInTheDocument();

    const older = rowOf(healthStudy);
    expect(older.getByText('Schema 8')).toBeVisible();
    expect(older.getByText('All completed')).toBeVisible();
    expect(older.queryByText('Draft')).not.toBeInTheDocument();
  });

  it('finds protocols by name', () => {
    show([transnational, care]);
    const search = screen.getByRole('searchbox', { name: 'Find a protocol' });

    fireEvent.change(search, { target: { value: 'support' } });
    expect(screen.getByText('1 protocol')).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'Transnational Networks' }),
    ).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nothing' } });
    expect(screen.getByText('No protocols match “nothing”.')).toBeVisible();
  });
});

describe('the actions of a protocol', () => {
  it('leads to the draft, which another person can be editing', () => {
    show([transnational, { ...isolation }]);

    expect(
      rowOf(transnational).getByRole('link', {
        name: 'View the draft of Transnational Networks',
      }),
    ).toHaveAttribute(
      'href',
      '/dashboard/protocols/transnational/draft/stages',
    );
    expect(
      rowOf(isolation).getByRole('link', {
        name: 'Edit the draft of Social Connection & Isolation',
      }),
    ).toHaveAttribute('href', '/dashboard/protocols/isolation/draft/stages');
  });

  it('starts a draft for a protocol that has none, and opens it', async () => {
    startDraft.mockResolvedValue({ status: 'open' });
    show([care]);

    fireEvent.click(
      rowOf(care).getByRole('button', { name: 'Edit Care & Support Networks' }),
    );

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        '/dashboard/protocols/care/draft/stages',
      ),
    );
    expect(startDraft).toHaveBeenCalledExactlyOnceWith('care');
  });

  it('says so when a draft cannot be started', async () => {
    startDraft.mockRejectedValue(new Error('down'));
    show([care]);
    fireEvent.click(
      rowOf(care).getByRole('button', { name: 'Edit Care & Support Networks' }),
    );
    expect(
      await screen.findByText('The protocol cannot be edited now'),
    ).toBeVisible();
    expect(push).not.toHaveBeenCalled();
  });

  it('offers to upgrade a schema 8 protocol before it is edited', () => {
    show([healthStudy]);
    expect(
      rowOf(healthStudy).getByRole('link', { name: 'Edit Health Study 2024' }),
    ).toHaveAttribute(
      'href',
      '/dashboard/protocols/health/v1/stages?dialog=upgrade',
    );
    expect(startDraft).not.toHaveBeenCalled();
  });

  it('copies the participant link, which is that of every version', async () => {
    show([transnational]);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Copy participant link for Transnational Networks',
      }),
    );
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      `${window.location.origin}/onboard/transnational`,
    );
    expect(await screen.findByText('URL copied to clipboard!')).toBeVisible();
  });

  it('does not copy the link of a protocol that is not published, and says why', () => {
    show([isolation]);
    const button = screen.getByRole('button', {
      name: 'Copy participant link for Social Connection & Isolation',
    });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(
      'Participants can use the link after you publish the protocol.',
    );
    fireEvent.click(button);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('has no participant link where anonymous participants are not allowed', async () => {
    show([transnational], { allowAnonymousRecruitment: false });
    expect(
      screen.queryByRole('button', { name: /Copy participant link/ }),
    ).not.toBeInTheDocument();
    const menu = await openMenuOf(transnational);
    expect(
      menu.queryByRole('menuitem', { name: /Copy participant link/ }),
    ).not.toBeInTheDocument();
  });

  it('duplicates a protocol', async () => {
    duplicateProtocol.mockResolvedValue({
      status: 'created',
      lineageId: 'copy',
      name: 'Care & Support Networks (copy)',
    });
    show([care]);
    const menu = await openMenuOf(care);
    fireEvent.click(
      menu.getByRole('menuitem', { name: 'Duplicate as a new protocol' }),
    );
    expect(
      await screen.findByText(
        '“Care & Support Networks (copy)” is a new protocol.',
      ),
    ).toBeVisible();
    expect(duplicateProtocol).toHaveBeenCalledExactlyOnceWith('care');
  });

  it('does not duplicate a schema 8 protocol without a draft, and says why', async () => {
    show([healthStudy]);
    const menu = await openMenuOf(healthStudy);
    const item = menu.getByRole('menuitem', { name: /Duplicate/ });
    expect(item).toHaveTextContent('Upgrade the protocol first');
    fireEvent.click(item);
    expect(duplicateProtocol).not.toHaveBeenCalled();
  });

  it('asks before it deletes, with the id of the protocol', async () => {
    getDeletionSummary.mockResolvedValue([]);
    show([transnational]);
    const menu = await openMenuOf(transnational);
    fireEvent.click(menu.getByRole('menuitem', { name: 'Delete protocol' }));
    expect(
      await screen.findByRole('dialog', {
        name: 'Delete Transnational Networks?',
      }),
    ).toBeVisible();
    expect(getDeletionSummary).toHaveBeenCalledExactlyOnceWith([
      'transnational',
    ]);
  });
});

describe('adding protocols', () => {
  const file = new File(['x'], 'study.netcanvas');
  const dropOnPage = (dropped: File) => {
    const dataTransfer = {
      files: [dropped],
      items: [{ kind: 'file', type: dropped.type, getAsFile: () => dropped }],
      types: ['Files'],
    };
    fireEvent.dragEnter(document.body, { dataTransfer });
    fireEvent.drop(screen.getByText('Drop the file here to import it'), {
      dataTransfer,
    });
  };

  it('ignores a dragged link', () => {
    show([care]);
    fireEvent.dragEnter(screen.getByRole('list'), {
      dataTransfer: { items: [], files: [], types: ['text/uri-list'] },
    });
    expect(
      screen.queryByText('Drop the file here to import it'),
    ).not.toBeInTheDocument();
  });

  it('imports a file that is dropped on the page', async () => {
    show([care]);
    dropOnPage(file);
    await waitFor(() => expect(importProtocols).toHaveBeenCalledOnce());
    expect(
      screen.queryByText('Drop the file here to import it'),
    ).not.toBeInTheDocument();
    // A second argument would name a protocol to import the file into.
    expect(importProtocols.mock.calls[0]).toEqual([[file]]);
  });

  it('refuses a dropped file of another type, and says so', async () => {
    show([care]);
    dropOnPage(new File(['x'], 'notes.txt'));
    expect(await screen.findByText('This file was not imported')).toBeVisible();
    expect(importProtocols).not.toHaveBeenCalled();
  });

  it('creates a protocol and opens its draft', async () => {
    createBlankProtocol.mockResolvedValue({
      status: 'created',
      lineageId: 'new',
      name: 'Friends',
    });
    show([care]);
    fireEvent.click(screen.getByRole('button', { name: 'New protocol' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByRole('textbox', { name: /Protocol name/i }), {
      target: { value: 'Friends' },
    });
    fireEvent.click(dialog.getByRole('button', { name: /Create protocol/i }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        '/dashboard/protocols/new/draft/stages',
      ),
    );
    expect(createBlankProtocol).toHaveBeenCalledExactlyOnceWith({
      name: 'Friends',
      locales: ['en'],
      defaultLocale: 'en',
    });
  });

  it('offers the four ways to begin when there is no protocol', () => {
    show([]);
    for (const name of [
      'Create a new protocol',
      'Start from a template',
      'Explore the sample protocol',
      'Import a protocol',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeVisible();
    }
    expect(
      screen.queryByRole('searchbox', { name: 'Find a protocol' }),
    ).not.toBeInTheDocument();
  });
});
