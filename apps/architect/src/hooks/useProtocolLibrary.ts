import { liveQuery } from 'dexie';
import { useCallback, useEffect, useState } from 'react';

import type { LegacyProtocolChoice, StoredProtocolRow } from '~/utils/assetDB';
import {
  legacyLibraryExists,
  type LegacyStoredProtocolRow,
  listLegacyProtocols,
} from '~/utils/legacyProtocolLibrary';
import {
  listLegacyProtocolChoices,
  listProtocols,
} from '~/utils/protocolLibrary';
import { reportError } from '~/utils/reportError';

/** In milliseconds. The start screen shows nothing of the library before. */
const LONGEST_WAIT = 1000;

/**
 * What is known about the saved protocols. Only with `read` does an empty list
 * mean that there are none.
 *
 * - `reading`: at least one of the libraries has not been read yet.
 * - `unreadable`: this app's own library could not be read, and never was.
 * - `read`: the first reads have finished. It stays so, also when a later read
 *   fails.
 */
export type LibraryStatus = 'reading' | 'unreadable' | 'read';

// Reactively read the saved-protocol library. Dexie's `liveQuery` re-emits
// whenever the `protocols` table changes (add/update/delete), so the home
// screen stays in sync without manual refetching. `isLoaded` flips true once
// every source has emitted, so callers can distinguish "still loading" from
// "empty". A read may never settle, for example while another tab blocks an
// upgrade of the database, so after `LONGEST_WAIT` the library counts as loaded
// with what is known; whatever is read later is still listed. `status` says
// whether the reads have really finished, without that limit.
//
// Architect 8's library is a second, read-only source: its protocols are
// listed beside this app's own, with what the researcher decided about each.
// Dexie shares change notifications between tabs, so an Architect 8 tab's
// edits refresh this list too — but only for tables the query read. While
// Architect 8's library does not exist yet the query reads none of it, so
// when this window is shown or focused again (after the researcher has been
// to Architect 8 in another tab or window) the hook checks whether the
// library has appeared since, and if it has, subscribes afresh.
export function useProtocolLibrary(): {
  protocols: StoredProtocolRow[];
  legacyProtocols: LegacyStoredProtocolRow[];
  legacyChoices: LegacyProtocolChoice[];
  isLoaded: boolean;
  status: LibraryStatus;
  /** Reads both libraries again, for a library that is `unreadable`. */
  readAgain: () => void;
} {
  const [protocols, setProtocols] = useState<StoredProtocolRow[]>([]);
  const [legacy, setLegacy] = useState<{
    protocols: LegacyStoredProtocolRow[];
    choices: LegacyProtocolChoice[];
  }>({ protocols: [], choices: [] });
  const [ownStatus, setOwnStatus] = useState<LibraryStatus>('reading');
  // Counts the attempts to read this app's own library, each of which
  // subscribes afresh.
  const [ownSubscription, setOwnSubscription] = useState(0);
  const [legacyLoaded, setLegacyLoaded] = useState(false);
  const [waitIsOver, setWaitIsOver] = useState(false);
  // Whether the last read found Architect 8's library, and a counter that
  // re-subscribes the legacy query once a missing library has appeared.
  const [legacyFound, setLegacyFound] = useState(true);
  const [legacySubscription, setLegacySubscription] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setWaitIsOver(true), LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const subscription = liveQuery(async () => {
      try {
        return await listProtocols();
      } catch (cause) {
        // Dexie does not report an error with the name `DatabaseClosedError` or
        // `AbortError`, and a database that cannot be opened gives the first.
        throw new Error('The protocol library could not be read', { cause });
      }
    }).subscribe({
      next: (rows) => {
        setProtocols(rows);
        setOwnStatus('read');
      },
      // A library that cannot be read counts as loaded, because the start screen
      // waits for it before it shows its buttons. If it was never read, the
      // start screen says so. Otherwise the protocols that were read last stay
      // listed: without them the page would look as if the researcher had none.
      // The query goes on after an error, so the next change to the table reads
      // it again.
      error: (error: unknown) => {
        reportError(error instanceof Error ? error.cause : error, {
          operation: 'library-list',
        });
        setOwnStatus((status) => (status === 'read' ? 'read' : 'unreadable'));
      },
    });
    return () => subscription.unsubscribe();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- each time that `ownSubscription` is increased, the library is read again
  }, [ownSubscription]);

  useEffect(() => {
    const subscription = liveQuery(async () => ({
      // Asked before the list is read: a library created in between is then
      // read now and checked for again later, never missed.
      found: await legacyLibraryExists(),
      protocols: await listLegacyProtocols(),
      // Losing the remembered choices loses only the "Upgraded" marks; it
      // must not also hide the protocols or keep the library from loading.
      choices: await listLegacyProtocolChoices().catch((error: unknown) => {
        reportError(error, { operation: 'legacy-choices-list' });
        return [];
      }),
    })).subscribe({
      next: ({ found, ...next }) => {
        setLegacy(next);
        setLegacyFound(found);
        setLegacyLoaded(true);
      },
      // None of the reads above rejects; this is the last guard against a
      // library that never finishes loading.
      error: () => {
        setLegacyLoaded(true);
      },
    });
    return () => subscription.unsubscribe();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- each time that `legacySubscription` is increased, because Architect 8's library has appeared or is to be read again, the query reads its tables afresh
  }, [legacySubscription]);

  useEffect(() => {
    if (legacyFound) return undefined;
    let active = true;
    const recheck = () => {
      if (document.visibilityState === 'hidden') return;
      void legacyLibraryExists().then((exists) => {
        if (exists && active) setLegacySubscription((count) => count + 1);
        return undefined;
      });
    };
    window.addEventListener('focus', recheck);
    document.addEventListener('visibilitychange', recheck);
    return () => {
      active = false;
      window.removeEventListener('focus', recheck);
      document.removeEventListener('visibilitychange', recheck);
    };
  }, [legacyFound]);

  const readAgain = useCallback(() => {
    // The page is there already, and stays while the library is read again.
    setWaitIsOver(true);
    setOwnStatus('reading');
    setOwnSubscription((count) => count + 1);
    // What the researcher decided about Architect 8's protocols is stored in
    // the database that could not be read.
    setLegacySubscription((count) => count + 1);
  }, []);

  return {
    protocols,
    legacyProtocols: legacy.protocols,
    legacyChoices: legacy.choices,
    isLoaded: waitIsOver || (ownStatus !== 'reading' && legacyLoaded),
    status: ownStatus === 'read' && !legacyLoaded ? 'reading' : ownStatus,
    readAgain,
  };
}
