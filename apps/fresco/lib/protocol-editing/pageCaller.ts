import { Redacted } from 'effect';

import { HostCaller } from '@codaco/protocol-builder-core/contract/session';

/**
 * Who calls the host inside the page. The server reads the person from the
 * session, so this is only a name for the page itself.
 */
export const PAGE_CALLER = HostCaller.of({
  connectionId: 'page',
  clientSessionId: 'page',
  userId: 'page',
  displayName: Redacted.make('page'),
});
