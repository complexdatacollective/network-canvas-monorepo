import { fireEvent, render, screen, within } from '@testing-library/react';
import { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  care,
  healthStudy,
  isolation,
  transnational,
} from '~/app/dashboard/protocols/_components/testing/listedProtocols';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';

import AttentionList from '../AttentionList';
import LatestActivity from '../LatestActivity';
import LiveProtocolsList from '../LiveProtocolsList';

const { writeText } = vi.hoisted(() => ({
  writeText: vi.fn<(text: string) => Promise<void>>(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/createProtocol', () => ({
  startDraft: vi.fn(),
  duplicateProtocol: vi.fn(),
}));
vi.mock('~/actions/activityFeed', () => ({ getActivitiesForExport: vi.fn() }));

const show = (children: ReactNode) =>
  render(<ShowInFresco>{children}</ShowInFresco>);

beforeEach(() => {
  writeText.mockReset().mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});

describe('AttentionList', () => {
  it('leads to the completed interviews that were never exported', () => {
    show(
      <AttentionList
        protocols={[transnational, care]}
        interviewsToExport={[
          { lineageId: 'transnational', count: 23, versions: [2, 3] },
          { lineageId: 'care', count: 1, versions: [1] },
        ]}
      />,
    );
    const [networks, support] = screen.getAllByRole('listitem');
    if (!networks || !support) throw new Error('Expected two items');
    expect(networks).toHaveTextContent(
      '23 completed interviews have not been exported',
    );
    expect(networks).toHaveTextContent(
      'Transnational Networks, versions 2 and 3',
    );
    expect(
      within(networks).getByRole('link', {
        name: 'View interviews: Transnational Networks',
      }),
    ).toHaveAttribute(
      'href',
      '/dashboard/interviews?iv_protocol=transnational&iv_progress=100..100&iv_exported=false',
    );
    expect(support).toHaveTextContent(
      '1 completed interview has not been exported',
    );
    // A protocol that was published once needs no version number.
    expect(support).not.toHaveTextContent('version 1');
  });

  it('leads to the draft of a protocol that was never published', () => {
    show(
      <AttentionList
        protocols={[transnational, isolation]}
        interviewsToExport={[]}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('listitem')).toHaveTextContent(
      'Social Connection & Isolation is not published',
    );
    expect(
      screen.getByRole('link', {
        name: 'Open draft: Social Connection & Isolation',
      }),
    ).toHaveAttribute('href', '/dashboard/protocols/isolation/draft/stages');
  });

  it('is absent when nothing needs attention', () => {
    show(<AttentionList protocols={[care]} interviewsToExport={[]} />);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('LiveProtocolsList', () => {
  const list = (allowAnonymousRecruitment = true) =>
    show(
      <LiveProtocolsList
        protocols={[transnational, isolation, healthStudy]}
        viewerId="ben"
        allowAnonymousRecruitment={allowAnonymousRecruitment}
      />,
    );

  it('lists each live protocol once, and none without a version', () => {
    list();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(
      screen.getByRole('link', { name: 'Transnational Networks' }),
    ).toHaveAttribute('href', '/dashboard/protocols/transnational');
    expect(screen.getByRole('img', { name: 'Version 3' })).toBeVisible();
    expect(screen.getByText('Schema 8')).toBeVisible();
    expect(screen.queryByText(isolation.name)).toBeNull();
  });

  it('shows the progress of the interviews as a percentage', () => {
    list();
    expect(
      screen.getByRole('progressbar', {
        name: 'Completed interviews of Transnational Networks',
      }),
    ).toHaveAttribute('aria-valuetext', '85%');
    expect(screen.getByText('35 completed')).toBeVisible();
    expect(screen.getByText('6 in progress')).toBeVisible();
  });

  it('copies the participant link', () => {
    list();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Copy the participant link of Transnational Networks',
      }),
    );
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/onboard/transnational`,
    );
  });

  it('has no participant link when participants need one of their own', () => {
    list(false);
    expect(
      screen.queryByRole('button', { name: /participant link/ }),
    ).toBeNull();
  });
});

describe('LatestActivity', () => {
  it('shows new entries and entries from before details were stored', () => {
    show(
      <LatestActivity
        events={[
          {
            id: '2',
            timestamp: new Date(),
            type: 'User Login',
            message: 'stored',
            localization: { kind: 'userLogin', values: { username: 'Ada' } },
          },
          {
            id: '1',
            timestamp: new Date(0),
            type: 'Protocol Installed',
            message: 'Protocol "Old study" installed',
            localization: null,
          },
        ]}
      />,
    );
    const [login, old] = screen.getAllByRole('listitem');
    expect(login).toHaveTextContent('Ada');
    expect(login).not.toHaveTextContent('stored');
    expect(old).toHaveTextContent('Protocol "Old study" installed');
    expect(
      screen.getByRole('link', { name: 'View all activity' }),
    ).toHaveAttribute('href', '/dashboard/activity');
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeVisible();
  });
});
