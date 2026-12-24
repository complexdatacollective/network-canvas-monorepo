'use server';

import { defineMessages } from '@codaco/app-i18n/messages';
import { getServerIntl } from '~/i18n/server';
import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import {
  type ImportOutcome,
  importProtocol as importWithoutRecord,
} from '~/lib/protocol-import/importProtocol';
import {
  inspectImport as inspect,
  type Inspection,
} from '~/lib/protocol-import/inspectImport';
import { sweepAfterResponse } from '~/lib/storage/unreferencedFiles';
import type {
  ImportProtocolRequest,
  InspectImportRequest,
} from '~/schemas/protocol';

const messages = defineMessages({
  savedCopyName: {
    id: 'fresco.actions.importProtocol.savedCopyName',
    defaultMessage: '{name} (saved copy)',
    description:
      'Name that is given to a copy of a protocol. The copy keeps the unpublished changes that somebody made to the protocol before a protocol file was imported as its next version. name is the name of the protocol.',
  },
});

/** Compares a protocol file with the stored protocols, and changes nothing. */
export async function inspectImport(
  request: InspectImportRequest,
): Promise<Inspection> {
  await requireApiAuth();
  return inspect(request);
}

/** Records a new protocol that has no published version yet. */
const recordCreation = (username: string, protocol: string) =>
  addEvent(
    'Protocol Created',
    `User ${username} created protocol "${protocol}"`,
    { kind: 'protocolCreated', values: { username, protocol } },
  );

export async function importProtocol(
  request: ImportProtocolRequest,
): Promise<ImportOutcome> {
  const { user } = await requireApiAuth();
  const { userId, username } = user;
  const intl = await getServerIntl();

  const outcome = await importWithoutRecord(request, {
    userId,
    username,
    savedCopyName: (name) =>
      intl.formatMessage(messages.savedCopyName, { name }),
  });

  if (outcome.status === 'imported') {
    void addEvent(
      'Protocol Installed',
      `User ${username} installed protocol "${outcome.name}"`,
      {
        kind: 'protocolInstalled',
        values: { username, protocol: outcome.name },
      },
      // The analytics copy carries the schema version only. The protocol's
      // name is the researcher's own, so it stays in the feed.
      { schemaVersion: request.protocol.schemaVersion },
    );
  } else if (outcome.status === 'draftCreated') {
    if (outcome.repeated) return outcome;
    void recordCreation(username, outcome.name);
  } else if (outcome.status === 'draftReplaced') {
    if (outcome.savedCopy) {
      void recordCreation(username, outcome.savedCopy.name);
    }
  } else {
    return outcome;
  }

  sweepAfterResponse();
  safeUpdateTag('getProtocols');
  safeUpdateTag('getInterviews');
  safeUpdateTag('summaryStatistics');
  safeUpdateTag('activityFeed');
  return outcome;
}
