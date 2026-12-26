import { defineMessages } from '@codaco/app-i18n/messages';
import { addEvent } from '~/lib/activityFeed';
import { safeUpdateTag } from '~/lib/cache';

export const savedCopyMessages = defineMessages({
  name: {
    id: 'fresco.protocol.savedCopyName',
    defaultMessage: '{name} (saved copy)',
    description:
      'Name that is given to a copy of a protocol. The copy keeps the unpublished changes that somebody made to the protocol before the draft was replaced by an earlier version or by an imported protocol file. name is the name of the protocol.',
  },
});

/** Records a new protocol that has no published version yet. */
export const recordCreation = (username: string, protocol: string) => {
  void addEvent(
    'Protocol Created',
    `User ${username} created protocol "${protocol}"`,
    { kind: 'protocolCreated', values: { username, protocol } },
  );
  safeUpdateTag('activityFeed');
};
