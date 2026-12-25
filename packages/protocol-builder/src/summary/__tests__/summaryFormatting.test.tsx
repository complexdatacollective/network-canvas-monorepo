import { screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import { ProtocolObjectIdSchema } from '@codaco/protocol-validation';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import Contents from '../components/Contents.tsx';
import Stage from '../components/Stage/Stage.tsx';
import SummaryContext from '../components/SummaryContext.tsx';
import Variables from '../components/Variables.tsx';

const AUTHORED_STAGE_ID = ProtocolObjectIdSchema.parse(
  '7706b11d-eaf2-429f-8523-065d678f68e1',
);

const protocol = {
  name: 'Authored protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {},
  assetManifest: {},
  stages: [
    {
      id: AUTHORED_STAGE_ID,
      label: 'Authored stage',
      type: 'Information',
      content: { en: '# Authored title' },
    },
  ],
} satisfies CurrentProtocol;

const inLocale = (locale: string, children: ReactNode) => (
  <AppI18nProvider locale={locale} locales={ecosystemLocales}>
    {children}
  </AppI18nProvider>
);

it('reorders both printed attribute surfaces after a locale change without changing names or link targets', () => {
  const index = ['Árbol', 'Zulu', 'ño', 'nz'].map((name, position) => ({
    id: `attribute-${position}`,
    name,
    type: 'text',
    stages: [AUTHORED_STAGE_ID],
    hits: [],
  }));
  const variables = Object.fromEntries(
    index.map(({ id, name }) => [id, { name, type: 'text' as const }]),
  );
  const original = structuredClone({ index, variables });
  const page = (
    <SummaryContext.Provider
      value={{
        protocol,
        protocolName: 'Authored protocol',
        index,
      }}
    >
      <Stage
        id={AUTHORED_STAGE_ID}
        label="Authored stage"
        type="Information"
        stageNumber={12345}
        configuration={{}}
      />
      <Variables variables={variables} />
    </SummaryContext.Provider>
  );
  const { container, rerender } = renderWithEditorHost(inLocale('en', page), {
    protocol,
  });
  const links = () =>
    screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('#variable-'))
      .map((link) => [link.textContent, link.getAttribute('href')]);
  const rows = () =>
    [...container.querySelectorAll('tr[id^="variable-"]')].map((row) => row.id);
  const expected = (order: number[]) =>
    order.map((position) => [
      index[position]?.name,
      `#variable-attribute-${position}`,
    ]);
  expect.soft(links()).toEqual(expected([0, 2, 3, 1]));
  expect
    .soft(rows())
    .toEqual([0, 2, 3, 1].map((position) => `variable-attribute-${position}`));
  expect
    .soft(container.querySelector('[data-number]'))
    .toHaveAttribute('data-number', '12,345');

  rerender(inLocale('es', page));

  expect(links()).toEqual(expected([0, 3, 2, 1]));
  expect(rows()).toEqual(
    [0, 3, 2, 1].map((position) => `variable-attribute-${position}`),
  );
  expect(container.querySelector('[data-number]')).toHaveAttribute(
    'data-number',
    '12.345',
  );
  expect(
    screen.getByRole('heading', { name: 'Authored stage' }),
  ).toBeInTheDocument();
  expect({ index, variables }).toEqual(original);
});

it('names the stages without numbers in an app that shows none', () => {
  const { container } = renderWithEditorHost(
    <SummaryContext.Provider
      value={{ protocol, protocolName: 'Authored protocol', index: [] }}
    >
      <Contents />
      <Stage
        id={AUTHORED_STAGE_ID}
        label="Authored stage"
        type="Information"
        stageNumber={1}
        configuration={{}}
      />
    </SummaryContext.Provider>,
    { protocol, hidesStageNumbers: true },
  );

  expect(
    screen.getByRole('link', { name: 'Authored stage' }),
  ).toBeInTheDocument();
  expect(container.querySelector('[data-number]')).toBeNull();
});

it('formats a whole linked list using the literal names, including Spanish e before an i sound and duplicate names', () => {
  const index = ['Bravo', 'Bravo', 'Isabel'].map((name, position) => ({
    id: `attribute-${position}`,
    name,
    type: 'text',
    stages: [AUTHORED_STAGE_ID],
    hits: [],
  }));
  const page = (
    <SummaryContext.Provider
      value={{
        protocol,
        protocolName: 'Authored protocol',
        index,
      }}
    >
      <Stage
        id={AUTHORED_STAGE_ID}
        label="Authored stage"
        type="Information"
        stageNumber={1}
        configuration={{}}
      />
    </SummaryContext.Provider>
  );
  const { rerender } = renderWithEditorHost(inLocale('en', page), { protocol });
  const cell = screen.getByRole('link', { name: 'Isabel' }).closest('td');
  if (!cell) throw new Error('Printed attribute list is absent');
  expect.soft(cell.textContent).toBe('Bravo, Bravo, and Isabel');
  rerender(inLocale('es', page));
  expect(cell.textContent).toBe('Bravo, Bravo e Isabel');
  expect(
    within(cell)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href')),
  ).toEqual([
    '#variable-attribute-0',
    '#variable-attribute-1',
    '#variable-attribute-2',
  ]);
});
