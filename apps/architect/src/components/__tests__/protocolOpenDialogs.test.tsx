import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import type { ProtocolOpenResult } from '~/ducks/modules/userActions/userActions';
import { ArchitectI18nProvider } from '~/i18n/ArchitectI18nProvider';

import { showProtocolOpenResultDialog } from '../protocolOpenDialogs';

vi.unmock('@codaco/fresco-ui/dialogs/useDialog');

const bundled = vi.hoisted(() => ({
  current: null as { version: string; path: '/v8/' } | null,
}));

vi.mock('~/utils/legacyArchitect', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/legacyArchitect')>()),
  getBundledLegacyArchitect: () => bundled.current,
}));

const result: ProtocolOpenResult = {
  status: 'migration-required',
  protocolSchemaVersion: 7,
  targetSchemaVersion: 9,
  migrationNotes: [],
};

const approve = vi.fn(async () => {});
const keep = vi.fn(async () => {});

const openWith = async (
  offerKeep: boolean,
  shown: ProtocolOpenResult = result,
) => {
  function Launcher() {
    const { openDialog } = useDialog();
    return (
      <button
        onClick={() => {
          void showProtocolOpenResultDialog({
            result: shown,
            openDialog,
            onApproveMigration: approve,
            onKeepLegacy: offerKeep ? keep : undefined,
          });
        }}
      >
        Open protocol
      </button>
    );
  }
  render(
    <ArchitectI18nProvider>
      <DialogProvider>
        <Launcher />
      </DialogProvider>
    </ArchitectI18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Open protocol' }));
  return await screen.findByRole('dialog');
};

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  bundled.current = null;
  approve.mockClear();
  keep.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the migration-required dialog', () => {
  it('offers to keep editing in Architect 8 when it is bundled, leading with the upgrade', async () => {
    bundled.current = { version: '8.5.0', path: '/v8/' };
    const dialog = await openWith(true);

    expect(
      within(dialog).getByRole('heading', {
        name: 'How do you want to open this protocol?',
      }),
    ).toBeVisible();
    expect(dialog).toHaveTextContent(
      'You can either open and edit it as normal, or you can upgrade it to the latest version',
    );
    expect(dialog).toHaveTextContent(
      'Please note: upgrading may change the interview experience for participants',
    );
    expect(dialog).toHaveTextContent(
      'Upgrading creates a separate copy of your protocol and opens it. Your original protocol will not be changed.',
    );
    const upgrade = within(dialog).getByRole('button', {
      name: 'Upgrade to schema 9',
    });
    await waitFor(() => expect(upgrade).toHaveFocus());

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Keep editing as schema 8' }),
    );

    await waitFor(() => expect(keep).toHaveBeenCalledOnce());
    expect(approve).not.toHaveBeenCalled();
  });

  it('upgrades on the primary action', async () => {
    bundled.current = { version: '8.5.0', path: '/v8/' };
    const dialog = await openWith(true);

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Upgrade to schema 9' }),
    );

    await waitFor(() => expect(approve).toHaveBeenCalledOnce());
    expect(keep).not.toHaveBeenCalled();
  });

  it('offers only the upgrade when Architect 8 is not bundled', async () => {
    const dialog = await openWith(true);

    expect(
      within(dialog).getByRole('heading', { name: 'Upgrade to continue' }),
    ).toBeVisible();
    expect(
      within(dialog).queryByRole('button', {
        name: 'Keep editing as schema 8',
      }),
    ).not.toBeInTheDocument();
    expect(dialog).not.toHaveTextContent('Architect 8');
    expect(dialog).toHaveTextContent(
      'You can upgrade it to the latest version',
    );
    expect(dialog).not.toHaveTextContent('open and edit it as normal');
  });

  it('offers only the upgrade when the caller has nothing to keep', async () => {
    bundled.current = { version: '8.5.0', path: '/v8/' };
    const dialog = await openWith(false);

    expect(
      within(dialog).queryByRole('button', {
        name: 'Keep editing as schema 8',
      }),
    ).not.toBeInTheDocument();
  });

  it('does nothing when cancelled', async () => {
    bundled.current = { version: '8.5.0', path: '/v8/' };
    const dialog = await openWith(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(approve).not.toHaveBeenCalled();
    expect(keep).not.toHaveBeenCalled();
  });
});

describe('the validation-error dialog', () => {
  it('lists what an upgrade refused, and how to correct it', async () => {
    const dialog = await openWith(false, {
      status: 'validation-error',
      message: 'Stage “Friends”, prompt 1: This wording cannot be blank.',
      failure: {
        reason: 'refused-content',
        problems: [
          {
            path: ['stages', 2, 'prompts', 0, 'text'],
            place: 'Stage “Friends”, prompt 1',
            message: 'This wording cannot be blank.',
          },
        ],
      },
    });

    expect(
      within(dialog).getByRole('heading', {
        name: 'Protocol Validation Failed',
      }),
    ).toBeVisible();
    expect(dialog).toHaveTextContent(
      'In the version of Architect that was used to make the protocol, correct each problem listed, then open the protocol again.',
    );
    expect(
      within(dialog).getByRole('list', { name: 'Stage “Friends”, prompt 1' }),
    ).toHaveTextContent('This wording cannot be blank.');
  });

  it('names the stage of each problem, and never shows the technical details', async () => {
    const dialog = await openWith(false, {
      status: 'validation-error',
      message: 'stages.0.prompts.1.text: This wording cannot be blank.',
      failure: {
        reason: 'issues',
        protocol: { stages: [{ id: 'friends', label: 'Friends' }] },
        issues: [
          {
            code: 'custom',
            path: ['stages', 0, 'prompts', 1, 'text'],
            message: 'This wording cannot be blank.',
          },
        ],
      },
    });

    expect(
      within(dialog).getByRole('heading', {
        name: 'Protocol Validation Failed',
      }),
    ).toBeVisible();
    const problems = within(dialog).getByRole('list', {
      name: 'Stage 1: Friends',
    });
    expect(problems).toHaveTextContent('Prompt 2');
    expect(problems).toHaveTextContent('This wording cannot be blank.');
    expect(dialog).not.toHaveTextContent('stages.0');
    expect(
      within(dialog).getByRole('button', { name: 'Copy technical details' }),
    ).toBeVisible();
  });

  it('names both schema versions when they are the problem', async () => {
    const dialog = await openWith(false, {
      status: 'validation-error',
      message: 'Sketch sent a schema 8 protocol',
      failure: { reason: 'schema-version', found: 8, expected: 9 },
    });

    expect(dialog).toHaveTextContent(
      'it uses schema version 8 and Architect expected schema version 9',
    );
    expect(dialog).not.toHaveTextContent('Sketch sent');
  });
});
