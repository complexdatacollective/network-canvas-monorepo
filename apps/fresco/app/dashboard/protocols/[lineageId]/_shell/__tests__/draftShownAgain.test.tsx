import { act, render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { Activity } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';

import ConnectedWorkspace from '../ConnectedWorkspace';
import { fakeConnection } from './fakeConnection';
import { studySummary } from './summaries';

const { connectProtocolClient } = vi.hoisted(() => ({
  connectProtocolClient: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/draft/stages',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));
vi.mock('~/app/dashboard/protocols/_components/upgrade/UpgradeDialog', () => ({
  default: () => null,
}));
vi.mock('../connectProtocolClient', () => ({ connectProtocolClient }));

function DraftName() {
  const { protocol } = useEditorHost().protocol.getSnapshot();
  return <p>Draft: {protocol.name}</p>;
}

/** A draft in a page that Next hides, and shows again with its state. */
const page = (mode: 'visible' | 'hidden') => (
  <NuqsTestingAdapter>
    <ShowInFresco>
      <LeaveGuardProvider>
        <Activity mode={mode}>
          <ConnectedWorkspace
            userId="ada"
            summary={studySummary}
            source="draft"
          >
            <DraftName />
          </ConnectedWorkspace>
        </Activity>
      </LeaveGuardProvider>
    </ShowInFresco>
  </NuqsTestingAdapter>
);

const open = async () => {
  let hasEnded = false;
  const first = createConnection('Old draft', () => hasEnded);
  connectProtocolClient
    .mockReturnValueOnce(first)
    .mockReturnValueOnce(createConnection('New draft', () => false));
  const { rerender } = await act(async () => render(page('visible')));
  expect(await screen.findByText('Draft: Old draft')).toBeVisible();
  return {
    client: first.client,
    end: () => {
      hasEnded = true;
    },
    hide: () => act(async () => rerender(page('hidden'))),
    show: () => act(async () => rerender(page('visible'))),
  };
};

const createConnection = (name: string, hasEnded: () => boolean) => ({
  ...fakeConnection({ protocol: { ...fixtureProtocol(), name } }),
  hasEnded,
});

beforeEach(() => {
  connectProtocolClient.mockReset();
});

it('shows the new draft to a person whose draft somebody else discarded', async () => {
  const { client, end, hide, show } = await open();
  await act(async () => {
    end();
    client.setLease({ status: 'discarded' });
  });
  expect(
    await screen.findByRole('heading', { name: 'The draft was discarded' }),
  ).toBeVisible();
  await hide();
  await show();
  expect(await screen.findByText('Draft: New draft')).toBeVisible();
  expect(
    screen.queryByRole('heading', { name: 'The draft was discarded' }),
  ).not.toBeInTheDocument();
  expect(connectProtocolClient).toHaveBeenCalledTimes(2);
});

it('shows the new draft to the person who discarded the earlier one', async () => {
  const { end, hide, show } = await open();
  end();
  await hide();
  await show();
  expect(await screen.findByText('Draft: New draft')).toBeVisible();
  expect(screen.queryByText('Draft: Old draft')).not.toBeInTheDocument();
  expect(connectProtocolClient).toHaveBeenCalledTimes(2);
});

it('shows the new draft when the earlier one ended only after the page was hidden', async () => {
  const { end, hide, show } = await open();
  await hide();
  end();
  await show();
  expect(await screen.findByText('Draft: New draft')).toBeVisible();
  expect(connectProtocolClient).toHaveBeenCalledTimes(2);
});

it('keeps its connection while the draft is stored', async () => {
  const { hide, show } = await open();
  await hide();
  await show();
  expect(screen.getByText('Draft: Old draft')).toBeVisible();
  expect(connectProtocolClient).toHaveBeenCalledOnce();
});
