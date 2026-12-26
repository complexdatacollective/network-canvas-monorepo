import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { stringify } from 'superjson';

import DashboardMain from '~/app/dashboard/_components/DashboardMain';
import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';
import { ExportProgressProvider } from '~/components/ExportProgressProvider';

import { InterviewsTable } from './InterviewsTable';
import { searchParamsCache } from './searchParams';
import {
  exampleInterviews,
  exampleProtocols,
} from './testing/exampleInterviews';

const interviewsPromise = Promise.resolve({
  rows: stringify(exampleInterviews),
  pageCount: 1,
  totalCount: exampleInterviews.length,
});
const filterOptionsPromise = Promise.resolve({ nodeTypes: [], edgeTypes: [] });
const versionOptionsPromise = Promise.resolve(exampleProtocols);
const protocolsPromise = Promise.resolve(stringify([]));

const meta = {
  title: 'Dashboard/InterviewsTable/Table',
  component: InterviewsTable,
  render: () => (
    // The adapter for Next also keeps an update until the address contains it.
    <NuqsTestingAdapter hasMemory autoResetQueueOnUpdate={false}>
      <ExportProgressProvider>
        <DashboardMain>
          <InterviewsTable
            interviewsPromise={interviewsPromise}
            filterOptionsPromise={filterOptionsPromise}
            versionOptionsPromise={versionOptionsPromise}
            protocolsPromise={protocolsPromise}
            searchParams={searchParamsCache.parse({})}
          />
        </DashboardMain>
      </ExportProgressProvider>
    </NuqsTestingAdapter>
  ),
  args: {
    interviewsPromise,
    filterOptionsPromise,
    versionOptionsPromise,
    protocolsPromise,
    searchParams: searchParamsCache.parse({}),
  },
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
} satisfies Meta<typeof InterviewsTable>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An interview keeps the version that it was started with. */
export const Versions: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('img', { name: 'Version 1' }),
    ).toBeVisible();
    await expect(canvas.getByText('Schema 8')).toBeVisible();
  },
};

/** An interview that was generated for a test is marked. */
export const SyntheticInterview: Story = {
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByText('Synthetic'),
    ).toBeVisible();
  },
};

const openFilter = async (canvasElement: HTMLElement) => {
  await userEvent.click(
    await within(canvasElement).findByRole('button', {
      name: 'Protocol and version',
    }),
  );
  const popup = await screen.findByRole('dialog', {
    name: 'Protocol and version',
  });
  await waitFor(() => expect(popup).toBeVisible());
  return within(popup);
};

/** The table is faded while a filter is applied, too faint to be checked. */
const tableIsUpdated = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const table = within(canvasElement)
      .getByPlaceholderText('Filter by identifier...')
      .closest('[aria-busy]');
    void expect(table).toHaveAttribute('aria-busy', 'false');
    void expect(table).toHaveStyle({ opacity: '1' });
  });

/** The filter, with some versions of one protocol. */
export const FilterByVersion: Story = {
  play: async ({ canvasElement }) => {
    const filter = await openFilter(canvasElement);
    await userEvent.click(filter.getByRole('checkbox', { name: /^Version 3/ }));
    await userEvent.click(
      filter.getAllByRole('checkbox', { name: /^Version 2/ })[0] ??
        canvasElement,
    );
    await expect(
      await within(canvasElement).findByRole('button', {
        name: 'Protocol and version: Transnational Networks, versions 2 and 3',
        hidden: true,
      }),
    ).toBeInTheDocument();
    await tableIsUpdated(canvasElement);
  },
};

/** Long names wrap, in the filter and on its button. */
export const FilterOnPhone: Story = {
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvasElement }) => {
    const filter = await openFilter(canvasElement);
    await userEvent.click(filter.getByRole('checkbox', { name: /^Personal/ }));
    await expect(
      await filter.findByRole('button', { name: 'Clear filter' }),
    ).toBeVisible();
    await tableIsUpdated(canvasElement);
  },
};

/** Escape closes the filter and returns to its button. */
export const FilterCloses: Story = {
  play: async ({ canvasElement }) => {
    await openFilter(canvasElement);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        within(canvasElement).getByRole('button', {
          name: 'Protocol and version',
        }),
      ).toHaveFocus(),
    );
  },
};
