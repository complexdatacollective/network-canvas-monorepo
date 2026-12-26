import {
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from 'react';
import { v4 as uuid } from 'uuid';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type AssetRequestHandler,
  createInitialNetwork,
  type FinishHandler,
  type InterviewPayload,
  type SessionPayload,
  Shell,
  type SyncHandler,
} from '@codaco/interview';
import { currentProtocolToPayload } from '@codaco/interview/contract';
import {
  type ConstraintConflict,
  generateNetwork,
  SyntheticDataConstraintError,
} from '@codaco/protocol-utilities';
import { formatConstraintConflictReason } from '@codaco/protocol-utilities/messages';
import {
  type CurrentProtocol,
  getLocaleMetadata,
  resolveProtocolLocale,
  type Stage,
} from '@codaco/protocol-validation';
import { type StageMetadata, StageMetadataSchema } from '@codaco/shared-consts';

import type {
  EditorResources,
  ProtocolEditorHost,
} from '../host/editorHost.ts';
import { isPreviewMessage, type PreviewPayload } from './messages.ts';
import { collectPreviewRosterData } from './previewRosterData.ts';
import { ShellLanguageMessage } from './ShellLanguageMessage.tsx';
import { useAssetResolver } from './useAssetResolver.ts';

const messages = defineMessages({
  finishConfirmation: {
    id: 'protocolBuilder.preview.session.finishConfirmation',
    defaultMessage:
      'This is a preview, so nothing is saved. Finishing ends this run of the protocol, and you can start it again afterwards.',
    description:
      'Preview-specific finish confirmation inside the interview Shell. Preview answers are never saved, and the researcher can restart the run after finishing.',
  },
  conflictSubject: {
    id: 'protocolBuilder.preview.session.conflictSubject',
    defaultMessage: '{entityName}: {variableNames}',
    description:
      'Complete presentation message. Preserve authored values; the translator controls spacing and punctuation.',
  },
  thisPreviewHasEnded: {
    id: 'protocolBuilder.preview.session.thisPreviewHasEnded',
    defaultMessage: 'This preview has ended',
    description:
      'Heading of the page in the preview browser tab shown when the tab has lost the browser tab that opened it, so the preview cannot run.',
  },
  returnToAppAndClickPreview: {
    id: 'protocolBuilder.preview.session.returnToAppAndClickPreview',
    defaultMessage:
      'Return to {appName} and click Preview again to start a new one.',
    description:
      'Instruction under the preview-ended heading; Preview is the button that opens the interview preview in a new tab. {appName} is the name of the app, such as Architect.',
  },
  closeTab: {
    id: 'protocolBuilder.preview.session.closeTab',
    defaultMessage: 'Close tab',
    description:
      'Button on the error and ended screens of the preview page that closes the preview browser tab.',
  },
  startThePreviewAgain: {
    id: 'protocolBuilder.preview.session.startThePreviewAgain',
    defaultMessage: 'Start the preview again',
    description:
      'Button shown when the previewed interview is finished; restarts the preview from the beginning. Shown in the language of the interview, not the language of the app.',
  },
  couldnTReachTheAppTab: {
    id: 'protocolBuilder.preview.session.couldnTReachTheAppTab',
    defaultMessage: "Couldn't reach the {appName} tab",
    description:
      'Heading of the preview page error shown when the browser tab that opened the preview did not send the protocol in time. {appName} is the name of the app, such as Architect.',
  },
  thePreviewCouldnTBeLoadedThe: {
    id: 'protocolBuilder.preview.session.thePreviewCouldnTBeLoadedThe',
    defaultMessage:
      "The preview couldn't be loaded. The {appName} tab may be closed or no longer responding.",
    description:
      'Explanation under the heading of the preview page error shown when the browser tab that opened the preview did not respond; a Retry button follows. {appName} is the name of the app, such as Architect.',
  },
  thisProtocolCanTBePreviewed: {
    id: 'protocolBuilder.preview.session.thisProtocolCanTBePreviewed',
    defaultMessage: "This protocol can't be previewed",
    description:
      'Heading of the preview page error shown when fake interview data cannot be generated because the validation rules of the protocol contradict each other.',
  },
  syntheticDataCouldnTBeGeneratedBecause: {
    id: 'protocolBuilder.preview.session.syntheticDataCouldnTBeGeneratedBecause',
    defaultMessage:
      "Synthetic data couldn't be generated because these validation rules can't all be satisfied. Return to {appName}, update the protocol, and preview it again.",
    description:
      'Explanation under the heading of the preview page error; synthetic data is the made-up answers used to fill the preview. A list of the conflicting rules follows. {appName} is the name of the app, such as Architect.',
  },
  ego: {
    id: 'protocolBuilder.preview.session.ego',
    defaultMessage: 'Ego',
    description:
      'Name of the subject in a conflict list item on the preview error page when the conflicting variables belong to ego (the participant), not to a node type.',
  },
  couldnTBuildThePreview: {
    id: 'protocolBuilder.preview.session.couldnTBuildThePreview',
    defaultMessage: "Couldn't build the preview",
    description:
      'Heading of the preview page error shown when an unexpected failure occurred while preparing the protocol for preview.',
  },
  somethingWentWrongPreparingThisProtocol: {
    id: 'protocolBuilder.preview.session.somethingWentWrongPreparingThisProtocol',
    defaultMessage:
      'Something went wrong preparing this protocol for preview. Return to {appName}, check the protocol, and try again.',
    description:
      'Explanation under the heading of the preview page error shown after an unexpected failure preparing the protocol; a Retry button follows. {appName} is the name of the app, such as Architect.',
  },
  loadingPreview: {
    id: 'protocolBuilder.preview.session.loadingPreview',
    defaultMessage: 'Loading preview…',
    description:
      'Status text centred on the preview page while it waits for the protocol from the browser tab that opened it and prepares the interview.',
  },
});
const extraMessages = defineMessages({
  thisType: {
    id: 'protocolBuilder.preview.session.thisType',
    defaultMessage: 'This type',
    description:
      'Fallback subject in a conflict list item on the preview error page, standing in for the node type name when it cannot be found.',
  },
});

