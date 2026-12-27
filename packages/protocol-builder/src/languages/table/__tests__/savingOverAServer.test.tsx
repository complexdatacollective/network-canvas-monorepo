import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import type { ProtocolOperation } from '@codaco/protocol-builder-core/operations/types';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';

import type {
  EditOutcome,
  EditorAccess,
  ProtocolSnapshot,
} from '../../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../../testing/memoryEditorHost.tsx';
import {
  closedCell,
  closedCellOnceLeft,
  openCell,
  pressUndo,
  renderTranslationTable,
} from './renderTranslationTable.tsx';

const WELCOME_ID = createProtocolObjectId();

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr', 'es'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: WELCOME_ID,
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Hello' },
    },
    {
      id: createProtocolObjectId(),
      type: 'Information',
      label: 'Thanks',
      content: { en: 'Goodbye' },
    },
  ],
};

const cell = (stage: string, language: string) =>
  new RegExp(`^Stage · ${stage} · .*\\bConfigure content ${language}$`);

const contentOf = (host: MemoryEditorHost, index: number) => {
  const stage = host.protocol.getSnapshot().protocol.stages[index];
  return stage?.type === 'Information' ? stage.content : undefined;
};

const NOT_SAVED =
  'The translations could not be saved, so nothing was changed. Your translations are still in the table. Try again.';

const SAVED_EARLIER =
  /^The translations that were in the table when you selected Save are now saved\./;

type Edit = MemoryEditorHost['edit'];

/** A table whose first save goes through `firstSave`, and the rest through. */
const renderOverServer = (firstSave: (save: Edit) => Edit) => {
  const memory = createMemoryEditorHost({ protocol });
  const edit = vi.fn<Edit>(memory.edit);
  edit.mockImplementationOnce(firstSave(memory.edit));
  return {
    ...renderTranslationTable(protocol, { host: { ...memory, edit } }),
    edit,
  };
};

const saveButton = () => screen.getByRole('button', { name: 'Save' });

