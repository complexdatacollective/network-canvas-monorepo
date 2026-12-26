import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { useState } from 'react';
import { expect } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import type { EditorAccess } from '../host/editorHost.ts';
import {
  EditorHostProvider,
  useEditorAccess,
  useEditorHost,
  useEditorProtocol,
  useEditorReadOnly,
} from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from './memoryEditorHost.tsx';
import { fixtureProtocol } from './protocolFixture.ts';

function HostSummary() {
  const host = useEditorHost();
  const name = useEditorProtocol((protocol) => protocol.name);
  const stages = useEditorProtocol((protocol) => protocol.stages.length);
  const access = useEditorAccess();
  const readOnly = useEditorReadOnly();
  return (
    <section>
      <Heading level="h2">{name}</Heading>
      <Paragraph>{`This protocol has ${stages} stages.`}</Paragraph>
      {access.state === 'readOnly' && access.reason.kind === 'person' && (
        <Paragraph>{`${Redacted.value(access.reason.displayName)} is editing this protocol.`}</Paragraph>
      )}
      <div className="flex gap-4">
        <Button
          disabled={readOnly}
          onClick={() =>
            void host.edit({ type: 'setDetails', name: 'Renamed protocol' })
          }
        >
          Rename the protocol
        </Button>
        <Button disabled={readOnly} onClick={() => void host.history.undo()}>
          Undo
        </Button>
      </div>
    </section>
  );
}

function EditorHostExample({ access }: Readonly<{ access: EditorAccess }>) {
  const [host] = useState(() =>
    createMemoryEditorHost({ protocol: fixtureProtocol(), access }),
  );
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <HostSummary />
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Host/Editor host',
  component: EditorHostExample,
} satisfies Meta<typeof EditorHostExample>;

export default meta;

type Story = StoryObj<typeof meta>;

/** A change made through the host is drawn, and so is its undo. */
export const Editing: Story = {
  args: { access: { state: 'editing' } },
  play: async ({ canvas, userEvent }) => {
    const { name } = fixtureProtocol();
    await userEvent.click(
      canvas.getByRole('button', { name: 'Rename the protocol' }),
    );
    await expect(
      await canvas.findByRole('heading', { name: 'Renamed protocol' }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Undo' }));
    await expect(await canvas.findByRole('heading', { name })).toBeVisible();
  },
};

/** Another person has the protocol open, so nothing can be changed. */
export const ReadOnly: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'person', displayName: Redacted.make('Ada') },
    },
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByText('Ada is editing this protocol.'),
    ).toBeVisible();
    await expect(
      canvas.getByRole('button', { name: 'Rename the protocol' }),
    ).toBeDisabled();
  },
};
