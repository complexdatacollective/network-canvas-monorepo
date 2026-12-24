import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect } from 'storybook/test';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import ProtocolSummaryPage from './ProtocolSummaryPage.tsx';

import './protocol-summary.css';

function ProtocolSummaryPageExample() {
  const [host] = useState(() =>
    createMemoryEditorHost({ protocol: fixtureProtocol() }),
  );
  return (
    <EditorHostProvider host={host}>
      <main className="p-6">
        <ProtocolSummaryPage />
      </main>
    </EditorHostProvider>
  );
}

const meta = {
  title: 'Pages/Summary',
  component: ProtocolSummaryPageExample,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ProtocolSummaryPageExample>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Every part of the protocol on pages, as they are printed. */
export const Summary: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'Protocol Summary' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('heading', { name: 'Contents' }),
    ).toBeVisible();
  },
};
