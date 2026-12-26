import { screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../../testing/renderWithEditorHost.tsx';
import Asset from '../Asset.tsx';
import SummaryContext from '../SummaryContext.tsx';

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {},
  assetManifest: {
    roster: { type: 'network', name: 'roster.csv', source: 'roster.csv' },
    photo: { type: 'image', name: 'Clinic photo', source: 'photo.png' },
  },
  stages: [],
};

const renderAsset = (id: string, locale: string, host: MemoryEditorHost) =>
  renderWithEditorHost(
    <AppI18nProvider
      locale={locale}
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <Asset id={id} />
      </SummaryContext.Provider>
    </AppI18nProvider>,
    { host },
  );

// A name with no direction of its own, such as "2024", is isolated in the
// direction of the list around it, as the list isolates it as text.
it('isolates each attribute name of a data file in the direction that the list isolates it in', async () => {
  const { container } = renderAsset(
    'roster',
    'ar',
    createMemoryEditorHost({
      protocol,
      resources: { roster: new Blob(['name,2024,العمر']) },
    }),
  );
  await screen.findByText('2024');

  // The file's own name is shown on its own, in a cell of the table.
  expect(
    Array.from(container.querySelectorAll('bdi'), (name) => [
      name.textContent,
      name.getAttribute('dir'),
    ]),
  ).toStrictEqual([
    ['roster.csv', null],
    ['name', 'auto'],
    ['2024', 'rtl'],
    ['العمر', 'auto'],
  ]);
});

// The list's words are chosen from the names themselves, as Spanish chooses
// "e" rather than "y" before a name that begins with an i sound.
it('joins the attribute names with the list words that the names call for', async () => {
  const { container } = renderAsset(
    'roster',
    'es',
    createMemoryEditorHost({
      protocol,
      resources: { roster: new Blob(['Ana,Isabel']) },
    }),
  );
  await screen.findByText('Isabel');

  const names = container.querySelector('bdi[dir]')?.parentElement;
  expect(names?.textContent).toBe('Ana e Isabel');
  expect(
    Array.from(names?.querySelectorAll('bdi') ?? [], (name) => [
      name.textContent,
      name.getAttribute('dir'),
    ]),
  ).toStrictEqual([
    ['Ana', 'ltr'],
    ['Isabel', 'ltr'],
  ]);
});

it('shows the image of a resource', async () => {
  renderAsset(
    'photo',
    'en',
    createMemoryEditorHost({
      protocol,
      resources: { photo: new Blob(['pixels']) },
    }),
  );

  await waitFor(() =>
    expect(screen.getByRole('img', { name: 'Clinic photo' })).toHaveAttribute(
      'src',
    ),
  );
});

it('names an image whose file is missing in place of the picture', async () => {
  const host = createMemoryEditorHost({ protocol });
  const openUrl = vi.spyOn(host.resources, 'openUrl');
  renderAsset('photo', 'en', host);
  await waitFor(() => expect(openUrl).toHaveBeenCalledWith('photo'));
  await openUrl.mock.results[0]?.value;

  const image = screen.getByRole('img', { name: 'Clinic photo' });
  expect(image).not.toHaveAttribute('src');
});
