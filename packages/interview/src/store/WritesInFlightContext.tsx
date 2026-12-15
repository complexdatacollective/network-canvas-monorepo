'use client';

import { createContext, type ReactNode, useContext, useMemo } from 'react';

import type { WriteRefusedListener } from './middleware/writesInFlight';

type WritesSettled = () => Promise<boolean> | undefined;
type TrackWrite = (stored: Promise<boolean>) => void;
type OnWriteRefused = (listener: WriteRefusedListener) => () => void;

type WritesInFlight = {
  writesSettled: WritesSettled;
  trackWrite: TrackWrite;
  onWriteRefused: OnWriteRefused;
};

const noRefusals: OnWriteRefused = () => () => undefined;

// Components rendered outside a provider (Storybook, unit tests) have no
// writes tracked, so the default reports none under way and none refused.
const noWrites: WritesInFlight = {
  writesSettled: () => undefined,
  trackWrite: () => undefined,
  onWriteRefused: noRefusals,
};

const WritesInFlightContext = createContext<WritesInFlight>(noWrites);

export function WritesInFlightProvider({
  writesSettled,
  trackWrite,
  onWriteRefused = noRefusals,
  children,
}: Omit<WritesInFlight, 'onWriteRefused'> & {
  /** Reports refused writes; a provider without it reports none. */
  onWriteRefused?: OnWriteRefused;
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ writesSettled, trackWrite, onWriteRefused }),
    [writesSettled, trackWrite, onWriteRefused],
  );
  return (
    <WritesInFlightContext.Provider value={value}>
      {children}
    </WritesInFlightContext.Provider>
  );
}

/**
 * Returns a function that resolves once every session write begun so far has
 * been stored or refused, with whether all of them were stored, or returns
 * undefined when none is under way.
 */
export function useWritesSettled(): WritesSettled {
  return useContext(WritesInFlightContext).writesSettled;
}

/**
 * Returns a function that counts a write asked for, but still waiting its turn
 * to be dispatched, as under way until the promise it is given settles, and as
 * stored only if that promise resolves true.
 */
export function useTrackWrite(): TrackWrite {
  return useContext(WritesInFlightContext).trackWrite;
}

/**
 * Returns a function that calls a listener with the error of every session
 * write refused from then on, and returns a function that stops it.
 */
export function useOnWriteRefused(): OnWriteRefused {
  return useContext(WritesInFlightContext).onWriteRefused;
}
