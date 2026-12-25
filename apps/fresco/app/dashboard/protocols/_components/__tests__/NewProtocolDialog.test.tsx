import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Activity, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LeaveGuardProvider,
  useGuardedRouter,
} from '~/components/navigation/LeaveGuard';

import NewProtocolDialog from '../NewProtocolDialog';
import ShowInFresco from '../testing/ShowInFresco';

const { router, createBlankProtocol } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  createBlankProtocol: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols',
  useRouter: () => router,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/createProtocol', () => ({
  createBlankProtocol,
  createProtocolFromTemplate: vi.fn(),
}));

const risk = { id: 'risk', name: 'Risk Networks' };

function Page({ template }: Readonly<{ template?: typeof risk }>) {
  const { push } = useGuardedRouter();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Open
      </button>
      <button type="button" onClick={() => void push('/dashboard/settings')}>
        Leave
      </button>
      <NewProtocolDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        template={template}
        onCreated={() => void push('/dashboard/interviews')}
      />
    </>
  );
}

const inFresco = (
  template?: typeof risk,
  mode: 'visible' | 'hidden' = 'visible',
) => (
  <ShowInFresco>
    <LeaveGuardProvider>
      <Activity mode={mode}>
        <Page template={template} />
      </Activity>
    </LeaveGuardProvider>
  </ShowInFresco>
);
const show = (template?: typeof risk) => render(inFresco(template));

const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name, hidden: true }));
const openDialog = () => {
  press('Open');
  return screen.findByRole('textbox', { name: 'Protocol Name' });
};
const typeName = async (value: string) =>
  fireEvent.change(await openDialog(), { target: { value } });
/** Also when the dialog has finished its animation, and has left the page. */
const expectClosed = () =>
  waitFor(() =>
    expect(
      screen.queryByRole('dialog', { hidden: true }),
    ).not.toBeInTheDocument(),
  );
/** The guard replaces the entry in the history that it added itself. */
const visited = () =>
  [...router.push.mock.calls, ...router.replace.mock.calls].map(([to]) => to);
const question = { name: 'Leave without creating the protocol?' };

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, '', '/dashboard/protocols');
});

