import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { BaseLocationHook, BaseSearchHook } from 'wouter';
import { navigate } from 'wouter/use-browser-location';

import { morphBetween, morphPage, OVERVIEW_PATH } from './pageMorph';

/**
 * The address of the page that is drawn. It is behind the address of the
 * browser while the browser takes a picture of the page that is left. The guards
 * for unsaved work answer first: they refuse a navigation by going back.
 */
let drawn = { pathname: '', search: '' };
let listeners: (() => void)[] = [];
/** The page that is about to be drawn, while the browser takes the picture. */
let awaited: string | null = null;

const read = () => {
  const { pathname, search } = window.location;
  if (pathname === drawn.pathname && search === drawn.search) return false;
  drawn = { pathname, search };
  return true;
};

const draw = () => {
  if (!read()) return;
  for (const listener of listeners) listener();
};

const follow = (event: Event) => {
  const { pathname, hash } = window.location;
  // The guards mark each entry of the history right after it is made, which
  // comes here as one more navigation to the same page.
  if (pathname === awaited) return;
  const morph = morphBetween(drawn.pathname, pathname);
  // Safari moves the page itself when it is swiped away.
  const isMovedByBrowser =
    event instanceof PopStateEvent && event.hasUAVisualTransition;
  if (morph === null || isMovedByBrowser) {
    awaited = null;
    draw();
    return;
  }
  awaited = pathname;
  // An address that leads to a section shows the editor from there, and not the
  // title that the card of the stage turns into.
  morphPage(
    hash === '' ? morph : { stageId: null },
    drawn.pathname === OVERVIEW_PATH,
    () => {
      awaited = null;
      flushSync(draw);
    },
  );
};

// The events that wouter sends for each way of changing the address.
const EVENTS = ['popstate', 'pushState', 'replaceState', 'hashchange'];

const subscribe = (listener: () => void) => {
  if (listeners.length === 0) {
    read();
    for (const event of EVENTS) window.addEventListener(event, follow);
  }
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((other) => other !== listener);
    if (listeners.length > 0) return;
    for (const event of EVENTS) window.removeEventListener(event, follow);
  };
};

// Until something listens, nothing is drawn that could move.
const current = () => {
  if (listeners.length === 0) read();
  return drawn;
};

const usePageLocation: BaseLocationHook = () => [
  useSyncExternalStore(subscribe, () => current().pathname),
  navigate,
];

const usePageSearch: BaseSearchHook = () =>
  useSyncExternalStore(subscribe, () => current().search);

/** For wouter's `Router`, which reads the address with these. */
export const pageLocation = {
  hook: usePageLocation,
  searchHook: usePageSearch,
};
