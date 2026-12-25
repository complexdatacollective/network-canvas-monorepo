import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

import { renderInWorkspace } from '../../_shell/__tests__/renderInWorkspace';
import { studySummary } from '../../_shell/__tests__/summaries';
import ComparePage from '../ComparePage';

const { router } = vi.hoisted(() => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  },
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/draft/compare',
  useRouter: () => router,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));

const earlier = fixtureProtocol();
const [first, second, third, ...others] = earlier.stages;
if (!first || !second || !third) throw new Error('A stage is missing');

/** The first stage has another name, and is now after the third one. */
const later: CurrentProtocol = {
  ...earlier,
  stages: [
    second,
    third,
    Object.assign(structuredClone(first), { label: 'A new name' }),
    ...others,
  ],
};

const open = ({
  source = 'draft' as SourceId,
  search = '',
  published = {} as Record<string, CurrentProtocol | null>,
} = {}) => {
  const client = createFakeClient({
    protocol: later,
    published: { 'row-3': earlier, 'row-1': null, ...published },
  });
  const read = vi.spyOn(client.versions, 'read');
  const onSearch = vi.fn<(search: string) => void>();
  renderInWorkspace(<ComparePage />, { client, source, search, onSearch });
  return { client, read, onSearch };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('the comparison of two versions', () => {
  it('matches stages by id, and shows a move apart from an edit', async () => {
    open();
    const order = await screen.findByRole('heading', {
      name: 'Order and skip logic',
    });
    const rows = (heading: HTMLElement) =>
      within(heading.closest('section') ?? document.body)
        .getAllByRole('listitem')
        .map((row) => row.textContent);
    expect(rows(order)).toEqual([expect.stringMatching(/^MovedA new name/)]);
    expect(rows(screen.getByRole('heading', { name: 'Stages' }))).toEqual([
      expect.stringMatching(/^EditedA new name/),
    ]);
    expect(screen.queryByText('Added')).not.toBeInTheDocument();
    expect(screen.queryByText('Removed')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Changes in the draft' }),
    ).toBeVisible();
    expect(screen.getByText(/^2 changes since version 3\./)).toBeVisible();
  });

  it('opens an item in the later version', async () => {
    open();
    const [button] = await screen.findAllByRole('button', {
      name: 'Open A new name',
    });
    if (button) fireEvent.click(button);
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        `/dashboard/protocols/study/draft/stages/${encodeURIComponent(first.id)}`,
      ),
    );
  });

  it('compares with the version in the address, and with another one', async () => {
    const { read, onSearch } = open({ search: '?with=v2' });
    await waitFor(() => expect(read).toHaveBeenCalledWith('row-2'));
    expect(
      await screen.findByText(/^No changes since version 2\./),
    ).toBeVisible();
    const field = screen.getByRole('combobox', { name: 'Compare with' });
    field.focus();
    fireEvent.change(field, { target: { value: 'v3' } });
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('?with=v3'));
    expect(
      await screen.findByText(/^2 changes since version 3\./),
    ).toBeVisible();
    expect(field).toHaveFocus();
  });

  it('keeps the focus on the field when it changes its column', async () => {
    open({ source: 'v2', search: '?with=v1' });
    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Compare with' }),
      { target: { value: 'v3' } },
    );
    await screen.findByRole('heading', { name: 'Changes in version 3' });
    expect(
      screen.getByRole('combobox', { name: 'Compare with' }),
    ).toHaveFocus();
  });

  it('puts the older version first, whichever one is open', async () => {
    open({ source: 'v2', search: '?with=v3' });
    expect(
      await screen.findByRole('heading', { name: 'Changes in version 3' }),
    ).toBeVisible();
    expect(
      await screen.findByText(/^2 changes since version 2\./),
    ).toBeVisible();
  });

  it('opens the draft to compare a version with it', async () => {
    open({ source: 'v2', search: '?with=v3' });
    fireEvent.change(
      await screen.findByRole('combobox', { name: 'Compare with' }),
      { target: { value: 'draft' } },
    );
    await waitFor(() =>
      expect(router.push.mock.calls[0]?.[0]).toBe(
        '/dashboard/protocols/study/draft/compare?with=v2',
      ),
    );
  });

  it('says that a version of an older schema cannot be compared', async () => {
    open({ search: '?with=v1' });
    expect(
      await screen.findByText('These versions cannot be compared'),
    ).toBeVisible();
    expect(screen.getByText(/^Version 1 uses an older schema\./)).toBeVisible();
  });

  it('loads a version again after a failure', async () => {
    const client = createFakeClient({
      protocol: later,
      published: { 'row-3': earlier },
    });
    vi.spyOn(client.versions, 'read').mockResolvedValueOnce({
      data: null,
      error: 'The server gave no answer.',
    });
    renderInWorkspace(<ComparePage />, { client });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText(/^2 changes since version 3\./),
    ).toBeVisible();
  });

  it('says that there is nothing to compare with', () => {
    renderInWorkspace(<ComparePage />, {
      client: createFakeClient({ protocol: later }),
      summary: { ...studySummary, live: null, versions: [] },
    });
    expect(
      screen.getByText('There is no other version to compare with yet.'),
    ).toBeVisible();
  });
});
