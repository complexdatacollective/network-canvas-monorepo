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
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type {
  Issue,
  LeaseView,
  PublishReview,
} from '~/lib/protocol-editing/viewModels';

import { renderInWorkspace } from '../../_shell/__tests__/renderInWorkspace';
import { following } from '../../_shell/__tests__/summaries';
import PublishDialog from '../PublishDialog';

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
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));

const issue = (columns: Partial<Issue>): Issue => ({
  id: 'one',
  severity: 'blocks-publishing',
  message: 'A stage has no prompt.',
  place: { page: 'stage', stageId: 'stage-1' },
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

type PublishOutcome = Awaited<
  ReturnType<ProtocolEditingClient['publish']['confirm']>
>;

const editing: LeaseView = { status: 'editing', request: null };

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

const scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom does not have it.
  Element.prototype.scrollIntoView = scrollIntoView;
});

describe('the dialog that publishes the draft', () => {
  it('says what happens to interviews', async () => {
    open();
    await publishButton();
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/^New interviews use version 4/)).toHaveTextContent(
      '6 interviews in progress and 23 completed interviews stay on the versions that they started with.',
    );
    expect(dialog.getByText('1 change since version 3')).toBeVisible();
    expect(
      dialog.queryByText('The draft is based on an earlier version'),
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      { inProgress: 1, completed: 0 },
      '1 interview in progress stays on version 3.',
    ],
    [
      { inProgress: 0, completed: 12 },
      '12 completed interviews stay on version 3.',
    ],
    [
      { inProgress: 3, completed: 12 },
      '3 interviews in progress and 12 completed interviews stay on version 3.',
    ],
  ])('names the version of existing interviews: %o', async (counts, text) => {
    open({
      staying: [
        { versionNumber: 3, ...counts },
        { versionNumber: 2, inProgress: 0, completed: 0 },
      ],
    });
    await publishButton();
    expect(screen.getByText(/^New interviews use/)).toHaveTextContent(text);
  });

  it('does not mention interviews when there are none', async () => {
    open({ staying: [{ versionNumber: 3, inProgress: 0, completed: 0 }] });
    await publishButton();
    expect(screen.getByText(/^New interviews use/).textContent).toBe(
      'New interviews use version 4 as soon as it is published. Participant links stay the same.',
    );
  });

  it('shows a long list of changes on request', async () => {
    const [moved] = ready.changes ?? [];
    if (!moved) throw new Error('There is no change');
    open({
      changes: Array.from({ length: 15 }, (_, index) => ({
        ...moved,
        id: `change-${index}`,
        label: `Stage ${index + 1}`,
      })),
    });
    await publishButton();
    expect(screen.getByText('Stage 3')).toBeVisible();
    expect(screen.queryByText('Stage 4')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Show all 15 changes' });
    fireEvent.click(toggle);
    expect(screen.getByText('Stage 15')).toBeVisible();
    expect(toggle).toHaveAccessibleName('Show fewer changes');
  });

  it('shows the earlier name of an item that was renamed', async () => {
    const [moved] = ready.changes ?? [];
    if (!moved) throw new Error('There is no change');
    open({
      changes: [
        { ...moved, kind: 'edited', before: 'Family', after: moved.label },
      ],
    });
    await publishButton();
    expect(screen.getByText('Previously “Family”')).toBeVisible();
    expect(screen.getAllByText(moved.label)).toHaveLength(1);
  });

  it('opens the comparison with the live version', async () => {
    open();
    await publishButton();
    fireEvent.click(screen.getByRole('button', { name: 'Compare in detail' }));
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/draft/compare?with=v3',
      ),
    );
  });

  it('names the stage of a problem, and the parts in it', async () => {
    open({
      issues: [issue({ location: ['Stage “Friends”', 'Prompt 2'] })],
    });
    const [button] = await screen.findAllByRole('button', { name: 'Open' });
    expect(button).toHaveAccessibleDescription(
      'Stage “Friends” Prompt 2 A stage has no prompt.',
    );
  });

  it('separates problems from advice, and opens the place of each', async () => {
    open({ issues: [issue({}), advice] });
    await screen.findByRole('dialog', {
      name: 'Version 4 cannot be published yet',
    });
    const group = (name: string) => {
      const notice = screen.getByRole('heading', { name }).parentElement;
      if (notice === null) throw new Error('The heading has no notice');
      return within(notice);
    };
    const problems = group('Fix this problem before you publish');
    const suggestions = group('These problems do not prevent publishing');
    expect(problems.getAllByRole('listitem')).toHaveLength(1);
    expect(problems.getByText('A stage has no prompt.')).toBeVisible();
    expect(
      suggestions.queryByText('A stage has no prompt.'),
    ).not.toBeInTheDocument();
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
        name: 'These problems do not prevent publishing',
      }),
    ).toBeVisible();
  });

  it('gives the advice that the menu counts', async () => {
    const protocol = {
      ...fixtureProtocol(),
      assetManifest: {
        logo: {
          id: 'logo',
          name: 'Logo',
          type: 'image' as const,
          source: 'logo.png',
        },
      },
    };
    renderInWorkspace(<Host />, {
      client: createFakeClient({ protocol, review: ready }),
    });
    await publishButton();
    const suggestions = screen
      .getByRole('heading', {
        name: 'This problem does not prevent publishing',
      })
      .closest('[role=status]');
    expect(suggestions).toHaveTextContent(
      '1 resource is not used by any stage.',
    );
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
    await waitFor(() =>
      expect(router.push.mock.calls.map(([to]) => to)).toEqual([
        '/dashboard/protocols/study/v4/overview',
      ]),
    );
  });

  it('sends the same request again after the answer was lost', async () => {
    const { confirm } = open();
    confirm.mockResolvedValueOnce({ data: null, error: 'No answer.' });
    fireEvent.click(await publishButton());
    expect(await screen.findByText(/No answer\./)).toHaveTextContent(
      'Only one version will be created.',
    );
    expect(scrollIntoView).toHaveBeenCalledOnce();
    fireEvent.click(await publishButton());
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
    const [first, second] = confirm.mock.calls.map(([request]) => request);
    expect(first?.requestId).toBeTruthy();
    expect(second).toEqual(first);
  });

  describe('when the answer to a publication is lost', () => {
    const lose = async () => {
      const shown = open();
      const review = vi.spyOn(shown.client.publish, 'review');
      shown.confirm.mockResolvedValueOnce({ data: null, error: 'No answer.' });
      fireEvent.click(await publishButton());
      await screen.findByText(/No answer\./);
      review.mockClear();
      return { ...shown, review };
    };
    const expectUncertain = async () => {
      expect(await publishButton()).toBeVisible();
      expect(
        screen.getByText('Fresco cannot confirm that the version is published'),
      ).toBeVisible();
      expect(screen.queryByText(/was not published/)).not.toBeInTheDocument();
    };
    const requests = (confirm: Awaited<ReturnType<typeof lose>>['confirm']) =>
      confirm.mock.calls.map(([request]) => request);

    it('can be asked for again after the lease is lost', async () => {
      const { client, confirm } = await lose();
      act(() => client.setLease(following));
      await expectUncertain();

      confirm.mockResolvedValueOnce({
        data: { versionNumber: 4 },
        error: null,
      });
      fireEvent.click(await publishButton());
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      const [first, second] = requests(confirm);
      expect(second).toEqual(first);
    });

    it('says that nothing was published when the server says so', async () => {
      const { client, confirm } = await lose();
      act(() => client.setLease(following));
      confirm.mockResolvedValueOnce({ data: null, error: 'not-editor' });
      fireEvent.click(await publishButton());
      expect(
        await screen.findByRole('dialog', {
          name: 'You are no longer editing',
        }),
      ).toBeVisible();
      expect(screen.getByText(/The draft was not published\./)).toBeVisible();
    });

    it('keeps the request when the lease comes back', async () => {
      const { client, confirm, review } = await lose();
      act(() => client.setLease(following));
      act(() => client.setLease(editing));
      await expectUncertain();
      fireEvent.click(await publishButton());
      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
      const [first, second] = requests(confirm);
      expect(second).toEqual(first);
      expect(review).not.toHaveBeenCalled();
    });

    it('keeps the request when a check ends after it was sent', async () => {
      const { client, confirm } = open();
      await publishButton();
      const { data } = await client.publish.review();
      let finishCheck: () => void = () => undefined;
      vi.spyOn(client.publish, 'review').mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishCheck = () => {
              if (data) resolve({ data, error: null });
            };
          }),
      );
      act(() => client.setLease(following));
      act(() => client.setLease(editing));
      await waitFor(() => expect(client.publish.review).toHaveBeenCalled());
      confirm.mockResolvedValueOnce({ data: null, error: 'No answer.' });
      fireEvent.click(await publishButton());
      await screen.findByText(/No answer\./);
      await act(async () => {
        finishCheck();
        await Promise.resolve();
      });
      fireEvent.click(await publishButton());
      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
      const [first, second] = requests(confirm);
      expect(second).toEqual(first);
    });

    it('keeps the request when the dialog is closed and opened again', async () => {
      const { client, confirm } = await lose();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      act(() => client.setLease(following));
      fireEvent.click(screen.getByRole('button', { name: 'Open again' }));
      await expectUncertain();
      fireEvent.click(await publishButton());
      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
      const [first, second] = requests(confirm);
      expect(second).toEqual(first);
    });
  });

  describe('when the lease is lost while the draft is published', () => {
    const publishAndLose = async () => {
      const { client, confirm } = open();
      let answer: (outcome: PublishOutcome) => void = () => undefined;
      confirm.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      );
      fireEvent.click(await publishButton());
      await screen.findByRole('button', { name: 'Publishing version 4…' });
      act(() => client.setLease(following));
      expect(
        screen.getByRole('button', { name: 'Publishing version 4…' }),
      ).toBeVisible();
      expect(
        screen.getByRole('dialog', { name: 'Publish version 4' }),
      ).toBeVisible();
      expect(screen.queryByText(/was not published/)).not.toBeInTheDocument();
      return async (outcome: PublishOutcome) => {
        await act(async () => {
          answer(outcome);
          await Promise.resolve();
        });
      };
    };

    it('waits for the answer, and closes when the version is published', async () => {
      const answer = await publishAndLose();
      await answer({ data: { versionNumber: 4 }, error: null });
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    });

    it('cannot confirm the version when the answer is lost too', async () => {
      const answer = await publishAndLose();
      await answer({ data: null, error: 'No answer.' });
      expect(
        screen.getByText('Fresco cannot confirm that the version is published'),
      ).toBeVisible();
      expect(await publishButton()).toBeVisible();
      expect(screen.queryByText(/was not published/)).not.toBeInTheDocument();
    });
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
      screen.getByText(
        'Only the files of resources have changed since version 3.',
      ),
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
    act(() => client.setLease(following));
    expect(
      await screen.findByRole('dialog', { name: 'You are no longer editing' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Publish version 4' }),
    ).not.toBeInTheDocument();
    // The person may have published it before the page was loaded again.
    expect(screen.queryByText(/was not published/)).not.toBeInTheDocument();
  });

  it('says so too when only the server knows it', async () => {
    const { confirm } = open();
    confirm.mockResolvedValueOnce({ data: null, error: 'not-editor' });
    fireEvent.click(await publishButton());
    expect(
      await screen.findByRole('dialog', { name: 'You are no longer editing' }),
    ).toBeVisible();
    expect(screen.getByText(/The draft was not published\./)).toBeVisible();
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
