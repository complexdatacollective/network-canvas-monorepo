import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { ProtocolBuilder } from '../../../ProtocolBuilder.tsx';
import { createInMemoryHost } from '../../../testing/host/createInMemoryHost.ts';
import {
  fixtureProtocolSections,
  fixtureTypeId,
} from '../../../testing/protocolFixture.ts';
import CodebookVariableInlineEditor, {
  type CodebookVariableInlineEditorHandle,
} from '../CodebookVariableInlineEditor.tsx';

const PERSON_TYPE = fixtureTypeId('node', 'person');
const PERSON = sectionId({ kind: 'codebookNode', typeId: PERSON_TYPE });
const NICKNAME = testId('inline editor/nickname');
const TAKEN = testId('inline editor/taken');

const setUp = (props: { typeFixedNote?: string; readOnly?: boolean } = {}) => {
  const all: Record<string, SectionDoc> = fixtureProtocolSections();
  const host = createInMemoryHost({
    sections: {
      ...all,
      [PERSON]: {
        ...all[PERSON],
        variables: {
          [NICKNAME]: {
            name: 'nickname',
            type: 'text',
            component: 'Text',
            validation: { required: true },
          },
          [TAKEN]: { name: 'taken', type: 'number' },
        },
      },
    },
  });
  const drafts = new Set<() => boolean>();
  const onClose = vi.fn();
  const onSaved = vi.fn();
  const openAnother = vi.fn();

  function Row() {
    const editor = useRef<CodebookVariableInlineEditorHandle>(null);
    return (
      <>
        <button
          type="button"
          onClick={() => editor.current?.requestClose(openAnother)}
        >
          Open another
        </button>
        <CodebookVariableInlineEditor
          ref={editor}
          subject={{ entity: 'node', type: PERSON_TYPE }}
          variableId={NICKNAME}
          onClose={onClose}
          onSaved={onSaved}
          {...props}
        >
          <p>Used in two stages</p>
        </CodebookVariableInlineEditor>
      </>
    );
  }
  render(
    <DialogProvider>
      <ProtocolBuilder
        adapter={host.adapter}
        protocolId={host.protocolId}
        dialogDraftRegistrar={(hasDraft) => {
          drafts.add(hasDraft);
          return () => drafts.delete(hasDraft);
        }}
      >
        <Row />
      </ProtocolBuilder>
    </DialogProvider>,
  );
  return {
    user: userEvent.setup(),
    drafts,
    onClose,
    onSaved,
    openAnother,
    stored: () => {
      const variables = host.store.read(PERSON).document.variables;
      return (variables as Record<string, unknown>)[NICKNAME];
    },
  };
};

const nameField = () =>
  screen.findByRole('textbox', { name: /Attribute name/ });

describe('editing an attribute in its row', () => {
  it('writes the change over the attribute and closes', async () => {
    const { user, stored, onSaved, onClose } = setUp();
    const name = await nameField();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByText('Used in two stages')).toBeInTheDocument();

    await user.clear(name);
    await user.type(name, 'short_name');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSaved).toHaveBeenCalledTimes(1);
    // What the editor does not show, it does not change.
    expect(stored()).toEqual({
      name: 'short_name',
      type: 'text',
      component: 'Text',
      validation: { required: true },
    });
  });

  it('keeps the draft and says why when a save is refused', async () => {
    const { user, stored, onClose } = setUp();
    const name = await nameField();

    await user.clear(name);
    await user.type(name, 'taken');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(name).toBeInvalid());
    expect(name).toHaveValue('taken');
    expect(name).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
    expect(stored()).toMatchObject({ name: 'nickname' });
  });

  it('closes without asking when nothing was changed', async () => {
    const { user, onClose, openAnother } = setUp();
    await nameField();

    await user.click(screen.getByRole('button', { name: 'Open another' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(openAnother).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding a change, and forgets what was asked for when editing goes on', async () => {
    const { user, drafts, onClose, openAnother } = setUp();
    const name = await nameField();
    const hostSeesUnsavedWork = () =>
      [...drafts].some((hasDraft) => hasDraft());
    expect(hostSeesUnsavedWork()).toBe(false);
    await user.type(name, '_2');
    expect(hostSeesUnsavedWork()).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Open another' }));
    await user.click(
      await screen.findByRole('button', { name: 'Keep editing' }),
    );
    expect(name).toHaveValue('nickname_2');
    expect(openAnother).not.toHaveBeenCalled();

    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(openAnother).not.toHaveBeenCalled();
  });

  it('shows a fixed type with the reason, and offers no other', async () => {
    setUp({ typeFixedNote: 'The attribute is in use.' });
    await nameField();

    const type = screen.getByRole('textbox', { name: /Attribute type/ });
    expect(type).toHaveValue('Text');
    expect(type).toHaveAttribute('readonly');
    expect(type).toHaveAccessibleDescription(/The attribute is in use\./);
  });

  it('offers every type where the type is not fixed', async () => {
    setUp();
    await nameField();

    expect(
      screen.getByRole('combobox', { name: /Attribute type/ }),
    ).toBeEnabled();
  });

  it('is not an open editor to the host while it can only be read', async () => {
    const { drafts } = setUp({ readOnly: true });
    expect(await nameField()).toHaveAttribute('readonly');
    expect(drafts.size).toBe(0);
    const save = screen.getByRole('button', { name: 'Save changes' });
    // It can be reached, so that a screen reader can read why it is unavailable.
    expect(save).toBeEnabled();
    expect(save).toHaveAttribute('aria-disabled', 'true');
  });
});
