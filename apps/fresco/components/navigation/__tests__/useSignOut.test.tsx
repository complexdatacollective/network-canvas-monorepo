import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LeaveGuardProvider,
  useLeaveCheck,
} from '~/components/navigation/LeaveGuard';
import { useSignOut } from '~/components/navigation/useSignOut';

const { logout, routerPush } = vi.hoisted(() => ({
  logout: vi.fn(() => Promise.resolve()),
  routerPush: vi.fn(),
}));
vi.mock('~/actions/auth', () => ({ logout }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: routerPush, replace: routerPush }),
}));

function SignOut() {
  const signOut = useSignOut();
  return (
    <button type="button" onClick={() => void signOut()}>
      Sign out
    </button>
  );
}

function UnsavedWork({ agree }: { agree: boolean }) {
  useLeaveCheck({ hasUnsaved: () => true, ask: () => Promise.resolve(agree) });
  return null;
}

const assign = vi.fn();

const signOut = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('useSignOut', () => {
  beforeEach(() => {
    logout.mockClear();
    routerPush.mockClear();
    assign.mockClear();
    // jsdom cannot load another page.
    const { href, pathname } = window.location;
    vi.stubGlobal('location', { href, pathname, assign });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])(
    'with unsaved work and the answer %s, signs out %i times',
    async (agree, times) => {
      render(
        <LeaveGuardProvider>
          <UnsavedWork agree={agree} />
          <SignOut />
        </LeaveGuardProvider>,
      );
      await signOut();
      expect(logout).toHaveBeenCalledTimes(times);
      expect(assign).toHaveBeenCalledTimes(times);
    },
  );

  it('signs out on a page that has no leave guard', async () => {
    render(<SignOut />);
    await signOut();
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('loads the sign-in page in full once the person is signed out', async () => {
    const signedOut = Promise.withResolvers<void>();
    logout.mockReturnValueOnce(signedOut.promise);
    render(<SignOut />);
    await signOut();
    expect(assign).not.toHaveBeenCalled();
    await act(async () => signedOut.resolve());
    expect(assign).toHaveBeenCalledExactlyOnceWith('/signin');
    expect(routerPush).not.toHaveBeenCalled();
  });
});