describe('saving the translation table over a server', () => {
  it('keeps every typed value when the save fails, says that nothing was saved, and saves them on the next attempt', async () => {
    const { host, onSaved, user } = renderOverServer(
      () => () => Promise.resolve({ status: 'failed', retryable: true }),
    );
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    await user.type(await openCell(user, cell('Thanks', 'Spanish')), 'Adiós');

    await user.click(saveButton());

    expect(await screen.findByText(NOT_SAVED)).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
    expect(host.protocol.getSnapshot().protocol).toBe(protocol);
    expect(
      await closedCellOnceLeft(cell('Welcome', 'French')),
    ).toHaveAccessibleDescription('Bonjour');
    expect(
      await closedCellOnceLeft(cell('Thanks', 'Spanish')),
    ).toHaveAccessibleDescription('Adiós');

    await user.click(saveButton());

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(screen.queryByText(NOT_SAVED)).not.toBeInTheDocument();
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Bonjour' });
    expect(contentOf(host, 1)).toEqual({ en: 'Goodbye', es: 'Adiós' });
  });

  it('withdraws a failed save when the person takes the change back', async () => {
    const withdraw = vi.fn();
    const { edit, onSaved, user } = renderOverServer(
      () => () =>
        Promise.resolve({ status: 'failed', retryable: true, withdraw }),
    );
    const editor = await openCell(user, cell('Welcome', 'French'));
    await user.type(editor, 'Bonjour');
    await user.click(saveButton());
    expect(await screen.findByText(NOT_SAVED)).toBeInTheDocument();
    expect(withdraw).not.toHaveBeenCalled();

    await pressUndo(user, await openCell(user, cell('Welcome', 'French')));
    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(edit).toHaveBeenCalledOnce();
    expect(withdraw).toHaveBeenCalledOnce();
  });

  it('withdraws a failed save when the table closes', async () => {
    const withdraw = vi.fn();
    const { user } = renderOverServer(
      () => () =>
        Promise.resolve({ status: 'failed', retryable: true, withdraw }),
    );
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    await user.click(saveButton());
    expect(await screen.findByText(NOT_SAVED)).toBeInTheDocument();
    cleanup();
    expect(withdraw).toHaveBeenCalledOnce();
  });

  it('keeps another person’s change to the same string when the protocol changes during the save', async () => {
    const { edit, host, onSaved, user } = renderOverServer(
      (save) => async () => {
        await save({
          type: 'setLocalizedStrings',
          updates: [
            {
              path: ['stages', 0, 'content'],
              value: { en: 'Hello', es: 'Hola' },
            },
          ],
          definitions: [],
        });
        return {
          status: 'refused',
          refusal: { kind: 'language', reason: 'blank-text' },
        };
      },
    );
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');

    await user.click(saveButton());

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(edit).toHaveBeenCalledTimes(2);
    expect(contentOf(host, 0)).toEqual({
      en: 'Hello',
      es: 'Hola',
      fr: 'Bonjour',
    });
  });

  it('waits for a slow save, stays open with what was typed meanwhile, and says what was saved', async () => {
    let finish: () => void = () => undefined;
    const { host, onSaved, user } = renderOverServer(
      (save) => (operation) =>
        new Promise<EditOutcome>((resolve) => {
          finish = () => resolve(save(operation));
        }),
    );
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    await user.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeDisabled());
    expect(onSaved).not.toHaveBeenCalled();

    await user.type(
      await openCell(user, cell('Thanks', 'French')),
      'Au revoir',
    );
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    await waitFor(() => expect(saveButton()).toBeEnabled());

    expect(screen.getByText(SAVED_EARLIER)).toBeVisible();
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Bonjour' });
    expect(contentOf(host, 1)).toEqual({ en: 'Goodbye' });
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(contentOf(host, 1)).toEqual({ en: 'Goodbye', fr: 'Au revoir' });
    expect(screen.queryByText(SAVED_EARLIER)).not.toBeInTheDocument();
  });

  const byPerson: EditorAccess = {
    state: 'readOnly',
    reason: { kind: 'person', displayName: Redacted.make('Example Person') },
  };

  /**
   * A table that can be edited until `setAccess` is called. `editElsewhere`
   * changes the protocol as another person does.
   */
  const renderUntilAccessIsLost = () => {
    const memory = createMemoryEditorHost({ protocol });
    let snapshot = memory.protocol.getSnapshot();
    const listeners = new Set<() => void>();
    const rendered = renderTranslationTable(protocol, {
      host: {
        ...memory,
        protocol: {
          getSnapshot: () => snapshot,
          subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
        },
      },
    });
    const show = (next: Partial<ProtocolSnapshot>) => {
      snapshot = { ...snapshot, ...next };
      for (const listener of listeners) listener();
    };
    memory.protocol.subscribe(() =>
      show({ protocol: memory.protocol.getSnapshot().protocol }),
    );
    return {
      ...rendered,
      setAccess: (access: EditorAccess) => act(() => show({ access })),
      editElsewhere: async (operation: ProtocolOperation) => {
        await act(() => memory.edit(operation));
      },
    };
  };

  const writeFrench = (stage: number, fr: string): ProtocolOperation => ({
    type: 'setLocalizedStrings',
    updates: [
      { path: ['stages', stage, 'content'], value: { en: 'Hello', fr } },
    ],
    definitions: [],
  });

  const CHANGED_ELSEWHERE =
    /This translation was changed after you started to edit it\. The protocol now contains “Salut de Ben”\./;

  /** Bonjour is typed, and somebody else writes another translation. */
  const renderChangedElsewhere = async () => {
    const rendered = renderUntilAccessIsLost();
    const { user, setAccess, editElsewhere } = rendered;
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    setAccess(byPerson);
    await editElsewhere(writeFrench(0, 'Salut de Ben'));
    setAccess({
      state: 'readOnly',
      reason: { kind: 'unavailable' },
      startEditing: () => setAccess({ state: 'editing' }),
    });
    await user.click(screen.getByRole('button', { name: 'Start editing' }));
    await user.click(saveButton());
    expect(await screen.findByText(CHANGED_ELSEWHERE)).toBeVisible();
    return rendered;
  };

  it.each<[string, EditorAccess, string]>([
    [
      'the person who is editing',
      byPerson,
      'Nothing was saved, because Example Person is editing this protocol.',
    ],
    [
      'the application’s own reason',
      {
        state: 'readOnly',
        reason: { kind: 'ownOtherTab' },
        saveRefusal: 'Saved somewhere else.',
      },
      'Saved somewhere else.',
    ],
  ])(
    'refuses to save what was typed before the protocol could only be read, naming %s',
    async (_, access, sentence) => {
      const { host, setAccess, onSaved, user } = renderUntilAccessIsLost();
      await user.type(
        await openCell(user, cell('Welcome', 'French')),
        'Bonjour',
      );

      setAccess(access);
      await user.click(saveButton());

      expect(await screen.findByText(sentence)).toBeInTheDocument();
      expect(onSaved).not.toHaveBeenCalled();
      expect(host.operations).toEqual([]);
      expect(
        await closedCellOnceLeft(cell('Welcome', 'French')),
      ).toHaveAccessibleDescription(/^Bonjour/);
    },
  );

  it('offers to start editing again when nobody is editing, and then saves what was typed', async () => {
    const { host, setAccess, onSaved, user } = renderUntilAccessIsLost();
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    const startEditing = vi.fn(() => setAccess({ state: 'editing' }));

    setAccess({
      state: 'readOnly',
      reason: { kind: 'unavailable' },
      startEditing,
    });
    expect(
      screen.getByText('You are not editing this protocol at the moment.', {
        selector: '[role=status] *',
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start editing' }));

    expect(startEditing).toHaveBeenCalledOnce();
    expect(
      screen.queryByRole('button', { name: 'Start editing' }),
    ).not.toBeInTheDocument();
    expect(saveButton()).toHaveFocus();
    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(host.operations).toHaveLength(1);
  });

  it('shows another person’s change to the same translation, and replaces it only when Save is selected again', async () => {
    const { host, onSaved, user } = await renderChangedElsewhere();
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Salut de Ben' });
    expect(onSaved).not.toHaveBeenCalled();

    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Bonjour' });
  });

  it('asks again when the translation changes again before the second save', async () => {
    const { editElsewhere, host, onSaved, user } =
      await renderChangedElsewhere();
    await editElsewhere(writeFrench(0, 'Coucou'));
    await user.click(saveButton());
    expect(
      await screen.findByText(/The protocol now contains “Coucou”/),
    ).toBeVisible();
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Coucou' });
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps another person’s change when the person takes back their own', async () => {
    const { host, onSaved, user } = await renderChangedElsewhere();
    const editor = await openCell(user, cell('Welcome', 'French'));
    await pressUndo(user, editor);
    expect(editor).toHaveTextContent('Salut de Ben');
    await user.click(saveButton());

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Salut de Ben' });
  });

  it('does not ask when another person wrote the same translation or changed another cell', async () => {
    const { editElsewhere, host, onSaved, user } = renderUntilAccessIsLost();
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    await user.type(
      await openCell(user, cell('Thanks', 'French')),
      'Au revoir',
    );
    await editElsewhere(writeFrench(0, 'Bonjour'));
    await editElsewhere({
      type: 'setLocalizedStrings',
      updates: [
        {
          path: ['stages', 1, 'content'],
          value: { en: 'Goodbye', es: 'Adiós' },
        },
      ],
      definitions: [],
    });
    await user.click(saveButton());

    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Bonjour' });
    expect(contentOf(host, 1)).toEqual({
      en: 'Goodbye',
      es: 'Adiós',
      fr: 'Au revoir',
    });
  });

  it('says that a translation was removed by another person before it is written again', async () => {
    const { editElsewhere, host, onSaved, user } = renderUntilAccessIsLost();
    await editElsewhere(writeFrench(0, 'Bonjour'));
    await user.type(await openCell(user, cell('Welcome', 'French')), ' à tous');
    await editElsewhere({
      type: 'setLocalizedStrings',
      updates: [{ path: ['stages', 0, 'content'], value: { en: 'Hello' } }],
      definitions: [],
    });
    await user.click(saveButton());
    expect(
      await screen.findByText(/This translation was removed from the protocol/),
    ).toBeVisible();
    expect(contentOf(host, 0)).toEqual({ en: 'Hello' });
    await user.click(saveButton());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(contentOf(host, 0)).toEqual({ en: 'Hello', fr: 'Bonjour à tous' });
  });

  it('does not write a translation to another stage without asking after the stages have moved', async () => {
    const { editElsewhere, host, onSaved, user } = renderUntilAccessIsLost();
    await user.type(await openCell(user, cell('Welcome', 'French')), 'Bonjour');
    await editElsewhere({
      type: 'moveStage',
      stageId: WELCOME_ID,
      beforeStageId: null,
    });
    await user.click(saveButton());
    expect(
      await screen.findByText(/this row now contains a different string/),
    ).toBeVisible();
    expect(contentOf(host, 0)).toEqual({ en: 'Goodbye' });
    expect(contentOf(host, 1)).toEqual({ en: 'Hello' });
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('does not offer to start editing while another person is editing', async () => {
    const { setAccess } = renderUntilAccessIsLost();
    setAccess(byPerson);
    expect(
      screen.queryByRole('button', { name: 'Start editing' }),
    ).not.toBeInTheDocument();
  });

  it('keeps what was typed when the protocol can no longer be changed, and opens no other cell', async () => {
    const { host, setAccess, user } = renderUntilAccessIsLost();
    const editor = await openCell(user, cell('Welcome', 'French'));
    await user.type(editor, 'Bonjour');

    setAccess(byPerson);

    expect(editor).toHaveFocus();
    expect(
      screen.getByText(/Example Person is editing this protocol/, {
        selector: '[role=status] *',
      }),
    ).toBeInTheDocument();
    await user.click(closedCell(cell('Thanks', 'French')));
    expect(
      await closedCellOnceLeft(cell('Welcome', 'French')),
    ).toHaveAccessibleDescription(/^Bonjour .*Example Person is editing/);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(host.operations).toEqual([]);
  });

  it('cannot be changed while the protocol can only be read, and says why', async () => {
    const { host, onSaved, user } = renderTranslationTable(protocol, {
      host: createMemoryEditorHost({ protocol, access: byPerson }),
    });
    expect(
      screen.getByText(/Example Person is editing this protocol/, {
        selector: '[role=status] *',
      }),
    ).toBeInTheDocument();
    for (const control of [
      saveButton(),
      closedCell(cell('Welcome', 'French')),
    ]) {
      expect(control).toHaveAttribute('aria-disabled', 'true');
      expect(control).toHaveAccessibleDescription(
        /Example Person is editing this protocol/,
      );
      await user.click(control);
      expect(control).toHaveFocus();
    }
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing was saved/)).not.toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
    expect(host.operations).toEqual([]);
  });
});
