import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { type Route } from 'next';
import {
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  useState,
  useSyncExternalStore,
} from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Link from '~/components/Link';
import GuardedLink from '~/components/navigation/GuardedLink';
import {
  LeaveGuardProvider,
  useGuardedRouter,
  useLeaveCheck,
  useLeavePermission,
} from '~/components/navigation/LeaveGuard';

// A router that treats the browser history as Next's does: a navigation adds or
// replaces an entry, and Back only changes the address.
const { addressListeners, router } = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const navigate = (kind: 'pushState' | 'replaceState') => (to: string) => {
    window.history[kind]({ __NA: true }, '', to);
    for (const listener of listeners) listener();
  };
  return {
    addressListeners: listeners,
    router: {
      push: vi.fn(navigate('pushState')),
      replace: vi.fn(navigate('replaceState')),
    },
  };
});

const subscribe = (listener: () => void) => {
  addressListeners.add(listener);
  window.addEventListener('popstate', listener);
  return () => {
    addressListeners.delete(listener);
    window.removeEventListener('popstate', listener);
  };
};
const usePathnameStub = () =>
  useSyncExternalStore(subscribe, () => window.location.pathname);

vi.mock('next/navigation', () => ({
  usePathname: () => usePathnameStub(),
  useRouter: () => router,
}));

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    onNavigate,
    replace,
    scroll: _scroll,
    ...props
  }: ComponentProps<'a'> & {
    href: string;
    replace?: boolean;
    scroll?: boolean;
    onNavigate?: (event: { preventDefault: () => void }) => void;
  }) => (
    <a
      href={href}
      {...props}
      onClick={(event: MouseEvent) => {
        event.preventDefault();
        if (event.metaKey) return;
        let prevented = false;
        onNavigate?.({
          preventDefault: () => {
            prevented = true;
          },
        });
        if (!prevented) router[replace ? 'replace' : 'push'](href);
      }}
    >
      {children}
    </a>
  ),
}));

const ask = vi.fn<() => Promise<boolean>>();
const discard = vi.fn();

function Editor({ onDiscard }: { onDiscard?: () => void }) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState('');
  useLeaveCheck({
    hasUnsaved: () => text !== saved,
    ask,
    discard: onDiscard,
  });
  return (
    <>
      <input
        aria-label="Label"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <button type="button" onClick={() => setSaved(text)}>
        Save
      </button>
    </>
  );
}

function Controls() {
  const guarded = useGuardedRouter();
  const mayLeave = useLeavePermission();
  const [result, setResult] = useState('');
  const show = (value: Promise<boolean>) =>
    void value.then((outcome) => setResult(String(outcome)));
  return (
    <>
      <Link href="/dashboard/settings">Settings</Link>
      <Link href={'/stage#field' as Route}>Field</Link>
      <button
        type="button"
        onClick={() => show(guarded.push('/dashboard/settings'))}
      >
        Push
      </button>
      <button
        type="button"
        onClick={() => show(guarded.replace('/dashboard/settings'))}
      >
        Replace
      </button>
      <button
        type="button"
        onClick={() => show(guarded.push('/stage#field' as Route))}
      >
        Push field
      </button>
      <button type="button" onClick={() => show(mayLeave())}>
        Permission
      </button>
      <output>{result}</output>
    </>
  );
}

function App({
  children,
  onDiscard,
}: {
  children?: ReactNode;
  onDiscard?: () => void;
}) {
  const pathname = usePathnameStub();
  return (
    <LeaveGuardProvider>
      <Controls />
      {pathname === '/stage' && <Editor onDiscard={onDiscard} />}
      {children}
    </LeaveGuardProvider>
  );
}

const path = () => window.location.pathname;
const address = () => path() + window.location.hash;
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));
const pressLink = (name: string) =>
  fireEvent.click(screen.getByRole('link', { name }));

async function type(value: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value } });
  // The guard looks for unsaved work in the task after the event.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
}

