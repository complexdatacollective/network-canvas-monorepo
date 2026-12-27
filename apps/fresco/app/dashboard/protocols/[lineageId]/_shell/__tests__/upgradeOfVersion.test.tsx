import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {
  NuqsTestingAdapter,
  type OnUrlUpdateFunction,
} from 'nuqs/adapters/testing';
import type { ComponentProps } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import type UpgradeDialog from '~/app/dashboard/protocols/_components/upgrade/UpgradeDialog';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

import ConnectedWorkspace from '../ConnectedWorkspace';
import { fakeConnection } from './fakeConnection';
import { studySummary } from './summaries';

const { replace, connectProtocolClient } = vi.hoisted(() => ({
  replace: vi.fn(),
  connectProtocolClient: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/v1/stages',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));
vi.mock('../connectProtocolClient', () => ({ connectProtocolClient }));
vi.mock('~/app/dashboard/protocols/_components/upgrade/UpgradeDialog', () => ({
  default: ({
    open,
    lineageId,
    fromVersion,
    onOpenChange,
    onCreated,
  }: ComponentProps<typeof UpgradeDialog>) =>
    open && (
      <div role="dialog" aria-label={`${lineageId} ${fromVersion.rowId}`}>
        <button onClick={() => onOpenChange(false)}>Close</button>
        <button onClick={onCreated}>Created</button>
      </div>
    ),
}));

const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
const show = async (
  source: SourceId,
  {
    search = '',
    draft = null,
  }: {
    search?: string;
    draft?: typeof studySummary.draft;
  } = {},
) => {
  await act(async () => {
    render(
      <NuqsTestingAdapter
        searchParams={search}
        onUrlUpdate={onUrlUpdate}
        hasMemory
      >
        <ShowInFresco>
          <LeaveGuardProvider>
            <ConnectedWorkspace
              userId="ada"
              summary={{ ...studySummary, draft }}
              source={source}
            >
              <p>Page</p>
            </ConnectedWorkspace>
          </LeaveGuardProvider>
        </ShowInFresco>
      </NuqsTestingAdapter>,
    );
  });
  await screen.findByText('Page');
};

beforeEach(() => {
  vi.clearAllMocks();
  connectProtocolClient.mockImplementation(() =>
    fakeConnection({ protocol: fixtureProtocol() }),
  );
});

it('offers the upgrade of a schema 8 version, and opens the new draft', async () => {
  await show('v1');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const [edit] = screen.getAllByRole('button', {
    name: 'Edit from this version',
  });
  if (!edit) throw new Error('No button');
  fireEvent.click(edit);
  await screen.findByRole('dialog', { name: 'study row-1' });
  fireEvent.click(screen.getByRole('button', { name: 'Created' }));
  expect(replace).toHaveBeenCalledExactlyOnceWith(
    '/dashboard/protocols/study/draft/stages',
  );
});

it('opens the upgrade from the address, and removes it from there', async () => {
  await show('v1', { search: '?dialog=upgrade' });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
  expect(onUrlUpdate.mock.lastCall?.[0].searchParams.has('dialog')).toBe(false);
});

it.each([
  ['a version with the current schema', 'v2', null],
  ['a protocol that has a draft', 'v1', studySummary.draft],
] as const)('offers no upgrade for %s', async (_case, source, draft) => {
  await show(source, { search: '?dialog=upgrade', draft });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('says why an older version cannot be edited while there is a draft', async () => {
  await show('v1', { draft: studySummary.draft });
  const [edit] = screen.getAllByRole('button', {
    name: 'Edit from this version',
  });
  if (!edit) throw new Error('No button');
  expect(edit).toHaveAccessibleDescription(/already has a draft/);
  fireEvent.click(edit);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
