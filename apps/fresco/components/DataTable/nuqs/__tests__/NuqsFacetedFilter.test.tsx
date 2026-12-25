import { render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, it, vi } from 'vitest';

import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';

import NuqsFacetedFilter from '../NuqsFacetedFilter';
import { NuqsTableProvider } from '../NuqsTableProvider';

vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

it('has a name, also when a value is selected', () => {
  render(
    <ShowInFresco>
      <NuqsTestingAdapter searchParams="?type=Login">
        <NuqsTableProvider>
          <NuqsFacetedFilter
            paramKey="type"
            values={['Login', 'Logout']}
            placeholder="Filter by type…"
          />
        </NuqsTableProvider>
      </NuqsTestingAdapter>
    </ShowInFresco>,
  );
  expect(
    screen.getByRole('combobox', { name: 'Filter by type…' }),
  ).toHaveTextContent('1');
});