/** Moves as the browser's own controls do, and lets every reaction finish. */
async function jump(delta: number) {
  await act(async () => {
    const arrived = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
    window.history.go(delta);
    await arrived;
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

const back = () => jump(-1);

async function settle() {
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));
}

/** A reload keeps the history and loses everything in memory. */
function reload(unmount: () => void) {
  window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  unmount();
  render(<App />);
}

beforeEach(() => {
  window.history.pushState({ __NA: true }, '', '/stages');
  window.history.pushState({ __NA: true }, '', '/stage');
  ask.mockReset().mockResolvedValue(false);
  discard.mockReset();
  router.push.mockClear();
  router.replace.mockClear();
});

describe('a page without unsaved work', () => {
  it.each([
    ['a link', () => pressLink('Settings')],
    ['push', () => press('Push')],
  ])('is left by %s without a question', async (_name, leave) => {
    render(<App />);
    leave();
    await waitFor(() => expect(path()).toBe('/dashboard/settings'));
    expect(ask).not.toHaveBeenCalled();
    await back();
    expect(path()).toBe('/stage');
  });

  it('is left by Back without a question', async () => {
    render(<App />);
    await back();
    expect(path()).toBe('/stages');
    expect(ask).not.toHaveBeenCalled();
  });

  it('is left by one press of Back after the work was saved', async () => {
    render(<App />);
    await type('Name');
    press('Save');
    await settle();
    await back();
    expect(path()).toBe('/stages');
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('a page with unsaved work', () => {
  it.each([
    ['a link', async () => pressLink('Settings')],
    ['push', async () => press('Push')],
    ['replace', async () => press('Replace')],
    ['Back', back],
  ])('asks once for %s, and stays when refused', async (_name, leave) => {
    render(<App />);
    await type('Name');
    await leave();
    await settle();

    expect(ask).toHaveBeenCalledTimes(1);
    expect(path()).toBe('/stage');
    expect(screen.getByRole('textbox')).toHaveValue('Name');

    // Refusing does not use the guard up.
    await leave();
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(path()).toBe('/stage');
  });

  it.each([
    ['a link', async () => pressLink('Settings'), '/dashboard/settings'],
    ['push', async () => press('Push'), '/dashboard/settings'],
    ['Back', back, '/stages'],
  ])('is discarded and left by %s', async (_name, leave, destination) => {
    ask.mockResolvedValue(true);
    render(<App onDiscard={discard} />);
    await type('Name');
    await leave();
    await waitFor(() => expect(path()).toBe(destination));
    await settle();
    expect(path()).toBe(destination);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(discard).toHaveBeenCalledTimes(1);
  });

  it('leaves no second entry for the page behind', async () => {
    ask.mockResolvedValue(true);
    render(<App />);
    await type('Name');
    press('Push');
    await waitFor(() => expect(path()).toBe('/dashboard/settings'));
    await back();
    expect(path()).toBe('/stage');
    await back();
    expect(path()).toBe('/stages');
  });

  it('leaves no entry for the page behind when it is replaced', async () => {
    ask.mockResolvedValue(true);
    render(<App />);
    await type('Name');
    press('Replace');
    await waitFor(() => expect(path()).toBe('/dashboard/settings'));
    await back();
    expect(path()).toBe('/stages');
  });

  it('asks once when Back is pressed again while the question is open', async () => {
    const answer = Promise.withResolvers<boolean>();
    ask.mockReturnValue(answer.promise);
    render(<App />);
    await type('Name');
    await back();
    await back();
    expect(path()).toBe('/stage');
    expect(ask).toHaveBeenCalledTimes(1);
    answer.resolve(true);
    await waitFor(() => expect(path()).toBe('/stages'));
  });

  it.each([
    ['a link', () => pressLink('Field')],
    ['push', () => press('Push field')],
  ])('does not ask for %s to a place on the same page', async (_name, go) => {
    render(<App />);
    await type('Name');
    go();
    await settle();
    expect(window.location.hash).toBe('#field');
    expect(ask).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toHaveValue('Name');
  });

  it.each([
    ['by one press of Back after the work was saved', false],
    ['by "discard" when the work changes again', true],
  ])('is left after a reload %s', async (_name, edit) => {
    ask.mockResolvedValue(true);
    const { unmount } = render(<App />);
    await type('Name');
    reload(unmount);
    if (edit) await type('Other name');
    await back();
    await waitFor(() => expect(path()).toBe('/stages'));
    expect(ask).toHaveBeenCalledTimes(edit ? 1 : 0);
  });

  it('is left after a refresh of the router and then a reload', async () => {
    const { unmount } = render(<App />);
    await type('Name');
    // Next writes its own state over the entry when it refreshes the page.
    window.history.replaceState({ __NA: true }, '');
    reload(unmount);
    await back();
    expect(path()).toBe('/stages');
  });

  it('has the history of an unguarded page after a link to a place on it', async () => {
    render(<App />);
    await type('Name');
    pressLink('Field');
    await settle();
    press('Save');
    await settle();
    pressLink('Settings');
    await settle();
    expect(address()).toBe('/dashboard/settings');
    await back();
    expect(address()).toBe('/stage#field');
    await back();
    expect(address()).toBe('/stage');
    await back();
    expect(address()).toBe('/stages');
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([
    ['a reload', async (unmount: () => void) => reload(unmount)],
    [
      'a return from another page',
      async () => {
        press('Save');
        await settle();
        pressLink('Settings');
        await settle();
        await back();
      },
    ],
  ])(
    'has the history of an unguarded page after a link to a place on it, %s and more work',
    async (_name, interrupt) => {
      const { unmount } = render(<App />);
      await type('Name');
      pressLink('Field');
      await settle();
      await interrupt(unmount);
      expect(address()).toBe('/stage#field');
      await type('Other name');
      press('Save');
      await settle();
      await back();
      expect(address()).toBe('/stage');
      await back();
      expect(address()).toBe('/stages');
      expect(ask).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['before the jump', false],
    ['after the jump', true],
  ])(
    'asks for Back after a jump to an older entry of it, with work from %s',
    async (_name, isEditedAfter) => {
      render(<App />);
      pressLink('Field');
      await settle();
      await type('Name');
      if (isEditedAfter) {
        press('Save');
        await settle();
      }
      await jump(-2);
      expect(address()).toBe('/stage');
      if (isEditedAfter) await type('Other name');

      await back();
      expect(ask).toHaveBeenCalledTimes(1);
      expect(address()).toBe('/stage');

      ask.mockResolvedValue(true);
      await back();
      await waitFor(() => expect(address()).toBe('/stages'));
      expect(ask).toHaveBeenCalledTimes(2);
    },
  );

  it('is left by "discard" after Back and Forward on it', async () => {
    ask.mockResolvedValue(true);
    render(<App />);
    await type('Name');
    pressLink('Field');
    await settle();
    await back();
    await jump(1);
    expect(address()).toBe('/stage#field');
    expect(ask).not.toHaveBeenCalled();
    await back();
    await waitFor(() => expect(address()).toBe('/stages'));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('is left by "discard" after a link to a place on it and a reload', async () => {
    ask.mockResolvedValue(true);
    const { unmount } = render(<App />);
    await type('Name');
    pressLink('Field');
    await settle();
    reload(unmount);
    await type('Other name');
    await back();
    await waitFor(() => expect(path()).toBe('/stages'));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('is guarded again when code without the guard left and came back', async () => {
    render(<App />);
    await type('Name');
    act(() => router.push('/dashboard/settings'));
    act(() => router.push('/stage'));
    await type('Other name');
    await back();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(path()).toBe('/stage');
    expect(screen.getByRole('textbox')).toHaveValue('Other name');
  });

  it('does not ask for a link that its page handles itself', async () => {
    render(
      <App>
        <GuardedLink
          href="/dashboard/participants"
          onNavigate={(event) => event.preventDefault()}
        >
          Handled
        </GuardedLink>
      </App>,
    );
    await type('Name');
    pressLink('Handled');
    await settle();
    expect(ask).not.toHaveBeenCalled();
    expect(path()).toBe('/stage');
  });

  it('does not ask for a link that opens in a new tab', async () => {
    render(<App />);
    await type('Name');
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }), {
      metaKey: true,
    });
    await settle();
    expect(ask).not.toHaveBeenCalled();
  });

  it('gives the answer to code that asks for permission', async () => {
    render(<App />);
    await type('Name');
    press('Permission');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('false'),
    );
    ask.mockResolvedValue(true);
    press('Permission');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('true'),
    );
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe('closing or reloading the browser tab', () => {
  const unload = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it('is held up only while there is unsaved work', async () => {
    render(<App />);
    expect(unload()).toBe(false);
    await type('Name');
    expect(unload()).toBe(true);
    press('Save');
    expect(unload()).toBe(false);
  });

  it('is not held up after permission, until the work changes again', async () => {
    ask.mockResolvedValue(true);
    render(<App />);
    await type('Name');
    press('Permission');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('true'),
    );
    expect(unload()).toBe(false);
    await type('Name 2');
    expect(unload()).toBe(true);
  });
});

describe('checks', () => {
  function Dialog() {
    const [open, setOpen] = useState(true);
    return (
      <>
        {open && <DirtyDialog />}
        <button type="button" onClick={() => setOpen(false)}>
          Close
        </button>
      </>
    );
  }
  function DirtyDialog() {
    useLeaveCheck({ hasUnsaved: () => true, ask });
    return null;
  }

  it('no longer asks after its component is removed', async () => {
    render(
      <App>
        <Dialog />
      </App>,
    );
    press('Permission');
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);
    press('Close');
    press('Permission');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('true'),
    );
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('keeps all work when a later check refuses', async () => {
    ask.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    render(
      <App onDiscard={discard}>
        <Dialog />
      </App>,
    );
    await type('Name');
    pressLink('Settings');
    await settle();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(discard).not.toHaveBeenCalled();
    expect(path()).toBe('/stage');
  });
});
