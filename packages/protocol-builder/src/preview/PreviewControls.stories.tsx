import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import { PreviewSettings } from './PreviewControls.tsx';

const protocol = fixtureProtocol();

function MemorySettings({
  switchesAtEnd,
}: Readonly<{ switchesAtEnd?: boolean }>) {
  const [{ preview }] = useState(() => createMemoryEditorHost({ protocol }));
  return (
    <div className="bg-surface text-surface-contrast w-96 max-w-full p-4">
      <PreviewSettings
        preview={preview}
        start={{ protocol, stageIndex: 1 }}
        switchesAtEnd={switchesAtEnd}
      />
    </div>
  );
}

const meta = {
  title: 'Preview/PreviewSettings',
  component: MemorySettings,
  parameters: {
    docs: {
      description: {
        component:
          'The preview settings, for a popover beside a Preview button. The Preview button itself belongs to each app.',
      },
    },
  },
} satisfies Meta<typeof MemorySettings>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Example data for every stage includes the data of the earlier stages. */
export const Settings: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    const entities = canvas.getByRole('switch', {
      name: 'Generate example entities',
    });
    await expect(entities).toBeDisabled();
    await userEvent.click(
      canvas.getByRole('switch', {
        name: 'Generate example attributes for all entities',
      }),
    );
    await waitFor(() => expect(entities).toBeEnabled());
  },
};

export const SwitchesAtEnd: Story = { args: { switchesAtEnd: true } };
