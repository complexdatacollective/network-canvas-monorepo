import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';

import Table from '../Table.tsx';

const inLocale = (locale: string, children: ReactNode) => (
  <AppI18nProvider locale={locale} locales={ecosystemLocales}>
    {children}
  </AppI18nProvider>
);

it('re-sorts existing resource rows for Spanish while preserving sort direction and raw data', () => {
  const data = [
    { name: 'ñandú2' },
    { name: 'nz1' },
    { name: 'ño10' },
    { name: 'ñandú10' },
  ];
  const original = structuredClone(data);
  const page = (
    <Table
      data={data}
      columns={[{ Header: 'Research_Name', accessor: 'name' }]}
    />
  );
  const { rerender } = render(inLocale('en', page));
  const header = screen.getByRole('columnheader', { name: 'Research_Name' });
  fireEvent.click(header);
  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getByRole('cell').textContent);
  expect(names()).toEqual(['ñandú2', 'ñandú10', 'ño10', 'nz1']);
  rerender(inLocale('es', page));
  expect(header).toHaveAttribute('aria-sort', 'ascending');
  expect(names()).toEqual(['nz1', 'ñandú2', 'ñandú10', 'ño10']);
  fireEvent.keyDown(header, { key: 'Enter' });
  expect(header).toHaveAttribute('aria-sort', 'descending');
  expect(names()).toEqual(['ño10', 'ñandú10', 'ñandú2', 'nz1']);
  expect(data).toEqual(original);
});
