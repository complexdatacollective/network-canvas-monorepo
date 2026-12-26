import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import NetworkTable from '../NetworkTable.tsx';
import { protocolWith } from './resourcesFixture.tsx';

// A roster's column names are the researcher's own, so any of them may look
// like a property path or name a property every object inherits.
const NETWORK: unknown = {
  nodes: [
    {
      attributes: {
        'name': 'Ada',
        'home.city': 'Leeds',
        'tags[0]': 'first',
        'constructor': 'builder',
      },
    },
    {
      attributes: { 'name': 'Grace', 'home.city': 'York', 'tags[0]': 'second' },
    },
  ],
  edges: [],
};

it('shows each column its own values, whatever the column is called', async () => {
  renderWithEditorHost(<NetworkTable id="roster" />, {
    protocol: protocolWith({
      roster: { type: 'network', name: 'People', source: 'people.json' },
    }),
    resources: { roster: new Blob([JSON.stringify(NETWORK)]) },
  });

  await screen.findByRole('cell', { name: 'Ada' });
  const columns = screen
    .getAllByRole('columnheader')
    .map((cell) => cell.textContent);
  const table = screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      Object.fromEntries(
        within(row)
          .getAllByRole('cell')
          .map((cell, index) => [columns[index], cell.textContent]),
      ),
    );

  expect(table).toEqual([
    {
      'name': 'Ada',
      'home.city': 'Leeds',
      'tags[0]': 'first',
      'constructor': 'builder',
    },
    {
      'name': 'Grace',
      'home.city': 'York',
      'tags[0]': 'second',
      'constructor': '',
    },
  ]);
});
