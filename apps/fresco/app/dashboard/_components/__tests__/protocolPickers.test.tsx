import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { stringify } from 'superjson';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GenerateInterviewURLs } from '~/app/dashboard/interviews/_components/GenerateInterviewURLs';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import SyntheticInterviewDataSection from '~/app/dashboard/settings/_components/SyntheticInterviewDataSection';
import type { ProtocolWithInterviews } from '~/queries/protocols';

import { GenerateParticipationURLButton } from '../ParticipantsTable/GenerateParticipantURLButton';
import RecruitmentTestSection from '../RecruitmentTestSection';

const { getIncompleteInterviewUrlData, push } = vi.hoisted(() => ({
  getIncompleteInterviewUrlData: vi.fn(),
  push: vi.fn(),
}));
vi.mock('~/actions/interviews', () => ({ getIncompleteInterviewUrlData }));
vi.mock('~/actions/synthetic-interviews', () => ({
  deleteSyntheticData: vi.fn(),
  revalidateSyntheticData: vi.fn(),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/components/navigation/LeaveGuard', () => ({
  useGuardedRouter: () => ({ push }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const version = (versionNumber: number) => ({
  id: versionNumber === 1 ? 'networks' : `networks-v${versionNumber}`,
  versionNumber,
  hash: `hash-${versionNumber}`,
  name: 'Networks',
  schemaVersion: 9,
  importedAt: new Date(0),
  publishedAt: null,
  interviews: [],
});
const protocols: ProtocolWithInterviews[] = [
  {
    id: 'networks',
    liveVersionId: 'networks-v2',
    versionNumber: 2,
    name: 'Networks',
    description: null,
    schemaVersion: 9,
    importedAt: new Date(0),
    lastModified: new Date(0),
    originalFileUrl: null,
    interviews: [],
    versions: [version(2), version(1)],
  },
];
const protocolsPromise = Promise.resolve(stringify(protocols));

const show = async (picker: ReactNode) => {
  await act(async () => {
    render(
      <ShowInFresco>
        <Suspense>{picker}</Suspense>
      </ShowInFresco>,
    );
    await protocolsPromise;
  });
};

const picker = () =>
  screen.getByRole('combobox', { name: 'Select a Protocol...' });

/** The names of the protocols, without the words that ask for a choice. */
const names = () =>
  screen
    .getAllByRole('option')
    .map(({ textContent }) => textContent)
    .filter((name) => name !== 'Select a Protocol...');

beforeEach(() => {
  push.mockReset();
  getIncompleteInterviewUrlData
    .mockReset()
    .mockResolvedValue({ data: [], error: null });
});

describe('a protocol with two versions is listed once', () => {
  it('for the links of incomplete interviews', async () => {
    await show(<GenerateInterviewURLs protocolsPromise={protocolsPromise} />);
    fireEvent.click(screen.getByTestId('export-incomplete-urls-button'));
    expect(names()).toEqual(['Networks']);

    fireEvent.change(picker(), { target: { value: 'networks' } });
    await waitFor(() =>
      expect(getIncompleteInterviewUrlData).toHaveBeenCalledWith('networks'),
    );
  });

  it('for the link of a participant', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    await show(
      <GenerateParticipationURLButton
        participant={{ identifier: 'p-1' }}
        protocols={protocols}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy Unique URL' }));
    expect(names()).toEqual(['Networks']);
    expect(
      screen.getByText(/uses the version that is live when/),
    ).toBeInTheDocument();

    fireEvent.change(picker(), { target: { value: 'networks' } });
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/onboard/networks/?participantIdentifier=p-1`,
    );
  });

  it('for the recruitment test', async () => {
    await show(
      <RecruitmentTestSection
        protocolsPromise={protocolsPromise}
        participantsPromise={Promise.resolve(stringify([]))}
        allowAnonymousRecruitmentPromise={Promise.resolve(true)}
      />,
    );
    fireEvent.click(picker());
    const option = await screen.findByRole('option', { name: 'Networks' });
    expect(names()).toEqual(['Networks']);
    fireEvent.click(option);
    fireEvent.click(await screen.findByRole('button', { name: /GET/ }));
    expect(push).toHaveBeenCalledWith('/onboard/networks');
  });

  it('for the test interviews', async () => {
    const request = vi.fn(() => Promise.reject(new Error('no server')));
    vi.stubGlobal('fetch', request);
    await show(
      <SyntheticInterviewDataSection
        protocolsPromise={protocolsPromise}
        initialCounts={{ interviewCount: 0, participantCount: 0 }}
      />,
    );
    expect(names()).toEqual(['Networks']);

    fireEvent.change(picker(), { target: { value: 'networks' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        '/api/generate-test-interviews',
        expect.objectContaining({
          body: expect.stringContaining('"protocolId":"networks"'),
        }),
      ),
    );
    vi.unstubAllGlobals();
  });
});
