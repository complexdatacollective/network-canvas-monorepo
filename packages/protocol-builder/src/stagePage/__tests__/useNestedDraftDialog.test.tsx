import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { FormWithoutProvider } from '@codaco/fresco-ui/form/Form';
import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';

import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../../testing/protocolFixture.ts';
import { createNestedDraftRegistry } from '../nestedDrafts.ts';
import { useNestedDraftDialog } from '../useNestedDraftDialog.ts';

function NameDialog({ onClosed }: Readonly<{ onClosed: () => void }>) {
  const [open, setOpen] = useState(true);
  const { requestClose } = useNestedDraftDialog({
    open,
    onClose: () => {
      setOpen(false);
      onClosed();
    },
  });
  return (
    <Dialog open={open} closeDialog={requestClose} title="Rename">
      <FormWithoutProvider onSubmit={() => ({ success: true })}>
        <Field name="name" label="Name" component={InputField} />
      </FormWithoutProvider>
      <button type="button" onClick={requestClose}>
        Cancel
      </button>
    </Dialog>
  );
}

const openDialog = async () => {
  const onClosed = vi.fn();
  const registry = createNestedDraftRegistry();
  render(
    <DialogProvider>
      <EditorHostProvider
        host={createMemoryEditorHost({ protocol: fixtureProtocol() })}
        nestedDrafts={registry}
      >
        <FormStoreProvider>
          <NameDialog onClosed={onClosed} />
        </FormStoreProvider>
      </EditorHostProvider>
    </DialogProvider>,
  );
  const dialog = await screen.findByRole('dialog', { name: 'Rename' });
  return {
    onClosed,
    registry,
    user: userEvent.setup(),
    cancel: within(dialog).getByRole('button', { name: 'Cancel' }),
    name: within(dialog).getByRole('textbox', { name: 'Name' }),
  };
};

describe('useNestedDraftDialog', () => {
  it('closes at once with nothing to lose', async () => {
    const { user, cancel, onClosed, registry } = await openDialog();
    expect(registry.hasOpen()).toBe(true);
    expect(registry.hasDirty()).toBe(false);

    await user.click(cancel);

    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Unsaved Changes')).toBeNull();
    await waitFor(() => expect(registry.hasOpen()).toBe(false));
  });

  it('asks before Cancel discards changes', async () => {
    const { user, cancel, name, onClosed, registry } = await openDialog();
    await user.type(name, 'Anna');
    expect(registry.hasDirty()).toBe(true);

    await user.click(cancel);
    const question = await screen.findByRole('dialog', {
      name: 'Unsaved Changes',
    });
    expect(onClosed).not.toHaveBeenCalled();

    await user.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByText('Unsaved Changes')).toBeNull(),
    );
    expect(onClosed).not.toHaveBeenCalled();
    expect(name).toHaveValue('Anna');

    await user.click(cancel);
    await user.click(
      await screen.findByRole('button', { name: 'Close Without Saving' }),
    );
    await waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1));
    expect(registry.hasDirty()).toBe(false);
  });
});