describe('closing the dialog for a new protocol', () => {
  it.each(['Escape', 'Cancel'])(
    'asks before %s loses what was typed',
    async (way) => {
      show();
      await typeName('Friendship study');
      if (way === 'Escape') {
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      } else press('Cancel');
      const asked = await screen.findByRole('dialog', question);
      fireEvent.click(within(asked).getByRole('button', { name: 'Stay' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', question)).not.toBeInTheDocument(),
      );
      expect(
        screen.getByRole('textbox', { name: 'Protocol Name' }),
      ).toHaveValue('Friendship study');

      press('Cancel');
      fireEvent.click(
        within(await screen.findByRole('dialog', question)).getByRole(
          'button',
          { name: 'Leave' },
        ),
      );
      await expectClosed();
      expect(await openDialog()).toHaveValue('');
    },
  );

  it.each([
    { state: 'nothing was typed', template: undefined },
    { state: 'the name is the one of the template', template: risk },
  ])('does not ask when $state', async ({ template }) => {
    show(template);
    await openDialog();
    press('Cancel');
    await expectClosed();
  });

  it('does not ask when the typed name was removed again', async () => {
    show();
    await typeName('Friendship study');
    fireEvent.change(screen.getByRole('textbox', { name: 'Protocol Name' }), {
      target: { value: '' },
    });
    press('Cancel');
    await expectClosed();
  });

  it('stays open with the input while the protocol is being created', async () => {
    let fail = () => {};
    createBlankProtocol.mockReturnValue(
      new Promise((_, reject) => {
        fail = () => reject(new Error('No connection'));
      }),
    );
    show();
    await typeName('Friendship study');
    press('Create Protocol');
    await waitFor(() => expect(createBlankProtocol).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    act(() => fail());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled(),
    );
    expect(screen.getByRole('textbox', { name: 'Protocol Name' })).toHaveValue(
      'Friendship study',
    );
  });

  it('does not open a protocol that was created after the page was left', async () => {
    let create = () => {};
    createBlankProtocol.mockReturnValue(
      new Promise((resolve) => {
        create = () => resolve({ lineageId: 'new-lineage' });
      }),
    );
    const { rerender } = show();
    await typeName('Friendship study');
    press('Create Protocol');
    await waitFor(() => expect(createBlankProtocol).toHaveBeenCalledOnce());
    // Next hides a page that was left, and shows it again with its state.
    rerender(inFresco(undefined, 'hidden'));
    await act(async () => create());
    expect(visited()).toEqual([]);
    rerender(inFresco());
    await expectClosed();
  });

  it('asks also where no page is guarded, as in the setup of Fresco', async () => {
    render(
      <ShowInFresco>
        <Page />
      </ShowInFresco>,
    );
    await typeName('Friendship study');
    press('Cancel');
    expect(await screen.findByRole('dialog', question)).toBeVisible();
  });

  it('keeps nothing of a protocol that was created', async () => {
    createBlankProtocol.mockResolvedValue({ lineageId: 'new' });
    show();
    await typeName('Friendship study');
    press('Create Protocol');
    await expectClosed();
    expect(await openDialog()).toHaveValue('');
  });
});

describe('a new protocol in a regional language', () => {
  const createInMexicanSpanish = async () => {
    createBlankProtocol.mockResolvedValue({ lineageId: 'new' });
    show();
    await typeName('Friendship study');
    const languages = screen.getByRole('combobox', {
      name: 'Protocol languages',
    });
    fireEvent.click(languages);
    const list = within(await screen.findByRole('listbox'));
    fireEvent.click(list.getByRole('option', { name: /\(es-MX\)/ }));
    fireEvent.click(list.getByRole('option', { name: /\(en\)/ }));
    fireEvent.keyDown(languages, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument(),
    );
    press('Create Protocol');
    const asked = await screen.findByRole('dialog', {
      name: 'Also add Spanish?',
    });
    expect(createBlankProtocol).not.toHaveBeenCalled();
    return within(asked);
  };

  it.each([
    { answer: 'Add Spanish', locales: ['es-MX', 'es'] },
    { answer: 'Don’t add Spanish', locales: ['es-MX'] },
  ])(
    'offers the base language, and creates the protocol after “$answer”',
    async ({ answer, locales }) => {
      const asked = await createInMexicanSpanish();
      fireEvent.click(asked.getByRole('button', { name: answer }));
      await expectClosed();
      expect(createBlankProtocol).toHaveBeenCalledExactlyOnceWith({
        name: 'Friendship study',
        locales,
        defaultLocale: 'es-MX',
      });
      expect(visited()).toEqual(['/dashboard/interviews']);
    },
  );

  it('asks before the page is left while the base language is offered', async () => {
    await createInMexicanSpanish();
    press('Leave');
    const asked = await screen.findByRole('dialog', question);
    expect(visited()).toEqual([]);
    fireEvent.click(within(asked).getByRole('button', { name: 'Leave' }));
    await waitFor(() => expect(visited()).toEqual(['/dashboard/settings']));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', {
          name: 'Also add Spanish?',
          hidden: true,
        }),
      ).not.toBeInTheDocument(),
    );
    expect(createBlankProtocol).not.toHaveBeenCalled();
  });
});

describe('leaving the page while the dialog for a new protocol is open', () => {
  it('asks when a name was typed, and leaves only after the answer', async () => {
    show();
    await typeName('Friendship study');
    press('Leave');
    const asked = await screen.findByRole('dialog', question);
    fireEvent.click(within(asked).getByRole('button', { name: 'Stay' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', question)).not.toBeInTheDocument(),
    );
    expect(visited()).toEqual([]);
    expect(screen.getByRole('textbox', { name: 'Protocol Name' })).toHaveValue(
      'Friendship study',
    );

    press('Leave');
    fireEvent.click(
      within(await screen.findByRole('dialog', question)).getByRole('button', {
        name: 'Leave',
      }),
    );
    await waitFor(() => expect(visited()).toEqual(['/dashboard/settings']));
  });

  it.each([
    { state: 'nothing was typed', template: undefined },
    { state: 'the name is the one of the template', template: risk },
  ])('does not ask when $state', async ({ template }) => {
    show(template);
    await openDialog();
    press('Leave');
    await waitFor(() => expect(visited()).toEqual(['/dashboard/settings']));
    expect(screen.queryByRole('dialog', question)).not.toBeInTheDocument();
  });

  it('does not ask before the protocol that was created opens', async () => {
    createBlankProtocol.mockResolvedValue({ lineageId: 'new' });
    show();
    await typeName('Friendship study');
    press('Create Protocol');
    await waitFor(() => expect(visited()).toEqual(['/dashboard/interviews']));
    expect(screen.queryByRole('dialog', question)).not.toBeInTheDocument();
  });
});
