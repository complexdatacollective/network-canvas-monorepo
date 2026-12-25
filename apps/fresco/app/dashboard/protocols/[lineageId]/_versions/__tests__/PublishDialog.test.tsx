import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { Issue, PublishReview } from '~/lib/protocol-editing/viewModels';

import { ana } from '../../_shell/__tests__/summaries';
import PublishDialog from '../PublishDialog';
import { renderInWorkspace } from './versionSetup';

const { router } = vi.hoisted(() => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/draft/overview',
  useRouter: () => router,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));

const issue = (columns: Partial<Issue>): Issue => ({
  id: 'one',
  severity: 'blocks-publishing',
  message: 'A stage has no prompt.',
  place: { page: 'stage', stageId: 'stage-1' },
  dismissible: false,
  ...columns,
});

const advice = issue({
  id: 'two',
  severity: 'advice',
  message: 'An attribute is not used.',
  place: { page: 'codebook' },
});

const ready: Partial<PublishReview> = {
  nextVersion: 4,
  liveVersion: 3,
  changes: [
    {
      id: 'moved',
      area: 'path',
      kind: 'moved',
      label: 'About you',
      what: 'Ego Form',
      before: 'At the beginning',
      after: 'After “Consent”',
      detail: [],
      affectsData: false,
      place: { page: 'stage', stageId: 'stage-1' },
    },
  ],
  staying: [
    { versionNumber: 3, inProgress: 4, completed: 5 },
    { versionNumber: 2, inProgress: 2, completed: 18 },
  ],
};

const Host = () => {
  const [open, setOpen] = useState(true);
  return (
    <main>
      <button type="button" onClick={() => setOpen(true)}>
        Open again
      </button>
      <PublishDialog open={open} onOpenChange={setOpen} />
    </main>
  );
};

const open = (review: Partial<PublishReview> = {}) => {
  const client = createFakeClient({
    protocol: fixtureProtocol(),
    review: { ...ready, ...review },
  });
  const confirm = vi.spyOn(client.publish, 'confirm');
  renderInWorkspace(<Host />, { client });
  return { client, confirm };
};

const publishButton = () =>
  screen.findByRole('button', { name: 'Publish version 4' });
