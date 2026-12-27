'use client';

import { type Route } from 'next';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  createLeaveGuard,
  type LeaveCheck,
  type LeaveGuard,
} from './createLeaveGuard';

const LeaveGuardContext = createContext<LeaveGuard | null>(null);

/** Null on a page outside the dashboard, where no work can be unsaved. */
export const useLeaveGuard = () => useContext(LeaveGuardContext);

export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [guard] = useState(createLeaveGuard);

  useLayoutEffect(() => guard.setRouter(router), [guard, router]);
  useLayoutEffect(() => guard.listen(), [guard]);
  useEffect(() => guard.forgetCopyOfOtherPage(pathname), [guard, pathname]);

  return <LeaveGuardContext value={guard}>{children}</LeaveGuardContext>;
}

/**
 * Asks before the person leaves the page with unsaved work.
 *
 * The guard looks for unsaved work after each render of the calling component
 * and after each edit in the document, so that it can prepare for the Back
 * button. Layout effects, because they are undone at once when Next hides the
 * page: a hidden page must not ask.
 */
export function useLeaveCheck(check: LeaveCheck): void {
  const guard = useLeaveGuard();
  if (!guard) throw new Error('useLeaveCheck needs LeaveGuardProvider');

  const latest = useRef(check);
  useLayoutEffect(() => {
    latest.current = check;
    guard.watchSoon();
  });
  useLayoutEffect(() => guard.register(() => latest.current), [guard]);
}

/** Each method resolves with whether the navigation was allowed. */
export function useGuardedRouter(): {
  push: (to: Route) => Promise<boolean>;
  replace: (to: Route) => Promise<boolean>;
} {
  const guard = useLeaveGuard();
  const router = useRouter();
  return useMemo(() => {
    const go = (kind: 'push' | 'replace') => (to: Route) => {
      if (guard) return guard.navigate(kind, to);
      router[kind](to);
      return Promise.resolve(true);
    };
    return { push: go('push'), replace: go('replace') };
  }, [guard, router]);
}

/** For a departure that is not a navigation in the app, such as signing out. */
export function useLeavePermission(): () => Promise<boolean> {
  const guard = useLeaveGuard();
  return useCallback(
    () => guard?.requestPermission() ?? Promise.resolve(true),
    [guard],
  );
}