/** How long the page that opened the preview may send nothing. */
const PAYLOAD_TIMEOUT_MS = 5000;

// The interview chooses its language from the browser's languages, never from
// the app's own interface language.
function readBrowserLanguages(): readonly string[] {
  return navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language];
}

// Shown in the interview's finish confirmation instead of the participant
// default ("…satisfied with your responses"), which is untrue in a preview:
// nothing is stored, and confirming ends the run the researcher has been
// clicking through. The dialog keeps its Cancel action, so this is the point
// at which the researcher chooses to give up that run.
function PreviewFinishConfirmation() {
  return <ShellLanguageMessage message={messages.finishConfirmation} />;
}

function protocolWithoutSkipLogic(protocol: CurrentProtocol): CurrentProtocol {
  return {
    ...protocol,
    stages: protocol.stages.map(
      ({ skipLogic: _skipLogic, ...stage }) => stage as Stage,
    ),
  };
}

const hasApiKey = ({ assetManifest }: CurrentProtocol) =>
  Object.values(assetManifest ?? {}).some(({ type }) => type === 'apikey');

const withApiKeys = (
  protocol: CurrentProtocol,
  values: ApiKeyValues,
): CurrentProtocol => ({
  ...protocol,
  assetManifest: Object.fromEntries(
    Object.entries(protocol.assetManifest ?? {}).map(([id, asset]) => [
      id,
      asset.type === 'apikey'
        ? { ...asset, value: values[id] ?? asset.value }
        : asset,
    ]),
  ),
});

