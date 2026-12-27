import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import { usePrintProtocol } from '../usePrintProtocol.ts';

const Print = () => {
  const { print } = usePrintProtocol();
  return (
    <button type="button" onClick={print}>
      Print
    </button>
  );
};

const renderPrint = (name: string, locale = 'en') => {
  const protocol: CurrentProtocol = {
    name,
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {},
    assetManifest: {},
    stages: [],
  };
  renderWithEditorHost(
    <AppI18nProvider
      locale={locale}
      locales={ecosystemLocales}
      manageDocument={false}
    >
      <Print />
    </AppI18nProvider>,
    { protocol },
  );
};

const clickPrint = () =>
  act(() => screen.getByRole('button', { name: 'Print' }).click());

beforeEach(() => {
  document.title = 'The editor';
  vi.useFakeTimers({ now: new Date(2026, 0, 2, 13, 4, 5) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('titles the page with the name of the file while it prints', () => {
  const titles: string[] = [];
  vi.spyOn(window, 'print').mockImplementation(() => {
    titles.push(document.title);
  });
  renderPrint('Family: wave 1/2');

  clickPrint();

  expect(titles).toEqual([
    'Family- wave 1-2 Protocol Summary (Created 1-2-2026- 1-04-05 pm).pdf',
  ]);
  expect(document.title).toBe('The editor');
});

it('leaves the invisible marks of a right-to-left interface out of the name', () => {
  const titles: string[] = [];
  vi.spyOn(window, 'print').mockImplementation(() => {
    titles.push(document.title);
  });
  renderPrint('Family', 'ar');

  clickPrint();

  expect(titles).toHaveLength(1);
  expect(titles[0]).toContain('Family');
  expect(titles[0]).not.toMatch(/[\u2066-\u2069]/u);
});

it('restores the title when printing fails', () => {
  const refused = new Error('Printing is off.');
  vi.spyOn(window, 'print').mockImplementation(() => {
    throw refused;
  });
  const reported = vi.fn((event: ErrorEvent) => event.preventDefault());
  window.addEventListener('error', reported);
  renderPrint('Family');

  clickPrint();
  window.removeEventListener('error', reported);

  expect(reported.mock.calls[0]?.[0].error).toBe(refused);
  expect(document.title).toBe('The editor');
});
