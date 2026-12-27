import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import GeoJsonTable from '../GeoJsonTable.tsx';
import { protocolWith } from './resourcesFixture.tsx';

// GeoJSON lets a feature have no properties, or null ones. The preview lists
// the properties of the features that have them and skips the rest.
const GEO_JSON = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { region: 'North', code: '01' } },
    { type: 'Feature' },
    { type: 'Feature', properties: null },
    { type: 'Feature', properties: { region: 'South', code: '02' } },
  ],
};

it('lists the properties of the features that have them', async () => {
  renderWithEditorHost(<GeoJsonTable id="areas" />, {
    protocol: protocolWith({
      areas: { type: 'geojson', name: 'Areas', source: 'areas.geojson' },
    }),
    resources: { areas: new Blob([JSON.stringify(GEO_JSON)]) },
  });

  await screen.findByRole('cell', { name: 'North' });

  expect(
    screen.getAllByRole('columnheader').map((cell) => cell.textContent),
  ).toEqual(['region', 'code']);
  expect(
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent),
  ).toEqual(['North01', 'South02']);
});
