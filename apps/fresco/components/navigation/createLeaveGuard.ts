import { type Route } from 'next';
import { type useRouter } from 'next/navigation';

export type LeaveCheck = {
  /** Read at the moment of leaving, so it must answer for that moment. */
  hasUnsaved: () => boolean;
  /** Resolves with whether the person agrees to leave. */
  ask: () => Promise<boolean>;
  /** Drops the unsaved work once every check has agreed. */
  discard?: () => void;
};

type Router = Pick<ReturnType<typeof useRouter>, 'push' | 'replace'>;
type NavigateOptions = Parameters<Router['push']>[1];

export type LeaveGuard = ReturnType<typeof createLeaveGuard>;

/** On the entry under the copy, and on the copy itself. The values match. */
const MARKER = '__frescoLeaveGuard';
const COPY_MARKER = '__frescoLeaveGuardCopy';

/** How long to wait for a step in the history that may not exist. */
const TRAVERSAL_TIMEOUT = 1000;

/** What a person does to change work. Each one withdraws an earlier permission. */
const EDIT_EVENTS = ['input', 'change', 'click', 'drop'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readState = () => {
  const state: unknown = window.history.state;
  return isRecord(state) ? state : {};
};

const pushCopy = (marker: number) => {
  const { [MARKER]: _marker, ...state } = readState();
  window.history.pushState(
    { ...state, [COPY_MARKER]: marker },
    '',
    window.location.href,
  );
};

const isDeparture = (to: string) => {
  const { origin, pathname, search } = new URL(to, window.location.href);
  return (
    origin !== window.location.origin ||
    pathname !== window.location.pathname ||
    search !== window.location.search
  );
};

/**
 * Next has no way to refuse Back, so while a page has unsaved work the guard
 * keeps a copy of its history entry on top of the entry itself. Back then moves
 * from the copy to the original, which has the same address and so the same
 * page, and the guard can ask before it goes any further. The original carries
 * a marker in its state, because the address cannot tell the two apart. Next
 * writes only to the current entry, so the marker survives under the copy.
 *
 * The copy is marked too, so that the guard finds it again after a reload or
 * after a return from another page. Next drops that marker when it refreshes
 * the page, so the guard writes it again before the entry is left.
 *
 * A link to a place on the same page adds an entry above the copy. The copy
 * still guards the page from there, but it is not the current entry. After a
 * move in the history to an entry that is neither the copy nor the original,
 * the copy can be above or below. The guard then forgets it, and makes another
 * copy there if the page has unsaved work.
 */
export function createLeaveGuard() {
  const checks = new Set<() => LeaveCheck>();
  const permitted = new Set<() => LeaveCheck>();
  let copy: { marker: number; href: string; pathname: string } | null = null;
  let asking = false;
  let router: Router | null = null;
  let onArrival: (() => void) | null = null;

  const isUnsaved = (check: () => LeaveCheck) =>
    !permitted.has(check) && check().hasUnsaved();
  const hasUnsaved = () => [...checks].some(isUnsaved);
  const isOnCopy = () => copy?.href === window.location.href;

  /** Forgets the copy when the current entry is not one. */
  const recogniseCopy = () => {
    const marker = readState()[COPY_MARKER];
    const { href, pathname } = window.location;
    copy = typeof marker === 'number' ? { marker, href, pathname } : null;
  };

  const markCopy = () => {
    if (!copy || !isOnCopy()) return;
    const state = readState();
    if (state[COPY_MARKER] === copy.marker) return;
    window.history.replaceState(
      { ...state, [COPY_MARKER]: copy.marker },
      '',
      window.location.href,
    );
  };

  const watch = () => {
    if (onArrival) return;
    if (copy?.pathname === window.location.pathname) {
      markCopy();
      return;
    }
    if (!hasUnsaved()) return;
    const marker = Math.random();
    window.history.replaceState(
      { ...readState(), [MARKER]: marker },
      '',
      window.location.href,
    );
    pushCopy(marker);
    recogniseCopy();
  };

  // In a later task, when React has shown the result of the event.
  const watchSoon = () => {
    window.setTimeout(watch, 0);
  };

  /** Resolves with false when there was no entry to go to. */
  const travel = (delta: number) =>
    new Promise<boolean>((resolve) => {
      const finish = (moved: boolean) => {
        window.clearTimeout(timer);
        onArrival = null;
        resolve(moved);
      };
      const timer = window.setTimeout(() => finish(false), TRAVERSAL_TIMEOUT);
      onArrival = () => finish(true);
      window.history.go(delta);
    });

  const requestPermission = async () => {
    if (asking) return false;
    asking = true;
    try {
      const agreed: (() => LeaveCheck)[] = [];
      // The newest first: a dialog is asked about before the page under it.
      for (const check of [...checks].toReversed()) {
        if (!checks.has(check) || !isUnsaved(check)) continue;
        if (!(await check().ask())) return false;
        agreed.push(check);
      }
      for (const check of agreed) {
        check().discard?.();
        if (checks.has(check)) permitted.add(check);
      }
      return true;
    } finally {
      asking = false;
    }
  };

  const leaveByBack = async () => {
    const page = window.location.href;
    const isDiscarding = hasUnsaved();
    if (!(await requestPermission()) || !(await travel(-2))) return;
    // The entry before can be another place on the same page, where the person
    // who agreed to leave would still be on the page.
    if (!isDiscarding) return;
    while (!isDeparture(page) && (await travel(-1)));
  };

  const onPopState = (event: PopStateEvent) => {
    if (onArrival) {
      recogniseCopy();
      onArrival();
      return;
    }
    const state: unknown = event.state;
    // A new entry for a place on the page, which the browser added by itself.
    if (!isRecord(state)) return;
    if (copy && state[MARKER] === copy.marker) {
      // Before the answer, so that another press of Back cannot get past.
      pushCopy(copy.marker);
      void leaveByBack();
      return;
    }
    const left = copy;
    recogniseCopy();
    if (left?.pathname === window.location.pathname) watch();
  };

  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    markCopy();
    if (hasUnsaved()) event.preventDefault();
  };

  const onEdit = () => {
    permitted.clear();
    watchSoon();
  };

  const navigate = async (
    kind: 'push' | 'replace',
    to: Route,
    options?: NavigateOptions,
  ) => {
    if (!isDeparture(to)) {
      markCopy();
      router?.[kind](to, options);
      return true;
    }
    if (!(await requestPermission())) return false;
    if (!isOnCopy()) {
      copy = null;
      router?.[kind](to, options);
      return true;
    }
    // The copy's place is taken by the new page. To replace the page itself,
    // the copy has to go first.
    if (kind === 'replace') await travel(-1);
    copy = null;
    router?.replace(to, options);
    return true;
  };

  return {
    navigate,
    setRouter: (latest: Router) => {
      router = latest;
    },
    requestPermission,
    watchSoon,
    /** Whether a link has to go through `navigate` instead of by itself. */
    intercepts: () => isOnCopy() || hasUnsaved(),
    register: (check: () => LeaveCheck) => {
      checks.add(check);
      return () => {
        checks.delete(check);
        permitted.delete(check);
      };
    },
    /** A copy that belongs to a page that was left says nothing about this one. */
    forgetCopyOfOtherPage: (pathname: string) => {
      if (copy?.pathname !== pathname) copy = null;
    },
    listen: () => {
      recogniseCopy();
      for (const type of EDIT_EVENTS)
        document.addEventListener(type, onEdit, { capture: true });
      document.addEventListener('keyup', watchSoon, { capture: true });
      window.addEventListener('popstate', onPopState);
      window.addEventListener('beforeunload', onBeforeUnload);
      return () => {
        for (const type of EDIT_EVENTS)
          document.removeEventListener(type, onEdit, { capture: true });
        document.removeEventListener('keyup', watchSoon, { capture: true });
        window.removeEventListener('popstate', onPopState);
        window.removeEventListener('beforeunload', onBeforeUnload);
      };
    },
  };
}