const noteField = () => screen.getByRole('textbox', { name: /Version note/ });

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the dialog that publishes the draft', () => {
  it('says what happens to interviews, version by version', async () => {
    open();
    await publishButton();
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText('6 interviews in progress')).toBeVisible();
    expect(dialog.getByText('4 on version 3')).toBeVisible();
    expect(dialog.getByText('2 on version 2')).toBeVisible();
    expect(dialog.getByText('23 completed interviews')).toBeVisible();
    expect(dialog.getByText('1 change since version 3')).toBeVisible();
    expect(
      dialog.queryByText('The draft is based on an earlier version'),
    ).not.toBeInTheDocument();
  });

  it('separates problems from advice, and opens the place of each', async () => {
    open({ issues: [issue({}), advice] });
    await screen.findByRole('dialog', {
      name: 'Version 4 cannot be published yet',
    });
    const group = (name: string) => {
      const section = screen.getByRole('heading', { name }).closest('section');
      if (section === null) throw new Error('The heading has no section');
      return within(section);
    };
    const problems = group('Fix these before you publish');
    const suggestions = group('You can publish without fixing this');
    expect(problems.getAllByRole('listitem')).toHaveLength(1);
    expect(problems.getByText('A stage has no prompt.')).toBeVisible();
    expect(suggestions.getAllByRole('listitem')).toHaveLength(1);
    expect(suggestions.getByText('An attribute is not used.')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Publish version 4' }),
    ).not.toBeInTheDocument();

    fireEvent.click(problems.getByRole('button', { name: 'Open' }));
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/draft/stages/stage-1',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open again' }));
    fireEvent.click(
      within(
        (await screen.findByText('An attribute is not used.')).closest('li') ??
          document.body,
      ).getByRole('button', { name: 'Open' }),
    );
    await waitFor(() =>
      expect(router.push.mock.calls[1]?.[0]).toBe(
        '/dashboard/protocols/study/draft/codebook',
      ),
    );
  });

  it('can be published with advice', async () => {
    open({ issues: [advice] });
    expect(await publishButton()).toBeVisible();
    expect(
      screen.getByRole('heading', {
        name: 'You can publish without fixing this',
      }),
    ).toBeVisible();
  });

  it('publishes once when Publish is pressed twice', async () => {
    const { confirm } = open();
    let finish: () => void = () => undefined;
    confirm.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ data: { versionNumber: 4 }, error: null });
        }),
    );
    fireEvent.click(await publishButton());
    fireEvent.click(
      await screen.findByRole('button', { name: 'Publishing version 4…' }),
    );
    expect(confirm).toHaveBeenCalledOnce();
    act(() => finish());
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it('sends the same request again after the answer was lost', async () => {
    const { confirm } = open();
    confirm.mockResolvedValueOnce({ data: null, error: 'No answer.' });
    fireEvent.click(await publishButton());
    expect(await screen.findByText(/No answer\./)).toHaveTextContent(
      'Only one version will be created.',
    );
    fireEvent.click(await publishButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
    const [first, second] = confirm.mock.calls.map(([request]) => request);
    expect(first?.requestId).toBeTruthy();
    expect(second).toEqual(first);
  });

  it('keeps the note and shows the new review when the draft has changed', async () => {
    const { client, confirm } = open();
    const review = vi.spyOn(client.publish, 'review');
    await publishButton();
    fireEvent.change(noteField(), { target: { value: 'Shorter consent' } });
    const { data } = await createFakeClient({
      protocol: fixtureProtocol(),
      review: { ...ready, changes: [], nextVersion: 4 },
    }).publish.review();
    if (data === null) throw new Error('There is no review');
    review.mockResolvedValue({ data: { ...data, sequence: 8 }, error: null });
    confirm.mockResolvedValueOnce({ data: null, error: 'draft-changed' });
    fireEvent.click(await publishButton());

    expect(await screen.findByText('The draft has changed')).toBeVisible();
    expect(
      screen.getByText('No changes to the content since version 3'),
    ).toBeVisible();
    expect(noteField()).toHaveValue('Shorter consent');
    fireEvent.click(await publishButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
    const [first, second] = confirm.mock.calls.map(([request]) => request);
    expect(second).toMatchObject({
      reviewedSequence: 8,
      note: 'Shorter consent',
    });
    expect(second?.requestId).not.toBe(first?.requestId);
  });

  it('says that there is nothing to publish', async () => {
    open({ unchanged: true, issues: [issue({})] });
    expect(
      await screen.findByRole('dialog', { name: 'No changes to publish' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /Publish version/ }),
    ).not.toBeInTheDocument();
  });

  it('warns when the draft is based on an older version than the live one', async () => {
    open({ basedOnOlderThanLive: { based: 2, live: 3 } });
    await publishButton();
    expect(
      screen.getByText('The draft is based on an earlier version'),
    ).toBeVisible();
    expect(screen.getByText(/started from version 2/)).toBeVisible();
  });

  it('lists the changes to the data', async () => {
    open({ dataChanges: ['The attribute “age” was removed.'] });
    await publishButton();
    expect(screen.getByText('The attribute “age” was removed.')).toBeVisible();
  });

  it('says that the person is no longer editing when another person takes over', async () => {
    const { client } = open();
    await publishButton();
    act(() =>
      client.setLease({
        status: 'following',
        editor: ana,
        tab: 'other-user',
        openStageId: null,
        savedAt: null,
        canStartNow: false,
        requested: false,
      }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'You are no longer editing' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Publish version 4' }),
    ).not.toBeInTheDocument();
  });

  it('says so too when only the server knows it', async () => {
    const { confirm } = open();
    confirm.mockResolvedValueOnce({ data: null, error: 'not-editor' });
    fireEvent.click(await publishButton());
    expect(
      await screen.findByRole('dialog', { name: 'You are no longer editing' }),
    ).toBeVisible();
  });

  it('does not review a draft with a change that is not saved', async () => {
    const client = createFakeClient({
      protocol: fixtureProtocol(),
      saves: { failed: true, retry: () => undefined },
      review: ready,
    });
    const review = vi.spyOn(client.publish, 'review');
    renderInWorkspace(<Host />, { client });
    expect(
      await screen.findByRole('dialog', {
        name: 'The draft could not be checked',
      }),
    ).toBeVisible();
    expect(review).not.toHaveBeenCalled();
  });

  it('keeps the note when it is closed and opened again', async () => {
    open();
    await publishButton();
    fireEvent.change(noteField(), { target: { value: 'Shorter consent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open again' }));
    await publishButton();
    expect(noteField()).toHaveValue('Shorter consent');
  });
});
