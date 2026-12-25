import { Redacted } from 'effect';

import type { IntlShape } from '@codaco/app-i18n/messages';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import { ASSETS_SECTION } from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { createValue } from '@codaco/protocol-builder/host/createValue';
import type {
  EditorAccess,
  EditorLinks,
  HistoryOutcome,
  ProtocolEditorHost,
  ProtocolSnapshot,
} from '@codaco/protocol-builder/host/editorHost';

import { downloadProtocol } from './downloadProtocol';
import type { DraftFeed } from './draftFeed';
import type { DraftWriter } from './draftWriter';
import { createReadResources, createResourceWriter } from './editorResources';
import { placeOfChange } from './historyPlace';
import { accessFor } from './leaseAccess';
import type { LeaseClient } from './leaseClient';
import type { RemoteConnection } from './remoteConnection';

/** What the editor of a draft shares with the reader of a version. */
export type HostBasics = Pick<
  ProtocolEditorHost,
  | 'appName'
  | 'numbersStages'
  | 'preview'
  | 'preferences'
  | 'review'
  | 'reportError'
  | 'recordEvent'
> &
  Readonly<{ links: EditorLinks }>;

type DraftHostOptions = Readonly<{
  lineageId: string;
  basics: HostBasics;
  adapter: ProtocolEditorHost['adapter'];
  connection: Pick<RemoteConnection, 'ask' | 'run'>;
  feed: DraftFeed;
  writer: DraftWriter;
  lease: Pick<LeaseClient, 'view' | 'acquire'>;
  readApiKeyOrigins: Parameters<
    typeof createReadResources
  >[0]['readApiKeyOrigins'];
  intl: () => IntlShape;
}>;

const accessKey = (access: EditorAccess) => {
  if (access.state !== 'readOnly') return access.state;
  const { reason } = access;
  if (access.startEditing !== undefined) return 'free';
  return reason.kind === 'person' && reason.displayName !== undefined
    ? `person ${Redacted.value(reason.displayName)}`
    : reason.kind;
};

const NOT_APPLIED: HistoryOutcome = { applied: false, movedTo: null };

/**
 * The stored draft as the shared editor uses it. It is made when the page has
 * the whole draft.
 */
export function createDraftHost({
  lineageId,
  basics,
  adapter,
  connection,
  feed,
  writer,
  lease,
  readApiKeyOrigins,
  intl,
}: DraftHostOptions): ProtocolEditorHost {
  const { reportError, links } = basics;

  const assemble = () =>
    assembledCurrentProtocol(
      Object.fromEntries(
        Array.from(feed.sections(), ([id, { document }]) => [id, document]),
      ),
    );

  const readAccess = (): EditorAccess => {
    const view = lease.view.getSnapshot();
    if (view.status !== 'free') return accessFor(view);
    return {
      state: 'readOnly',
      reason: { kind: 'unavailable' },
      startEditing: lease.acquire,
    };
  };

  const snapshot = createValue<ProtocolSnapshot>({
    protocolId: lineageId,
    revision: feed.cursor(),
    protocol: assemble(),
    access: readAccess(),
  });
  const protocol = () => snapshot.readable.getSnapshot().protocol;

  const reading = createReadResources({
    protocolId: lineageId,
    connection,
    readApiKeyOrigins,
    reportError,
  });

  feed.subscribe((events) => {
    const changed = events.flatMap((event) =>
      event.type === 'revision' ? [event.sectionId] : [],
    );
    if (changed.length === 0) return;
    snapshot.set({
      ...snapshot.readable.getSnapshot(),
      revision: feed.cursor(),
      protocol: assemble(),
    });
    if (changed.includes(ASSETS_SECTION)) reading.reload();
  });

  lease.view.subscribe(() => {
    const current = snapshot.readable.getSnapshot();
    const access = readAccess();
    if (accessKey(access) === accessKey(current.access)) return;
    snapshot.set({ ...current, access });
  });

  const edit: ProtocolEditorHost['edit'] = async (operation) => {
    const outcome = await writer.apply(operation);
    if (outcome.status !== 'saved' && outcome.status !== 'unchanged') {
      return outcome;
    }
    const { protocol: stored, revision } = snapshot.readable.getSnapshot();
    return { status: outcome.status, protocol: stored, revision };
  };

  const step = async (
    move: () => Promise<readonly ProtocolSectionId[] | null>,
  ): Promise<HistoryOutcome> => {
    const before = protocol();
    const changed = await move();
    if (changed === null) return NOT_APPLIED;
    const place = placeOfChange(changed, before, protocol());
    const isOpen =
      !('stageId' in place) && links.current.getSnapshot()?.page === place.page;
    return { applied: true, movedTo: isOpen ? null : place };
  };

  return {
    ...basics,
    adapter,
    protocol: snapshot.readable,
    edit,
    history: {
      state: writer.history,
      undo: () => step(writer.undo),
      redo: () => step(writer.redo),
    },
    resources: {
      ...reading.resources,
      ...createResourceWriter({
        protocolId: lineageId,
        connection,
        writer,
        protocol,
        intl,
        reportError,
      }),
      importUnavailable: createValue(null).readable,
      remove: (resourceId) => edit({ type: 'removeResource', resourceId }),
    },
    download: () =>
      downloadProtocol(
        `/api/protocol-drafts/${encodeURIComponent(lineageId)}/file`,
        protocol().name,
      ),
  };
}
