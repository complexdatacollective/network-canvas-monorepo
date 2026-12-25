import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, within } from 'storybook/test';

import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import {
  care,
  healthStudy,
  isolation,
  transnational,
  viewer,
} from '~/app/dashboard/protocols/_components/testing/listedProtocols';
import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';

import DashboardLists from './DashboardLists';
import DashboardMain from './DashboardMain';
import SummaryStatistics from './SummaryStatistics/SummaryStatistics';

const statistics = Promise.resolve({
  protocolCount: 4,
  participantCount: 214,
  interviewCount: 185,
});

const event = {
  timestamp: new Date(Date.UTC(2026, 3, 1, 9)),
  type: 'Interview Completed',
  localization: null,
};

const meta = {
  title: 'Dashboard/First page',
  component: DashboardLists,
  decorators: [
    (Story) => (
      <DashboardMain>
        <PageHeader
          className="mx-auto w-full max-w-6xl"
          headerText="Dashboard"
          subHeaderText="Interview progress and recent changes across your protocols."
        />
        <SummaryStatistics dataPromise={statistics} />
        <Story />
      </DashboardMain>
    ),
  ],
  parameters: {
    ...storyParameters,
    nextjs: { appDirectory: true, navigation: { pathname: '/dashboard' } },
  },
  globals: { viewport: { value: 'wide' } },
  args: {
    protocols: [transnational, care, isolation, healthStudy],
    viewerId: viewer.userId,
    allowAnonymousRecruitment: true,
    interviewsToExport: [
      { lineageId: 'transnational', count: 23, versions: [2, 3] },
    ],
    events: [
      {
        ...event,
        id: '5',
        type: 'Protocol Published',
        message: 'stored',
        localization: {
          kind: 'protocolPublished',
          values: {
            username: 'Ana Ruiz Ortega',
            protocol: 'Transnational Networks',
            version: 3,
          },
        },
      },
      {
        ...event,
        id: '4',
        type: 'User Login',
        message: 'stored',
        localization: {
          kind: 'userLogin',
          values: { username: 'Ben Osei' },
        },
      },
      {
        ...event,
        id: '1',
        type: 'Protocol Installed',
        message: 'Protocol "Transnational Networks" installed',
      },
    ],
  },
} satisfies Meta<typeof DashboardLists>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EverythingToDo: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('region', { name: 'Needs your attention' }),
    ).toBeVisible();
    const live = canvas.getByRole('region', { name: 'Live protocols' });
    await expect(within(live).getAllByRole('listitem')).toHaveLength(3);
  },
};

export const NothingNeedsAttention: Story = {
  args: { protocols: [care], interviewsToExport: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).queryByRole('region', {
        name: 'Needs your attention',
      }),
    ).toBeNull();
  },
};

const longName =
  'Personal networks of internationally mobile health professionals and their families, second wave (follow-up interviews)';

/** Long names wrap. */
export const Phone: Story = {
  globals: { viewport: { value: 'phone' } },
  args: {
    protocols: [
      { ...transnational, name: longName },
      { ...isolation, name: longName },
    ],
  },
};

/** The first visit, before there is any protocol. */
export const Empty: Story = {
  args: { protocols: [], interviewsToExport: [], events: [] },
};
