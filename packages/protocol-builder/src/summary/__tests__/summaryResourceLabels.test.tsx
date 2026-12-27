import { fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';

import { ecosystemLocales, loadCatalog } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { protocolBuilderCatalogLoaders } from '../../locales/catalogs.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import Asset from '../components/Asset.tsx';
import AssetBadge from '../components/AssetBadge.tsx';
import AssetManifest from '../components/AssetManifest.tsx';
import Contents from '../components/Contents.tsx';
import MapOptions from '../components/Stage/MapOptions.tsx';
import SummaryContext from '../components/SummaryContext.tsx';

const messages = {
  en: {},
  es: await loadCatalog('es', protocolBuilderCatalogLoaders),
};

const inLocale = (locale: 'en' | 'es', children: ReactNode) => (
  <AppI18nProvider
    locale={locale}
    locales={ecosystemLocales}
    messages={messages[locale]}
  >
    {children}
  </AppI18nProvider>
);

const networkAttributes = ['Authored_Á1', 'Authored_ß2', 'Authored_Ω3'];

const EMPTY: CurrentProtocol = {
  name: 'Research_Protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: {},
  assetManifest: {},
};

it('updates resource types in all three print presenters and preserves authored resource metadata', () => {
  const protocol: CurrentProtocol = {
    name: 'Research_Protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    stages: [],
    codebook: {},
    assetManifest: {
      research_api: {
        type: 'apikey',
        name: 'Research_Map_Á1',
        value: 'Authored_API_Value',
      },
      research_video: {
        type: 'video',
        name: 'Research_Video.mp4',
        source: 'video.mp4',
      },
    },
  };
  const before = structuredClone(protocol);
  const page = (
    <SummaryContext.Provider
      value={{
        protocol,
        protocolName: 'Research_Protocol',
        index: [],
      }}
    >
      <section aria-label="Contents fixture">
        <Contents />
      </section>
      <section aria-label="Resource reference fixture">
        <AssetBadge id="research_api" />
      </section>
      <section aria-label="Resource library fixture">
        <AssetManifest />
      </section>
    </SummaryContext.Provider>
  );
  const { rerender } = renderWithEditorHost(inLocale('en', page), { protocol });
  const contents = within(
    screen.getByRole('region', { name: 'Contents fixture' }),
  );
  const reference = within(
    screen.getByRole('region', { name: 'Resource reference fixture' }),
  );
  const library = within(
    screen.getByRole('region', { name: 'Resource library fixture' }),
  );
  expect(contents.getByText('API key')).toBeVisible();
  expect(reference.getByRole('cell', { name: 'API key' })).toBeVisible();
  expect(library.getByRole('heading', { name: 'API key' })).toBeVisible();
  const video = library.getByLabelText('Research_Video.mp4');
  Object.defineProperty(video, 'duration', { value: 12.5, configurable: true });
  fireEvent.loadedMetadata(video);
  expect(library.getByRole('cell', { name: '12.5s' })).toBeVisible();
  rerender(inLocale('es', page));
  expect(contents.getByText('Clave de API')).toBeVisible();
  expect(reference.getByRole('cell', { name: 'Clave de API' })).toBeVisible();
  expect(library.getByRole('heading', { name: 'Clave de API' })).toBeVisible();
  expect(library.getByRole('cell', { name: '12,5s' })).toBeVisible();
  for (const presenter of [contents, reference, library]) {
    expect(presenter.getByText('Research_Map_Á1')).toBeVisible();
  }
  expect(protocol).toEqual(before);
});

it('formats map numbers in the selected language without changing geographic values or precision', () => {
  const mapOptions = {
    center: [12.3456, -6.789] as [number, number],
    initialZoom: 12.5,
  };
  const original = structuredClone(mapOptions);
  const page = <MapOptions mapOptions={mapOptions} />;
  const { rerender } = renderWithEditorHost(inLocale('en', page), {
    protocol: EMPTY,
  });
  expect(screen.getByRole('cell', { name: '-6.7890, 12.3456' })).toBeVisible();
  expect(screen.getByRole('cell', { name: '12.5' })).toBeVisible();
  rerender(inLocale('es', page));
  expect(screen.getByRole('cell', { name: '-6,7890; 12,3456' })).toBeVisible();
  expect(screen.getByRole('cell', { name: '12,5' })).toBeVisible();
  expect(mapOptions).toEqual(original);
});

it('formats the loaded network attribute list in the selected language without altering CSV headers', async () => {
  const protocol: CurrentProtocol = {
    name: 'Research_Protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    stages: [],
    codebook: {},
    assetManifest: {
      network: {
        type: 'network',
        name: 'Research_Data.csv',
        source: 'Research_Data.csv',
      },
    },
  };
  const original = structuredClone(protocol);
  const page = (
    <SummaryContext.Provider
      value={{
        protocol,
        protocolName: protocol.name,
        index: [],
      }}
    >
      <Asset id="network" />
    </SummaryContext.Provider>
  );
  const { rerender } = renderWithEditorHost(inLocale('en', page), {
    protocol,
    resources: { network: new Blob([networkAttributes.join(',')]) },
  });
  expect(
    await screen.findByRole('cell', {
      name: 'Authored_Á1, Authored_ß2, and Authored_Ω3',
    }),
  ).toBeVisible();
  rerender(inLocale('es', page));
  expect(
    screen.getByRole('cell', {
      name: 'Authored_Á1, Authored_ß2 y Authored_Ω3',
    }),
  ).toBeVisible();
  expect(protocol).toEqual(original);
});