async function buildSession(
  payload: PreviewPayload,
  browserLanguages: readonly string[],
  readBlob: EditorResources['readBlob'],
): Promise<SessionPayload> {
  const now = new Date().toISOString();
  const base: SessionPayload = {
    id: uuid(),
    startTime: now,
    finishTime: null,
    exportTime: null,
    lastUpdated: now,
    network: createInitialNetwork(),
    localeOptions: payload.protocol.localization.locales.map((locale) =>
      getLocaleMetadata(locale),
    ),
  };
  if (!payload.useSyntheticData && !payload.earlierStageData) {
    return base;
  }
  // Draw roster-stage people from the protocol's real roster assets. Failures
  // are isolated per-asset and never throw, so a roster problem degrades to
  // fabricated people rather than blocking the preview.
  const externalData = await collectPreviewRosterData(
    payload.protocol,
    readBlob,
  );
  // Without example data for the whole interview, only the stages before the
  // one that the preview starts at are answered: that stage begins with the
  // nodes and edges that the earlier stages added, and with none of its own
  // answers.
  const stages = payload.useSyntheticData
    ? payload.protocol.stages
    : payload.protocol.stages.slice(0, payload.startStage);
  const generated = generateNetwork({
    codebook: payload.protocol.codebook,
    stages,
    externalData,
    // Forms are answered in the language that the preview starts in: the
    // language that the interview chooses from the browser's languages, as
    // a new preview states none.
    formLanguage: resolveProtocolLocale(
      null,
      browserLanguages,
      payload.protocol.localization,
    ),
    localization: payload.protocol.localization,
    interviewId: base.id,
    protocolName: payload.protocol.name,
    // Leave the previewed stage partially complete so interaction-driven
    // interfaces (ordinal/categorical bins, sociogram) still have
    // unplaced nodes to work with.
    ...(payload.useSyntheticData && {
      inProgressStageIndex: payload.startStage,
    }),
  });
  // Stages that record a finalized state (e.g. a census's recorded
  // answers) do so via stageMetadata; without it they preview as never
  // finalized. Parse each entry independently so a single malformed entry is
  // dropped rather than discarding every stage's metadata. Interaction-driven
  // stages emit no metadata, so their "unplaced nodes" intent is preserved.
  let stageMetadata: StageMetadata | undefined;
  if (generated.stageMetadata) {
    const validEntries: StageMetadata = {};
    for (const [stageId, entry] of Object.entries(generated.stageMetadata)) {
      const parsed = StageMetadataSchema.safeParse({ [stageId]: entry });
      if (parsed.success) {
        Object.assign(validEntries, parsed.data);
      }
    }
    stageMetadata = validEntries;
  }
  return {
    ...base,
    network: generated.network,
    stageMetadata,
  };
}
// A preview fails for exactly one reason — the payload never arrived, or the
// build it started failed — so the reasons share one slot: a later failure can
// never leave an earlier one's screen behind. A payload that arrives is no
// longer a timeout, so recording its outcome is what retires the timeout.
type PreviewFailure =
  | { kind: 'timeout' }
  | { kind: 'constraints'; conflicts: ConstraintConflict[] }
  | { kind: 'processing' };

/** The value of each API key, by the id of its resource. */
type ApiKeyValues = Readonly<Record<string, string>>;

type PreviewSessionProps = Readonly<{
  /** The file of a resource, or null when it is missing. */
  readBlob: EditorResources['readBlob'];
  /** The name of the app that opened the preview, for the researcher. */
  appName: string;
  reportError: ProtocolEditorHost['reportError'];
  /**
   * Called with each payload before `readBlob` is asked for anything in it, so
   * that the app can take from it what it needs to read the resources.
   */
  onReady?: (payload: PreviewPayload) => void;
  /**
   * The values of the API keys, for an app that leaves them out of the payload.
   * It is asked only when the protocol has an API key.
   */
  readApiKeys?: () => Promise<ApiKeyValues>;
  /**
   * The address of the file of a resource, for an app that stores files on a
   * server. Without it, the interview gets the files from `readBlob`.
   */
  assetUrl?: AssetRequestHandler;
  /**
   * Replaces the pages that are shown when the opener of the preview has gone or
   * does not answer.
   */
  ended?: ReactNode;
  /**
   * Draws the page around the interview, for example with a header. `content`
   * fills the height of its container. `restart` is null when the content is
   * `ended`, because the preview cannot start again.
   */
  renderPage?: (
    page: Readonly<{ content: ReactNode; restart: (() => void) | null }>,
  ) => ReactNode;
}>;

const contentAsPage = ({ content }: { content: ReactNode }) => (
  <div className="h-dvh">{content}</div>
);

/**
 * The whole page of the preview window that `openPreviewWindow` opens: it asks
 * the page that opened it for the protocol, and runs the interview. Nothing in
 * a preview is stored or sent, and the page must be rendered in the browser
 * only.
 */
