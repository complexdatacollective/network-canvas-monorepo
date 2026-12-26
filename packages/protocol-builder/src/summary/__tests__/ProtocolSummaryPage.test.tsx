import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import {
  developmentProtocol,
  typeId,
} from '../../codebookPage/__tests__/developmentProtocol.ts';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import ProtocolSummaryPage from '../ProtocolSummaryPage.tsx';

afterEach(() => vi.restoreAllMocks());

it('marks the document as a summary only while the page is shown', () => {
  const { unmount } = renderWithEditorHost(<ProtocolSummaryPage />, {
    protocol: developmentProtocol,
  });
  expect(document.documentElement).toHaveClass('summary-view');

  unmount();
  expect(document.documentElement).not.toHaveClass('summary-view');
});

it('has a heading that a host can turn off', () => {
  const { rerender } = renderWithEditorHost(<ProtocolSummaryPage />, {
    protocol: developmentProtocol,
  });
  const heading = { level: 1, name: 'Protocol Summary' };
  expect(screen.getByRole('heading', heading)).toHaveClass('print:hidden');

  rerender(<ProtocolSummaryPage showHeading={false} />);
  expect(screen.queryByRole('heading', heading)).not.toBeInTheDocument();
});

it('follows an edit of the protocol', async () => {
  const host = createMemoryEditorHost({ protocol: developmentProtocol });
  renderWithEditorHost(<ProtocolSummaryPage />, { host });

  await host.edit({ type: 'setDetails', name: 'A new name' });

  expect(await screen.findByText('A new name')).toBeVisible();
});

it('draws a node type in the shape that the protocol supplies', async () => {
  const protocol = structuredClone(developmentProtocol);
  const person = protocol.codebook.node?.[typeId('node', 'person')];
  if (person === undefined) throw new Error('No person.');
  protocol.assetManifest = {
    ...protocol.assetManifest,
    star: { type: 'image', name: 'Star', source: 'star.svg' },
  };
  person.customShapes = { star: { name: 'Star', asset: 'star' } };
  person.shape = { default: 'custom:star' };
  const { container } = renderWithEditorHost(<ProtocolSummaryPage />, {
    protocol,
    resources: {
      star: new Blob(
        [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 0L5 10Z"/></svg>',
        ],
        { type: 'image/svg+xml' },
      ),
    },
  });

  const section = container.querySelector(
    `#entity-${typeId('node', 'person')}`,
  );
  if (!(section instanceof HTMLElement)) throw new Error('No section.');
  await waitFor(() =>
    expect(section.querySelector('path[d="M0 0L10 0L5 10Z"]')).not.toBeNull(),
  );
  expect(within(section).getAllByText('person')[0]).toBeVisible();
});
