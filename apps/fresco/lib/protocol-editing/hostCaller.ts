import { Redacted } from 'effect';

import { HostCaller } from '@codaco/protocol-builder-core/contract/session';
import type { Person } from '~/lib/protocol-draft/types';
import { connectionIdOf } from '~/lib/protocol-draft/watchDraft';

/**
 * Who makes a request. The type of `session` leaves out the id of the login
 * session, so that nothing sent to other people can be made from it.
 */
export function hostCallerFor(
  { user }: { user: { userId: string; username: string } },
  tabId: string,
): HostCaller['Service'] {
  return HostCaller.of({
    connectionId: connectionIdOf({ userId: user.userId, tabId }),
    clientSessionId: tabId,
    userId: user.userId,
    displayName: Redacted.make(user.username),
  });
}

/** The same person, as the draft store knows them. */
export const personOf = (caller: HostCaller['Service']): Person => ({
  userId: caller.userId,
  username: Redacted.value(caller.displayName),
  tabId: caller.clientSessionId,
});
