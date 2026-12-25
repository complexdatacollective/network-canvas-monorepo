import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, screen, userEvent, within } from 'storybook/test';

import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import {
  care,
  healthStudy,
  isolation,
  transnational,
  viewer,
} from '~/app/dashboard/protocols/_components/testing/listedProtocols';
import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';
import { withFrescoLocale } from '~/i18n/withFrescoLocale';

import DashboardActions from './DashboardActions';
import DashboardLists from './DashboardLists';
import DashboardMain from './DashboardMain';
import SummaryStatistics from './SummaryStatistics';

const event = {
  timestamp: new Date(Date.UTC(2026, 3, 1, 9)),
  type: 'Interview Completed',
  localization: null,
};

const meta = {
  title: 'Dashboard/First page',
  component: DashboardLists,
  decorators: [
    (Story, { args }) => (
      <DashboardMain>
        <PageHeader
          className="mx-auto w-full max-w-6xl"
          headerText="Dashboard"
          subHeaderText="Interview progress and recent changes across your protocols."
          actions={<DashboardActions />}
        />
        <SummaryStatistics
          protocols={args.protocols}
          interviewsToExport={args.interviewsToExport}
          statistics={
            args.protocols.length === 0
              ? {
                  participantCount: 0,
                  notStartedCount: 0,
                  interviewCount: 0,
                  completedCount: 0,
                }
              : {
                  participantCount: 187,
                  notStartedCount: 12,
                  interviewCount: 185,
                  completedCount: 177,
                }
          }
        />
        <Story />
      </DashboardMain>
    ),
    withFrescoLocale,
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
    await expect(canvas.getByText('23 not exported')).toBeVisible();
  },
};

/** "New protocol" asks for the name of the protocol on this page. */
export const NewProtocol: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'New protocol' }),
    );
    await expect(
      await screen.findByRole(
        'textbox',
        { name: /protocol name/i },
        { timeout: 10_000 },
      ),
    ).toBeInTheDocument();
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
