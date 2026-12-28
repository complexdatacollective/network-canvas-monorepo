import { useCallback, useEffect, useRef, useState } from 'react';
import { navigate, useHistoryState } from 'wouter/use-browser-location';

import type { Turn } from '../startTurn';
import type { Page } from './StartPage';

/** The page that each page is laid on, which is where its Back button leads. */
const BELOW: Record<Page, Page | null> = {
  cover: null,
  create: 'cover',
  templates: 'create',
  open: 'cover',
};

const PAGE_KEY = 'architectStartPage';

/** The page that an entry of the browser's history is for. */
const pageOf = (state: unknown): Page => {
  const page =
    typeof state === 'object' && state !== null && PAGE_KEY in state
      ? state[PAGE_KEY]
      : null;
  return page === 'create' || page === 'templates' || page === 'open'
    ? page
    : 'cover';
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

/**
 * The page of the start screen that is shown. Each one is an entry of the
 * browser's history with the same address, so that the browser's Back button
 * does what the one on the page does, and a page that is loaded again is still
 * there. Leaving a protocol leads to the first page.
 *
 * `isShown` says whether a page is drawn yet. Before that, a change of the entry
 * is not a turn from one page to another.
 */
export const useStartPlace = (isShown: boolean) => {
  const page = pageOf(useHistoryState());
  const [place, setPlace] = useState(() => placeAt(page));
  if (place.page !== page) {
    setPlace(isShown ? move(place.page, page) : placeAt(page));
  }

  const goTo = useCallback((next: Page) => {
    navigate(window.location.href, { state: { [PAGE_KEY]: next } });
  }, []);

  // The browser goes back a moment after it is asked to, and must not be asked
  // twice before that.
  const isGoingBack = useRef(false);
  useEffect(() => {
    isGoingBack.current = false;
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the browser has gone back when the page changes, so `page` is a trigger whose value is not needed
  }, [page]);
  const goBack = useCallback(() => {
    if (isGoingBack.current) return;
    isGoingBack.current = true;
    window.history.back();
  }, []);

  return { place, goTo, goBack };
};
