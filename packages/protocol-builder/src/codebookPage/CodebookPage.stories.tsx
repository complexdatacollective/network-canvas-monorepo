import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';

import type { EditorAccess } from '../host/editorHost.ts';
import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import CodebookPage from './CodebookPage.tsx';

function CodebookPageExample({ access }: Readonly<{ access: EditorAccess }>) {
  const [host] = useState(() =>
    createMemoryEditorHost({ protocol: fixtureProtocol(), access }),
  );
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <main className="p-6">
          <CodebookPage undoScope="whileEditing" />
        </main>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Pages/Codebook',
  component: CodebookPageExample,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof CodebookPageExample>;

export default meta;

type Story = StoryObj<typeof meta>;

/** An attribute opens in its row, and is saved there. */
export const Editing: Story = {
  args: { access: { state: 'editing' } },
  play: async ({ canvas, userEvent }) => {
    const [row] = canvas.getAllByRole('button', { name: /^Edit attribute / });
    if (row === undefined) throw new Error('The page has no attributes.');
    await userEvent.click(row);
    const name = await canvas.findByRole('textbox', { name: 'Attribute name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'renamed_here');
    await userEvent.click(canvas.getByRole('button', { name: 'Save changes' }));
    await expect(
      await canvas.findByRole('button', {
        name: 'Edit attribute renamed_here',
      }),
    ).toBeVisible();
  },
};

/** What uses a type is listed, and each stage in the list is a link. */
export const Usage: Story = {
  args: { access: { state: 'editing' } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const [uses] = canvas.getAllByRole('button', { name: /^used in / });
    if (uses === undefined) throw new Error('Nothing is used.');
    await userEvent.click(uses);
    const list = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'Used in',
      }),
    );
    await waitFor(() => expect(list.getAllByRole('link')[0]).toBeVisible());
  },
};

/** Another person is editing, so nothing can be changed. */
export const ReadOnly: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'person', displayName: Redacted.make('Ada') },
    },
  },
  play: async ({ canvas, canvasElement }) => {
    const create = canvas.getByRole('button', { name: 'Create node type' });
    create.focus();
    await expect(create).toHaveFocus();
    await expect(create).toHaveAttribute('aria-disabled', 'true');
    await expect(create).toHaveAccessibleDescription(
      'Ada is editing this protocol, so you can read it but not change it.',
    );
    await expect(
      await within(canvasElement.ownerDocument.body).findByRole('tooltip'),
    ).toHaveTextContent('Ada is editing this protocol');
  },
};
