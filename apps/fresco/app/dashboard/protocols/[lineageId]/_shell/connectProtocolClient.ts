import { Effect, Stream } from 'effect';
import { redirect } from 'next/navigation';

import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import { ProtocolNotFound } from '@codaco/protocol-builder-core/contract/errors';
import {
  createCallFailureReporter,
  type ReportCallFailure,
} from '@codaco/protocol-builder-core/host/callFailures';
import { createValue } from '@codaco/protocol-builder/host/createValue';
import type {
  ProtocolEditorHost,
  Readable,
} from '@codaco/protocol-builder/host/editorHost';
import {
  isProtocolDeleted,
  readApiKeyOrigins,
  readVersionForEditor,
} from '~/actions/protocolEditing';
import { createPreviewOpener } from '~/components/preview/createPreviewOpener';
import {
  captureClientEvent,
  captureClientException,
} from '~/lib/posthog-client';
import {
  createPreferences,
  createPreviewOptions,
  createReviewStorage,
} from '~/lib/protocol-editing/browserChoices';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { createDraftFeed } from '~/lib/protocol-editing/draftFeed';
import {
  createDraftHost,
  type HostBasics,
} from '~/lib/protocol-editing/draftHost';
import { createDraftWriter } from '~/lib/protocol-editing/draftWriter';
import { createLeaseClient } from '~/lib/protocol-editing/leaseClient';
import { noAnswer } from '~/lib/protocol-editing/noAnswer';
import { protocolHomePath } from '~/lib/protocol-editing/paths';
import { createPublisher } from '~/lib/protocol-editing/publisher';
import { createRemoteAdapter } from '~/lib/protocol-editing/remoteAdapter';
import {
  connectRemote,
  isDefect,
} from '~/lib/protocol-editing/remoteConnection';
import { tabId } from '~/lib/protocol-editing/tabId';
import { createVersionActions } from '~/lib/protocol-editing/versionActions';
import { createVersionHost } from '~/lib/protocol-editing/versionHost';
import { findVersion } from '~/lib/protocol-editing/versionOfSource';
import type {
  LeaseView,
  Outcome,
  ProtocolSummary,
  SaveState,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { createProtocolLinks, type ProtocolRouter } from './protocolLinks';

const messages = defineMessages({
  activeAgain: {
    id: 'fresco.connectProtocolClient.activeAgain',
    defaultMessage:
      'You cannot start editing now, because {username} is active again.',
    description:
      'Shown when a person tried to edit the draft of a protocol in place of another person who seemed to be inactive. username is the full user name of the other person.',
  },
  notStarted: {
    id: 'fresco.connectProtocolClient.notStarted',
    defaultMessage: 'You cannot start editing now. Try again in a moment.',
    description:
      'Shown when a person tried to edit the draft of a protocol in place of another person, and that was not possible.',
  },
});

const RPC_URL = '/api/protocol-editing/rpc';

/** How often a page asks for the changes of other people. */
const WATCH_INTERVAL_MS = 3000;

/** How often a page says that it still edits, or asks who does. */
const LEASE_INTERVAL_MS = 10_000;

const DONE: Outcome<null> = { data: null, error: null };

type ConnectionOptions = Readonly<{
  userId: string;
  summary: Pick<ProtocolSummary, 'lineageId' | 'name' | 'versions'>;
  source: SourceId;
  router: ProtocolRouter;
  /** Called when this tab no longer edits, because the person left the draft. */
  onReleased: () => void;
  intl: IntlShape;
}>;

type ProtocolConnection = Readonly<{
  client: ProtocolEditingClient;
  /** Resolves when `client.host` can be called. */
  loaded: Promise<void>;
  /** Whether the person must sign in again before anything can be saved. */
  signedOut: Readable<boolean>;
  /** Whether a change is lost, until the person dismisses the message. */
  lost: Readable<boolean> & Readonly<{ dismiss: () => void }>;
  /** Called with the address that the router shows. */
  moved: (address: string) => void;
  /** The language of the sentences from now on. */
  setIntl: (intl: IntlShape) => void;
  /**
   * Whether the draft that this connection followed is no longer stored. It
   * does not follow a draft that is made later.
   */
  hasEnded: () => boolean;
  /** Follows the protocol until the returned function is called. */
  connect: () => () => void;
}>;

type SourceConnection = Omit<ProtocolConnection, 'moved' | 'setIntl'>;

type SourceOptions = Omit<ConnectionOptions, 'userId' | 'router' | 'intl'> &
  Readonly<{
    basics: HostBasics;
    intl: () => IntlShape;
    reportFailure: ReportCallFailure;
  }>;

/** What a page of a draft or of a version needs from the server. */
export function connectProtocolClient({
  userId,
  summary,
  source,
  router,
  onReleased,
  intl: initialIntl,
}: ConnectionOptions): ProtocolConnection {
  let intl = initialIntl;
  let shown: string | undefined;
  const { lineageId } = summary;
  const { links, refresh, listen } = createProtocolLinks({
    lineageId,
    source,
    router,
  });
  const failures = createCallFailureReporter({
    capture: captureClientEvent,
    isExpected: (error) => !isDefect(error),
  });
  const basics: HostBasics = {
    appName: 'Fresco',
    links,
    preview: {
      ...createPreviewOptions(),
      open: createPreviewOpener({ summary, source }),
    },
    preferences: createPreferences(lineageId),
    review: { storage: createReviewStorage(userId) },
    reportError: (error, context) => {
      if (failures.hasSeen(error)) return;
      captureClientException(error, { context });
    },
    recordEvent: ({ name, ...properties }) =>
      captureClientEvent(name, properties),
  };
  const connectSource = source === 'draft' ? connectDraft : connectVersion;
  const connection = connectSource({
    summary,
    source,
    basics,
    onReleased,
    intl: () => intl,
    reportFailure: failures.report,
  });
  return {
    ...connection,
    moved: (address) => {
      if (address === shown) return;
      shown = address;
      refresh();
    },
    setIntl: (next) => {
      intl = next;
    },
    connect: () => {
      const stopListening = listen();
      const disconnect = connection.connect();
      return () => {
        stopListening();
        disconnect();
      };
    },
  };
}

const hostOf = (host: ProtocolEditorHost | undefined) => {
  if (host === undefined) throw new Error('The protocol is not loaded yet');
  return host;
};

function connectDraft({
  summary: { lineageId },
  basics,
  onReleased,
  intl,
  reportFailure,
}: SourceOptions): SourceConnection {
  const { reportError } = basics;
  let isDiscarding = false;
  let isReplacing = false;
  const remote = connectRemote({
    url: RPC_URL,
    tabId,
    fence: () => lease.fence(),
    reportFailure,
  });
  const feed = createDraftFeed({
    intervalMs: WATCH_INTERVAL_MS,
    watch: (since) =>
      remote.ask((client) =>
        Stream.runCollect(
          client('WatchProtocol', {
            protocolId: lineageId,
            ...(since !== undefined && { since }),
          }),
        ),
      ),
    listSections: Effect.map(
      remote.ask((client) => client('ListSections', { protocolId: lineageId })),
      ({ sectionIds }) => sectionIds,
    ),
    isDefect,
    onDefect: (error) => reportError(error, 'watch'),
    onMissing: Effect.gen(function* () {
      // This tab leaves the protocol by itself when it deleted it.
      if (isDiscarding) return false;
      const isDeleted = yield* Effect.promise(() =>
        isProtocolDeleted(lineageId),
      );
      if (isDeleted) lease.end('deleted');
      else if (!isReplacing) lease.end('discarded');
      return true;
    }).pipe(Effect.catchDefect(() => Effect.succeed(false))),
  });
  const lease = createLeaseClient({
    protocolId: lineageId,
    ask: remote.ask,
    catchUp: Effect.suspend(() =>
      Effect.andThen(
        feed.refresh,
        Effect.forkDetach(writer.loadHistory, { startImmediately: true }),
      ),
    ),
    onReleased,
  });
  const writer = createDraftWriter({
    protocolId: lineageId,
    connection: remote,
    feed,
    lease,
    reportError,
  });
  const adapter = createRemoteAdapter({
    connection: remote,
    feed,
    lease,
    write: writer.write,
    reportFailure,
  });

  let host: ProtocolEditorHost | undefined;
  const load = async () => {
    try {
      await Effect.runPromise(feed.ready);
    } catch (error) {
      // Next can show a page again whose draft is gone by now.
      if (error instanceof ProtocolNotFound) {
        redirect(protocolHomePath(lineageId));
      }
      throw error;
    }
    host = createDraftHost({
      lineageId,
      basics,
      adapter,
      connection: remote,
      feed,
      writer,
      lease,
      readApiKeyOrigins: () => readApiKeyOrigins(lineageId),
      intl,
    });
  };
  const loaded = load();
  loaded.catch(() => undefined);

  type LeaseCall = Effect.Effect<LeaseView['status'], ProtocolNotFound>;
  const answer = async (
    call: LeaseCall,
  ): Promise<Outcome<LeaseView['status']>> => {
    try {
      return { data: await Effect.runPromise(call), error: null };
    } catch (error) {
      reportError(error, 'lease');
      return { data: null, error: noAnswer(intl()) };
    }
  };
  const done = async (call: LeaseCall): Promise<Outcome<null>> => {
    const { error } = await answer(call);
    return error === null ? DONE : { data: null, error };
  };

  const startNow = async (): Promise<Outcome<null>> => {
    const { data: status, error } = await answer(lease.startNow);
    if (error !== null) return { data: null, error };
    if (status === 'editing') return DONE;
    const view = lease.view.getSnapshot();
    return {
      data: null,
      error:
        view.status === 'following' && view.tab === 'other-user'
          ? intl().formatMessage(messages.activeAgain, {
              username: view.editor.username,
            })
          : intl().formatMessage(messages.notStarted),
    };
  };

  const settled = () => Effect.runPromise(writer.settled);
  const versions = createVersionActions({
    lineageId,
    tabId,
    fence: lease.fence,
    settled,
    replaced: async () => {
      // No draft remains when Fresco cannot edit the live version. The feed
      // must then end, or `refresh` never resolves.
      isDiscarding = false;
      isReplacing = true;
      await Effect.runPromise(feed.refresh);
      isReplacing = false;
      Effect.runFork(writer.loadHistory);
    },
    intl,
    reportError,
  });

  return {
    client: {
      host: () => hostOf(host),
      lease: {
        ...lease.view,
        // A later draft is edited by a later connection of the same tab.
        acquire: () => {
          if (!feed.hasEnded()) Effect.runFork(lease.acquire);
        },
        watch: () => {
          if (!feed.hasEnded()) Effect.runFork(lease.watch);
        },
        release: () => {
          if (!feed.hasEnded()) Effect.runFork(lease.release);
        },
        request: () => done(lease.request),
        answer: (request, give) => done(lease.answer(request, give)),
        startNow,
        reportActivity: lease.reportActivity,
        reportOpenStage: (stageId) => {
          Effect.runFork(lease.reportOpenStage(stageId));
        },
      },
      saves: { ...writer.saves, settled },
      publish: createPublisher({
        lineageId,
        tabId,
        fence: lease.fence,
        protocol: () => hostOf(host).protocol.getSnapshot().protocol,
        readVersion: versions.read,
        intl,
        reportError,
      }),
      versions: {
        ...versions,
        discard: async () => {
          isDiscarding = true;
          const outcome = await versions.discard();
          isDiscarding = outcome.data === 'deleted';
          return outcome;
        },
      },
    },
    loaded,
    signedOut: remote.signedOut,
    lost: writer.lost,
    hasEnded: feed.hasEnded,
    connect: () => {
      const following = Effect.runFork(feed.follow);
      const stopPresence = feed.subscribe((events) => {
        if (events.some(({ type }) => type === 'presence')) {
          Effect.runFork(lease.check);
        }
      });
      const renewal = setInterval(
        () => Effect.runFork(lease.check),
        LEASE_INTERVAL_MS,
      );
      // A computer that wakes has old timers, and may have lost the lease.
      const catchUp = () => {
        if (document.visibilityState === 'hidden') return;
        Effect.runFork(feed.poll);
        Effect.runFork(lease.check);
      };
      document.addEventListener('visibilitychange', catchUp);
      window.addEventListener('focus', catchUp);
      window.addEventListener('online', catchUp);
      return () => {
        following.interruptUnsafe();
        stopPresence();
        clearInterval(renewal);
        document.removeEventListener('visibilitychange', catchUp);
        window.removeEventListener('focus', catchUp);
        window.removeEventListener('online', catchUp);
      };
    },
  };
}

const refuse = () =>
  Promise.resolve({ data: null, error: 'not-editor' } as const);

function connectVersion({
  summary: { lineageId, name, versions },
  source,
  basics,
  intl,
  reportFailure,
}: SourceOptions): SourceConnection {
  const { reportError } = basics;
  const version = findVersion(versions, source);
  if (version === undefined) throw new Error(`There is no version ${source}`);

  const remote = connectRemote({
    url: RPC_URL,
    tabId,
    fence: () => null,
    reportFailure,
  });
  let host: ProtocolEditorHost | undefined;
  const loaded = Promise.withResolvers<void>();
  loaded.promise.catch(() => undefined);
  let isLoading = false;

  // Not before the page is shown: a server action cannot begin while it renders.
  const load = async () => {
    if (isLoading) return;
    isLoading = true;
    try {
      const content = await readVersionForEditor(version.rowId);
      if (content === null) throw new Error('The version cannot be read');
      host = createVersionHost({
        version,
        name,
        content,
        basics,
        connection: remote,
        intl,
        reportFailure,
      });
      loaded.resolve();
    } catch (error) {
      loaded.reject(error);
    }
  };

  return {
    client: {
      host: () => hostOf(host),
      lease: {
        ...createValue<LeaseView>({ status: 'version' }).readable,
        acquire: () => undefined,
        watch: () => undefined,
        release: () => undefined,
        request: refuse,
        answer: refuse,
        startNow: refuse,
        reportActivity: () => undefined,
        reportOpenStage: () => undefined,
      },
      saves: {
        ...createValue<SaveState>('saved').readable,
        settled: () => Promise.resolve(true),
      },
      publish: { review: refuse, confirm: refuse },
      versions: createVersionActions({
        lineageId,
        tabId,
        fence: () => null,
        settled: () => Promise.resolve(true),
        replaced: () => Promise.resolve(),
        intl,
        reportError,
      }),
    },
    loaded: loaded.promise,
    signedOut: remote.signedOut,
    lost: {
      ...createValue(false).readable,
      dismiss: () => undefined,
    },
    hasEnded: () => false,
    connect: () => {
      void load();
      return () => undefined;
    },
  };
}
