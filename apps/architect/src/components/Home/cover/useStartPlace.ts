import { useRef, useState } from 'react';
import { navigate, usePathname } from 'wouter/use-browser-location';

import type { Turn } from '../startTurn';
import { type Page, PAGE_PATHS, pageAt } from './startPages';

/** The page that each page is laid on, which is where its Back button leads. */
const BELOW: Record<Page, Page | null> = {
  cover: null,
  create: 'cover',
  templates: 'create',
  open: 'cover',
};

const OPENED_FROM_KEY = 'architectOpenedFrom';

/** The page whose button opened the current entry of the browser's history. */
const readOpenedFrom = (): unknown => {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null && OPENED_FROM_KEY in state
    ? state[OPENED_FROM_KEY]
    : null;
};

type Place = {
  page: Page;
  turn: Turn;
  /** The page that was taken off, whose button takes the focus back. */
  cameBackFrom: Page | null;
};

const placeAt = (page: Page): Place => ({ page, turn: 1, cameBackFrom: null });

const move = (from: Page, to: Page): Place => {
  for (let page: Page | null = from; page !== null; page = BELOW[page]) {
    if (BELOW[page] === to) return { page: to, turn: -1, cameBackFrom: page };
  }
  return placeAt(to);
};

const goTo = (next: Page) => {
  navigate(PAGE_PATHS[next], {
    state: { [OPENED_FROM_KEY]: pageAt(window.location.pathname) },
  });
};

/**
 * The page of the start screen that is shown, which is the one at the current
 * address. `isShown` says whether a page is drawn yet: before that, a change of
 * the address is not a turn from one page to another.
 */
export const useStartPlace = (isShown: boolean) => {
  const pathname = usePathname();
  const [place, setPlace] = useState(() =>
    placeAt(pageAt(pathname) ?? 'cover'),
  );
  // At any other address the start screen is about to go, and stays as it is.
  const page = pageAt(pathname) ?? place.page;
  if (place.page !== page) {
    setPlace(isShown ? move(place.page, page) : placeAt(page));
  }

  // The browser goes back a moment after it is asked to, and must not be asked
  // twice before that. Every change of the page makes a new place.
  const leftPlace = useRef<Place>(null);
  const goBack = () => {
    const below = BELOW[page];
    if (below === null || leftPlace.current === place) return;
    if (readOpenedFrom() === below) {
      leftPlace.current = place;
      window.history.back();
    } else {
      // The page was opened by its address, so the entry before it can be
      // another website.
      navigate(PAGE_PATHS[below], { replace: true });
    }
  };

  return { place, goTo, goBack };
};
