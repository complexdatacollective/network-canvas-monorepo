import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { exampleTemplates } from '~/app/dashboard/protocols/_components/testing/exampleTemplates';
import {
  care,
  isolation,
} from '~/app/dashboard/protocols/_components/testing/listedProtocols';
import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';
import type { ListedProtocol } from '~/queries/protocolSummary';

import AddProtocol from '../OnboardSteps/AddProtocol';

const onUrlUpdate = vi.fn();
const { push, refresh, createBlankProtocol } = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  createBlankProtocol: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/createProtocol', () => ({
  createBlankProtocol,
  createProtocolFromTemplate: vi.fn(),
}));
vi.mock('~/hooks/useProtocolImport', () => ({
  useProtocolImport: () => ({ importProtocols: vi.fn(), isAsking: false }),
}));

const show = (protocols: readonly ListedProtocol[]) =>
  render(
    <NuqsTestingAdapter searchParams="?step=3" onUrlUpdate={onUrlUpdate}>
      <ShowInFresco>
        <AddProtocol
          protocols={protocols}
          templates={exampleTemplates}
          storageReady
        />
      </ShowInFresco>
    </NuqsTestingAdapter>,
  );

beforeEach(() => vi.clearAllMocks());

describe('the setup step that adds a protocol', () => {
  it.each([
    ['without a protocol', []],
    ['with a protocol', [isolation]],
  ])('leads to the next step %s', async (_name, protocols) => {
    show(protocols);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await vi.waitFor(() =>
      expect(onUrlUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ queryString: '?step=4' }),
      ),
    );
  });

  it('lists the protocols, and says when a draft can be edited', () => {
    show([care, isolation]);
    const [published, draft] = screen.getAllByRole('listitem');
    expect(published).toHaveTextContent('Care & Support Networks');
    expect(published).toHaveTextContent('Live');
    expect(published).not.toHaveTextContent('when setup is complete');
    expect(draft).toHaveTextContent('Social Connection & Isolation');
    expect(draft).toHaveTextContent('Draft');
    expect(draft).toHaveTextContent('You can edit it when setup is complete.');
  });

  it('shows the templates without leaving the setup', async () => {
    show([]);
    fireEvent.click(screen.getByRole('button', { name: 'Browse templates' }));
    expect(
      await screen.findByRole('button', { name: 'Use this template' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      screen.getByRole('heading', { name: 'Create a new protocol' }),
    ).toBeVisible();
    expect(push).not.toHaveBeenCalled();
  });

  it('creates a protocol and stays in the setup', async () => {
    createBlankProtocol.mockResolvedValue({
      status: 'created',
      lineageId: 'new',
      name: 'Friends',
    });
    show([]);
    fireEvent.click(screen.getByRole('button', { name: 'New protocol' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByRole('textbox', { name: /Protocol name/i }), {
      target: { value: 'Friends' },
    });
    fireEvent.click(dialog.getByRole('button', { name: /Create protocol/i }));

    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(push).not.toHaveBeenCalled();
  });
});