export function PreviewSession({
  readBlob,
  appName,
  reportError,
  onReady,
  readApiKeys,
  assetUrl,
  ended,
  renderPage = contentAsPage,
}: PreviewSessionProps) {
  const intl = useAppIntl();
  const [interviewPayload, setInterviewPayload] =
    useState<InterviewPayload | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [failure, setFailure] = useState<PreviewFailure | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  // Index of the stage receiving a one-stage preview override, or null.
  const [initialStageOverrideIndex, setInitialStageOverrideIndex] = useState<
    number | null
  >(null);
  const readBlobUrl = useAssetResolver(readBlob);
  const [browserLanguages] = useState(readBrowserLanguages);
  const announceReady = useEffectEvent((payload: PreviewPayload) => {
    onReady?.(payload);
  });
  const withRealApiKeys = useEffectEvent(async (protocol: CurrentProtocol) =>
    readApiKeys && hasApiKey(protocol)
      ? withApiKeys(protocol, await readApiKeys())
      : protocol,
  );
  const buildLatestSession = useEffectEvent((payload: PreviewPayload) =>
    buildSession(payload, browserLanguages, readBlob),
  );
  const reportBuildError = useEffectEvent((error: unknown) => {
    reportError(error, 'previewBuild');
  });
  useEffect(() => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- lib.dom types window.opener as any; it is a WindowProxy or null, possibly cross-origin, so instanceof Window cannot check it
    const opener = window.opener as Window | null;
    if (!opener) return undefined;
    const expectedOrigin = window.location.origin;
    let cancelled = false;
    const processPayload = async (previewPayload: PreviewPayload) => {
      let nextPayload: InterviewPayload;
      try {
        // Resolve the protocol payload first (a throw here means an invalid
        // protocol shape), then build the session, which is async because
        // synthetic previews fetch and parse the protocol's roster assets.
        const whole = await withRealApiKeys(previewPayload.protocol);
        const previewProtocol = previewPayload.respectSkipLogic
          ? whole
          : protocolWithoutSkipLogic(whole);
        const protocol = currentProtocolToPayload(previewProtocol, {
          id: uuid(),
          importedAt: new Date().toISOString(),
        });
        const session = await buildLatestSession(previewPayload);
        if (cancelled) return;
        nextPayload = { protocol, session };
      } catch (error) {
        if (cancelled) return;
        // Clear any previously successful preview so a failed rebuild never
        // leaves a stale network on screen with no sign that this build failed.
        setInterviewPayload(null);
        if (error instanceof SyntheticDataConstraintError) {
          setFailure({ kind: 'constraints', conflicts: error.conflicts });
        } else {
          reportBuildError(error);
          setFailure({ kind: 'processing' });
        }
        return;
      }
      setFailure(null);
      setInterviewPayload(nextPayload);
      setCurrentStep(previewPayload.startStage);
      setInitialStageOverrideIndex(
        previewPayload.respectSkipLogic ? previewPayload.startStage : null,
      );
    };
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const waitForOpener = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(
        () => setFailure({ kind: 'timeout' }),
        PAYLOAD_TIMEOUT_MS,
      );
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== opener) return;
      if (event.origin !== expectedOrigin) return;
      if (!isPreviewMessage(event.data)) return;
      if (event.data.type === 'preview:preparing') {
        waitForOpener();
        setFailure((shown) => (shown?.kind === 'timeout' ? null : shown));
        return;
      }
      if (event.data.type !== 'preview:payload') return;
      const previewPayload: PreviewPayload = event.data;
      announceReady(previewPayload);
      // The payload message arrived — the handshake succeeded, so disarm the
      // "couldn't reach the tab" timeout. If it already fired, processPayload
      // replaces that state with this build's own outcome.
      clearTimeout(timeoutId);
      void processPayload(previewPayload);
    };
    window.addEventListener('message', onMessage);
    opener.postMessage({ type: 'preview:ready' }, expectedOrigin);
    waitForOpener();
    return () => {
      cancelled = true;
      window.removeEventListener('message', onMessage);
      clearTimeout(timeoutId);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `retryNonce` is bumped by `restartPreview` to run the handshake afresh; its value is not needed
  }, [retryNonce]);
  // Nothing in a preview is saved, so there is no finish to record. Once this
  // resolves the interview shows its completed state, as it would for a
  // participant, and Finish cannot be confirmed a second time.
  const handleFinish = useCallback<FinishHandler>(async () => {}, []);
  // Nothing in a preview is saved.
  const handleSync = useCallback<SyncHandler>(async () => {}, []);
  // Re-run the handshake: the opener answers `preview:ready` with the payload
  // it captured at launch, and processPayload rebuilds a fresh session from it.
  //
  // The way out of a finished run, offered as the completed state's action.
  // Dropping the payload means the interim screen is "Loading preview…", not
  // the finished interview, and a restart that then times out shows that
  // failure rather than the run it left.
  const restartPreview = useCallback(() => {
    setFailure(null);
    setInterviewPayload(null);
    setRetryNonce((n) => n + 1);
  }, []);
  const completedActions = useMemo(
    () => [
      {
        label: <ShellLanguageMessage message={messages.startThePreviewAgain} />,
        onAction: restartPreview,
      },
    ],
    [restartPreview],
  );
  if (!window.opener) {
    return renderPage({
      content: ended ?? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
          <Heading level="h1" margin="none" className="text-2xl font-semibold">
            {intl.formatMessage(messages.thisPreviewHasEnded)}
          </Heading>
          <Paragraph margin="none">
            {intl.formatMessage(messages.returnToAppAndClickPreview, {
              appName,
            })}
          </Paragraph>
          <Button color="primary" onClick={() => window.close()}>
            {intl.formatMessage(messages.closeTab)}
          </Button>
        </div>
      ),
      restart: null,
    });
  }
  if (!interviewPayload && failure?.kind === 'timeout' && ended !== undefined) {
    return renderPage({ content: ended, restart: null });
  }
  const drawContent = () => {
    if (!interviewPayload && failure?.kind === 'timeout') {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
          <Heading level="h1" margin="none" className="text-2xl font-semibold">
            {intl.formatMessage(messages.couldnTReachTheAppTab, { appName })}
          </Heading>
          <Paragraph margin="none">
            {intl.formatMessage(messages.thePreviewCouldnTBeLoadedThe, {
              appName,
            })}
          </Paragraph>
          <div className="flex gap-3">
            <Button color="primary" onClick={restartPreview}>
              {intl.formatMessage(commonMessages.retry)}
            </Button>
            <Button color="default" onClick={() => window.close()}>
              {intl.formatMessage(messages.closeTab)}
            </Button>
          </div>
        </div>
      );
    }
    if (!interviewPayload && failure?.kind === 'constraints') {
      return (
        <div className="flex h-full w-full flex-col items-center gap-4 overflow-y-auto p-8 pt-16 text-center">
          <Heading level="h1" margin="none" className="text-2xl font-semibold">
            {intl.formatMessage(messages.thisProtocolCanTBePreviewed)}
          </Heading>
          <Paragraph margin="none" className="max-w-xl">
            {intl.formatMessage(
              messages.syntheticDataCouldnTBeGeneratedBecause,
              {
                appName,
              },
            )}
          </Paragraph>
          <div className="flex w-full max-w-xl flex-col gap-3 text-start">
            {failure.conflicts.map((conflict, index) => (
              <Alert
                key={`${conflict.entity}-${conflict.variableIds.join(',')}-${index}`}
                variant="destructive"
                className="my-0"
              >
                <AlertTitle>
                  {intl.formatMessage(messages.conflictSubject, {
                    entityName:
                      conflict.entity === 'ego'
                        ? intl.formatMessage(messages.ego)
                        : (conflict.entityTypeName ??
                          intl.formatMessage(extraMessages.thisType)),
                    variableNames: intl.formatList(conflict.variableNames),
                  })}
                </AlertTitle>
                <AlertDescription>
                  {formatConstraintConflictReason(conflict, intl)}
                </AlertDescription>
              </Alert>
            ))}
          </div>
          <Button color="primary" onClick={() => window.close()}>
            {intl.formatMessage(messages.closeTab)}
          </Button>
        </div>
      );
    }
    if (!interviewPayload && failure?.kind === 'processing') {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
          <Heading level="h1" margin="none" className="text-2xl font-semibold">
            {intl.formatMessage(messages.couldnTBuildThePreview)}
          </Heading>
          <Paragraph margin="none">
            {intl.formatMessage(
              messages.somethingWentWrongPreparingThisProtocol,
              { appName },
            )}
          </Paragraph>
          <div className="flex gap-3">
            <Button color="primary" onClick={restartPreview}>
              {intl.formatMessage(commonMessages.retry)}
            </Button>
            <Button color="default" onClick={() => window.close()}>
              {intl.formatMessage(messages.closeTab)}
            </Button>
          </div>
        </div>
      );
    }
    if (!interviewPayload) {
      return (
        <div className="flex h-full w-full items-center justify-center">
          <Paragraph>{intl.formatMessage(messages.loadingPreview)}</Paragraph>
        </div>
      );
    }
    return (
      <div className="h-full">
        <Shell
          requestedLocales={browserLanguages}
          payload={interviewPayload}
          onSync={handleSync}
          onFinish={handleFinish}
          finishConfirmationDescription={<PreviewFinishConfirmation />}
          completedActions={completedActions}
          onRequestAsset={assetUrl ?? readBlobUrl}
          currentStep={currentStep}
          onStepChange={setCurrentStep}
          flags={{
            // These tools write the whole state to the log, with the API keys.
            isDevelopment:
              readApiKeys === undefined && (import.meta.env?.DEV ?? false),
          }}
          initialStageOverrideIndex={initialStageOverrideIndex ?? undefined}
          allowStageNavigation
          disableAnalytics
          analytics={{
            installationId: 'protocol-preview',
            hostApp: 'protocol-preview',
          }}
        />
      </div>
    );
  };
  return renderPage({ content: drawContent(), restart: restartPreview });
}
