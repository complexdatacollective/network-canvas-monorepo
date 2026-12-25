import { createId } from '@paralleldrive/cuid2';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { duplicateProtocol } from '~/actions/createProtocol';
import {
  discardProtocolDraft,
  editProtocolFromVersion,
} from '~/actions/protocolDrafts';
import { readVersionForEditor } from '~/actions/protocolEditing';
import { makeVersionLive } from '~/actions/protocolVersions';

import type { EditedFrom, NewCopy, ProtocolEditingClient } from './client';
import { noAnswer } from './noAnswer';
import type { Outcome } from './viewModels';

const messages = defineMessages({
  versionMissing: {
    id: 'fresco.versionActions.versionMissing',
    defaultMessage:
      'This version could not be used. Reload the page, then try again.',
    description:
      'Shown when a person chose a published version of a protocol, to use it for new interviews or to edit from it, and the server could not find it or could not open it.',
  },
  heldByOther: {
    id: 'fresco.versionActions.heldByOther',
    defaultMessage:
      '{username} is editing the draft, so you cannot replace it now.',
    description:
      'Shown when a person wants to start the draft of a protocol again from a published version, but another person is editing the draft. username is the full user name of that person.',
  },
  heldByOtherTab: {
    id: 'fresco.versionActions.heldByOtherTab',
    defaultMessage:
      'You are editing the draft in another tab or window. Close it, then try again here.',
    description:
      'Shown when a person wants to start the draft of a protocol again from a published version, but the same person is editing the draft in another tab or window of the browser.',
  },
  notEditing: {
    id: 'fresco.versionActions.notEditing',
    defaultMessage:
      'You are no longer editing, so the draft was not discarded.',
    description:
      'Shown when a person wants to discard the draft of a protocol, but another person edits it now, or the person has stopped editing.',
  },
  notSaved: {
    id: 'fresco.versionActions.notSaved',
    defaultMessage:
      'Your last change to the draft is not saved yet. Try again when it is saved.',
    description:
      'Shown when a person wants to duplicate a protocol, to discard its draft, or to start its draft again from a published version, while a change to the draft could not be saved.',
  },
  needsUpgrade: {
    id: 'fresco.versionActions.needsUpgrade',
    defaultMessage:
      'This protocol cannot be duplicated, because it uses an older schema.',
    description:
      'Shown when a person wants to duplicate a protocol that is stored in an older protocol format, which Fresco cannot edit.',
  },
  missing: {
    id: 'fresco.versionActions.missing',
    defaultMessage: 'This protocol was deleted.',
    description:
      'Shown when a person wants to duplicate a protocol that no longer exists.',
  },
});

type VersionActionsOptions = Readonly<{
  lineageId: string;
  tabId: () => Promise<string>;
  /** The number of the lease of this tab, or null while it does not edit. */
  fence: () => bigint | null;
  /** Whether the changes of this tab are saved. */
  settled: () => Promise<boolean>;
  /** Called when the stored draft was replaced. */
  replaced: () => Promise<void>;
  intl: () => IntlShape;
  reportError: (error: unknown, context: string) => void;
}>;

const readVersion = async (rowId: string) => {
  const content = await readVersionForEditor(rowId);
  if (content === null) throw new Error('The version cannot be read');
  return content.sections && assembledCurrentProtocol(content.sections);
};

/** What a person can do with the versions of a protocol and with its draft. */
export function createVersionActions({
  lineageId,
  tabId,
  fence,
  settled,
  replaced,
  intl,
  reportError,
}: VersionActionsOptions): ProtocolEditingClient['versions'] {
  // A published version never changes, so it is read once.
  const versions = new Map<string, Promise<CurrentProtocol | null>>();

  const attempt = async <T>(
    context: string,
    call: () => Promise<Outcome<T>>,
  ): Promise<Outcome<T>> => {
    try {
      return await call();
    } catch (error) {
      reportError(error, context);
      return { data: null, error: noAnswer(intl()) };
    }
  };
  const refused = (message: keyof typeof messages) => ({
    data: null,
    error: intl().formatMessage(messages[message]),
  });

  return {
    read: (rowId) =>
      attempt('readVersion', async () => {
        const reading = versions.get(rowId) ?? readVersion(rowId);
        versions.set(rowId, reading);
        try {
          return { data: await reading, error: null };
        } catch (error) {
          versions.delete(rowId);
          throw error;
        }
      }),
    makeLive: (versionId) =>
      attempt('makeVersionLive', async () => {
        const { status } = await makeVersionLive({ lineageId, versionId });
        return status === 'live'
          ? { data: null, error: null }
          : refused('versionMissing');
      }),
    editFrom: ({ rowId, replaceChanges }) =>
      attempt<EditedFrom>('editFromVersion', async () => {
        if (!(await settled())) return refused('notSaved');
        const outcome = await editProtocolFromVersion({
          lineageId,
          versionId: rowId,
          tabId: await tabId(),
          requestId: createId(),
          replaceChanges,
        });
        switch (outcome.status) {
          case 'open':
            await replaced();
            return { data: outcome, error: null };
          case 'hasChanges':
            return { data: { status: 'hasChanges' }, error: null };
          case 'held':
            return outcome.isYou
              ? refused('heldByOtherTab')
              : {
                  data: null,
                  error: intl().formatMessage(messages.heldByOther, {
                    username: outcome.username,
                  }),
                };
          case 'unavailable':
          default:
            return refused('versionMissing');
        }
      }),
    duplicate: () =>
      attempt<NewCopy>('duplicateProtocol', async () => {
        if (!(await settled())) return refused('notSaved');
        const outcome = await duplicateProtocol(lineageId);
        if (outcome.status === 'created') {
          const { lineageId: copyId, namesLost } = outcome;
          return {
            data: { lineageId: copyId, ...(namesLost && { namesLost }) },
            error: null,
          };
        }
        return refused(
          outcome.status === 'needsUpgrade' ? 'needsUpgrade' : 'missing',
        );
      }),
    discard: () =>
      attempt<'discarded' | 'deleted'>('discardDraft', async () => {
        if (!(await settled())) return refused('notSaved');
        const lease = fence();
        if (lease === null) return refused('notEditing');
        const { status } = await discardProtocolDraft({
          lineageId,
          tabId: await tabId(),
          fence: lease,
          requestId: createId(),
        });
        switch (status) {
          case 'discarded':
            await replaced();
            return { data: status, error: null };
          case 'deleted':
            return { data: status, error: null };
          case 'leaseLost':
            return refused('notEditing');
          case 'noDraft':
          case 'requestIdTaken':
          default:
            throw new Error(status);
        }
      }),
  };
}
