'use server';

import { createId } from '@paralleldrive/cuid2';

import { defineMessages } from '@codaco/app-i18n/messages';
import { getServerIntl } from '~/i18n/server';
import { addEvent } from '~/lib/activityFeed';
import { requireApiAuth } from '~/lib/auth/guards';
import { safeUpdateTag } from '~/lib/cache';
import { acquireLease, releaseLease } from '~/lib/protocol-draft/lease';
import {
  confirmMigration,
  discardDraft,
  openDraft,
} from '~/lib/protocol-draft/openDraft';
import {
  type ImportOutcome,
  importProtocol as importWithoutRecord,
} from '~/lib/protocol-import/importProtocol';
import {
  inspectImport as inspect,
  type Inspection,
} from '~/lib/protocol-import/inspectImport';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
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

type NextVersionRequest = Omit<ImportProtocolRequest, 'target'> &
  Readonly<{
    lineageId: string;
    requestId: string;
    /** The language of a schema 8 file, after `needsMigration`. */
    authoringLocale?: string;
  }>;

/**
 * Imports a protocol as the next version of a stored one that is not open for
 * editing, as the list of protocols does. It takes the draft from nobody, also
 * not from another tab of the same person.
 */
export async function importNextVersion({
  protocol,
  files,
  lineageId,
  requestId,
  authoringLocale,
}: NextVersionRequest): Promise<
  ImportOutcome | { status: 'held'; username: string; isYou: boolean }
> {
  const { user } = await requireApiAuth();
  const tabId = createId();
  const importWith = (fence: bigint) =>
    importProtocol({
      protocol,
      files,
      target: {
        kind: 'nextVersion',
        lineageId,
        tabId,
        fence,
        requestId,
        authoringLocale,
      },
    });
  // Only a question about the language comes back, before a draft is needed.
  if (
    protocol.schemaVersion === LEGACY_SCHEMA_VERSION &&
    authoringLocale === undefined
  ) {
    return importWith(0n);
  }

  let opened = await openDraft(lineageId);
  const isUpgraded = opened.status === 'needsMigration';
  if (isUpgraded) {
    // The file replaces all of this draft, so no upgraded text is kept.
    opened = await confirmMigration({
      lineageId,
      authoringLocale: authoringLocale ?? 'en',
    });
  }
  if (opened.status !== 'open') return opened;

  const lease = await acquireLease(
    lineageId,
    { userId: user.userId, username: user.username, tabId },
    { takeOver: false },
  );
  if (lease.status === 'noDraft') return lease;
  if (lease.status === 'held') {
    const { holder } = lease.lease;
    return {
      status: 'held',
      username: holder?.username ?? '',
      isYou: holder?.isYou ?? false,
    };
  }
  const { editor } = lease;
  try {
    const outcome = await importWith(editor.fence);
    const isDone =
      outcome.status === 'draftReplaced' || outcome.status === 'repeated';
    if (!isDone && isUpgraded) {
      await discardDraft({ lineageId, editor, requestId: createId() });
    }
    return outcome;
  } finally {
    await releaseLease(lineageId, editor);
  }
}
