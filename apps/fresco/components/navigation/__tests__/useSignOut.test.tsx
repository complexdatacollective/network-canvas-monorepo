import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LeaveGuardProvider,
  useLeaveCheck,
} from '~/components/navigation/LeaveGuard';
import { useSignOut } from '~/components/navigation/useSignOut';

// Pending for good: what follows it loads another page, which jsdom cannot do.
const { logout } = vi.hoisted(() => ({
  logout: vi.fn(() => new Promise<undefined>(() => {})),
}));
vi.mock('~/actions/auth', () => ({ logout }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

const signOut = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('useSignOut', () => {
  beforeEach(() => {
    logout.mockClear();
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
    },
  );

  it('signs out on a page that has no leave guard', async () => {
    render(<SignOut />);
    await signOut();
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
