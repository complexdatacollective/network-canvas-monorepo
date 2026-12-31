import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';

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
 * Only with `read` does an empty list mean that there are no protocols. It stays
 * `read` when a later read fails. `unreadable` is about this app's own library,
 * and `reading` about both.
 */
export type LibraryStatus = 'reading' | 'unreadable' | 'read';

// The saved protocols of this app's library and of Architect 8's, kept up to
// date. A read may never finish, for example while another tab blocks an upgrade
// of the database, so after `LONGEST_WAIT` the libraries count as loaded with
// what is known. `status` says whether the reads have really finished.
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

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- runs a timer of the browser, because the start screen must not wait for a read that never finishes
  useEffect(() => {
    const timer = setTimeout(() => setWaitIsOver(true), LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, []);

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- subscribes to this app's database, which every tab can change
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
      // The protocols that were read last stay listed: without them the page
      // would look as if the researcher had none. The query goes on after an
      // error, so the next change to the table reads it again.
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

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- subscribes to Architect 8's database, which Architect 8 can change in another tab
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

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- listens to the window and the document, because the query on Architect 8's database cannot see that the database has been created since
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

  const readAgain = () => {
    // The page is there already, and stays while the library is read again.
    setWaitIsOver(true);
    setOwnStatus('reading');
    setOwnSubscription((count) => count + 1);
    // What the researcher decided about Architect 8's protocols is stored in
    // the database that could not be read.
    setLegacySubscription((count) => count + 1);
  };

  return {
    protocols,
    legacyProtocols: legacy.protocols,
    legacyChoices: legacy.choices,
    isLoaded: waitIsOver || (ownStatus !== 'reading' && legacyLoaded),
    status: ownStatus === 'read' && !legacyLoaded ? 'reading' : ownStatus,
    readAgain,
  };
}
