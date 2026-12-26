import { useSyncExternalStore } from 'react';
import { Link } from 'wouter';

import type {
  EditorLinks,
  EditorPlace,
  Readable,
} from '@codaco/protocol-builder/host/editorHost';

import { pathToPlace, placeToPath } from './editorPlaces.ts';

export type NavigateTo = (
  to: string,
  options?: Readonly<{ replace?: boolean; state?: unknown }>,
) => void;

// wouter sends the two events that the browser does not have.
const LOCATION_EVENTS = [
  'popstate',
  'pushState',
  'replaceState',
  'hashchange',
] as const;

let read: Readonly<{ address: string; place: EditorPlace | null }> | undefined;

/** The page of the editor that the browser's address names. */
export const currentPlace: Readable<EditorPlace | null> = {
  subscribe: (listener) => {
    for (const event of LOCATION_EVENTS) {
      window.addEventListener(event, listener);
    }
    return () => {
      for (const event of LOCATION_EVENTS) {
        window.removeEventListener(event, listener);
      }
    };
  },
  getSnapshot: () => {
    const { pathname, search } = window.location;
    const address = `${pathname}${search}`;
    if (read?.address !== address) {
      read = { address, place: pathToPlace(pathname, search) };
    }
    return read.place;
  },
};

const OPENED_FROM_LANGUAGES_KEY = 'translationTableOpenedFromLanguages';

/**
 * History state for an entry that opens the table over the Languages page it
 * was opened from, so closing it can return to that page's own entry instead
 * of adding another one after it.
 */
const openedFromLanguagesState = {
  [OPENED_FROM_LANGUAGES_KEY]: true,
} as const;

const wasOpenedFromLanguages = (state: unknown) =>
  typeof state === 'object' &&
  state !== null &&
  OPENED_FROM_LANGUAGES_KEY in state &&
  state[OPENED_FROM_LANGUAGES_KEY] === true;

/**
 * What the browser's history keeps with the entry for `to`: that the
 * translation table was opened from Languages, which closing it goes back to.
 */
const historyState = (
  from: EditorPlace | null,
  to: EditorPlace,
  replace: boolean,
) => {
  if (to.page !== 'translations') return undefined;
  const opensFromLanguages = from?.page === 'languages' && !replace;
  const staysOpen = replace && wasOpenedFromLanguages(window.history.state);
  return opensFromLanguages || staysOpen ? openedFromLanguagesState : undefined;
};

export const goToPlace = (
  navigate: NavigateTo,
  place: EditorPlace,
  replace = false,
) => {
  const state = historyState(currentPlace.getSnapshot(), place, replace);
  navigate(placeToPath(place), {
    replace,
    ...(state !== undefined && { state }),
  });
};

export const leaveTranslations = (navigate: NavigateTo) => {
  if (wasOpenedFromLanguages(window.history.state)) {
    window.history.back();
    return;
  }
  goToPlace(navigate, { page: 'languages' }, true);
};

export const EditorLink: EditorLinks['Link'] = ({
  place,
  className,
  onClick,
  children,
}) => {
  const from = useSyncExternalStore(
    currentPlace.subscribe,
    currentPlace.getSnapshot,
  );
  return (
    <Link
      href={placeToPath(place)}
      state={historyState(from, place, false)}
      className={className}
      onClick={() => onClick?.()}
    >
      {children}
    </Link>
  );
};
