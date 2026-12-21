import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';

import Asset from '../Asset';

const asset = vi.hoisted(() => ({
  variables: ['name', '2024', 'العمر'],
}));

vi.mock('../useAssetData', () => ({
  default: () => ({
    url: undefined,
    type: 'network',
    name: 'roster.csv',
    variables: asset.variables,
  }),
}));

afterEach(() => {
  asset.variables = ['name', '2024', 'العمر'];
});

// A name with no direction of its own, such as "2024", is isolated in the
// direction of the list around it, as the list isolates it as text.
it('isolates each attribute name of a data file in the direction that the list isolates it in', () => {
  const { container } = render(
    <AppI18nProvider
      locale="ar"
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <Asset id="roster" />
    </AppI18nProvider>,
  );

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
it('joins the attribute names with the list words that the names call for', () => {
  asset.variables = ['Ana', 'Isabel'];
  const { container } = render(
    <AppI18nProvider
      locale="es"
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <Asset id="roster" />
    </AppI18nProvider>,
  );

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
