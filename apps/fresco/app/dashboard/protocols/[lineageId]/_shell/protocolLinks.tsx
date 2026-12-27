import type { Route } from 'next';

import type {
  EditorLinks,
  EditorPlace,
} from '@codaco/protocol-builder/host/editorHost';
import GuardedLink from '~/components/navigation/GuardedLink';
import { placeAt, protocolPath } from '~/lib/protocol-editing/paths';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

export type ProtocolRouter = Readonly<{
  push: (to: Route) => unknown;
  replace: (to: Route) => unknown;
}>;

type ProtocolLinksOptions = Readonly<{
  lineageId: string;
  source: SourceId;
  router: ProtocolRouter;
}>;

const readPlace = (): EditorPlace | null => {
  const { pathname, search, hash } = window.location;
  const place = placeAt(pathname, search, hash);
  return place === null || place.page === 'overview' ? null : place;
};

/** The links of the shared editor, as addresses of one source in Fresco. */
export function createProtocolLinks({
  lineageId,
  source,
  router,
}: ProtocolLinksOptions) {
  const listeners = new Set<() => void>();
  let read: Readonly<{ href: string; place: EditorPlace | null }> | undefined;
  let wasTableOpenedFromLanguages = false;

  const getSnapshot = () => {
    const { href } = window.location;
    if (read?.href !== href) read = { href, place: readPlace() };
    return read.place;
  };

  /** The browser has no event for an address that the router changed. */
  const refresh = () => {
    if (getSnapshot()?.page !== 'translations') {
      wasTableOpenedFromLanguages = false;
    }
    for (const listener of Array.from(listeners)) listener();
  };

  const noteDeparture = (to: EditorPlace) => {
    if (to.page === 'translations' && getSnapshot()?.page === 'languages') {
      wasTableOpenedFromLanguages = true;
    }
  };

  const href = (place: EditorPlace) => protocolPath(lineageId, source, place);

  const links: EditorLinks = {
    current: {
      subscribe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      getSnapshot,
    },
    href,
    navigate: (place, { replace = false } = {}) => {
      if (replace) {
        router.replace(href(place));
        return;
      }
      noteDeparture(place);
      router.push(href(place));
    },
    leaveTranslations: () => {
      if (wasTableOpenedFromLanguages) window.history.back();
      else router.replace(href({ page: 'languages' }));
    },
    Link: ({ place, className, onClick, children }) => (
      <GuardedLink
        href={href(place)}
        className={className}
        onClick={onClick && (() => onClick())}
        onNavigate={() => noteDeparture(place)}
      >
        {children}
      </GuardedLink>
    ),
  };

  return {
    links,
    refresh,
    /** Follows the address until the returned function is called. */
    listen: () => {
      window.addEventListener('popstate', refresh);
      window.addEventListener('hashchange', refresh);
      return () => {
        window.removeEventListener('popstate', refresh);
        window.removeEventListener('hashchange', refresh);
      };
    },
  };
}
