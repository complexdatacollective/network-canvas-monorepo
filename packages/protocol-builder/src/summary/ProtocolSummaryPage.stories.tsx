import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect } from 'storybook/test';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import ProtocolSummaryPage from './ProtocolSummaryPage.tsx';

import './protocol-summary.css';

const DRAWN_AT = Date.UTC(2026, 0, 2, 12);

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
  // The cover prints the time at which it was drawn, and the mirror check
  // compares the words of two drawings.
  beforeEach: () => {
    const RealDate = Date;
    globalThis.Date = new Proxy(RealDate, {
      construct: (target, args) =>
        Reflect.construct(target, args.length === 0 ? [DRAWN_AT] : args),
    });
    return () => {
      globalThis.Date = RealDate;
    };
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('heading', { name: 'Protocol Summary' }),
    ).toBeVisible();
    await expect(
      canvas.getByRole('heading', { name: 'Contents' }),
    ).toBeVisible();
    // An unnamed page would give its margin to everything that a host prints.
    const pages = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule) => rule instanceof CSSPageRule)
      .map(({ selectorText }) => selectorText);
    await expect(new Set(pages)).toEqual(new Set(['protocol-summary']));
  },
};
