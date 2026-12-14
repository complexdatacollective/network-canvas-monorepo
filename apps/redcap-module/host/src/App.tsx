import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type CompletedAction,
  type FinishHandler,
  type InterviewPayload,
  type SessionSnapshot,
  Shell,
  type StepChangeHandler,
  type SyncHandler,
} from '@codaco/interview';
import {
  type AssetUrlOwner,
  createAssetUrlOwner,
  createInitialNetwork,
  currentProtocolToPayload,
} from '@codaco/interview/contract';
import { getLocaleMetadata } from '@codaco/protocol-validation';

import {
  getAdapter,
  type HostAdapter,
  type Progress,
  type WaveInfo,
} from './adapter';
import { openJournal } from './journal';
import { prepareProtocol, preparePayload } from './prepareProtocol';
import { exampleNetwork, withoutSkipLogic } from './previewSession';
import {
  chooseCopy,
  completedState,
  type JournalDecision,
  ProgressSync,
  SavePoints,
} from './progressSync';
import { buildPlan, type RedcapPlan } from './redcap/perTypeInstruments';
import {
  isPreviousWaveAsset,
  perTypePreviousWaveRosters,
  previousWaveRosterFor,
} from './redcap/previousWave';
import { type RebuiltNetwork, rowsToNetwork } from './redcap/rowsToNetwork';
import { storageDesign } from './redcap/selectedDesign';
import type { MappableProtocol, StableNames } from './redcap/storageDesign';

declare const __INTERVIEW_VERSION__: string;

type Loaded = {
  payload: InterviewPayload;
  assets: ReadonlyMap<string, Blob | string>;
  /** In REDCap: each resource's signed address on REDCap's server, by resource id. */
  assetUrls: Readonly<Record<string, string>> | undefined;
  mappable: MappableProtocol;
  /** REDCap name parts fixed by the protocol editor, if it published this file. */
  names: StableNames | undefined;
  step: number;
  initialStage: number | undefined;
  protocolLabel: string;
  sync: ProgressSync;
  decision: JournalDecision;
  /** Longitudinal: this wave, and the previous wave's network from its record fields. */
  wave: WaveInfo | null;
  previous: RebuiltNetwork | null;
  plan: RedcapPlan | null;
};

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- global augmentation needs an interface
  interface Window {
    /** Test hooks: the page's save state, the resume decision, and a save. */
    NC_SYNC?: ProgressSync;
    NC_RESUME?: { decision: string; runtimeVersion: string };
    /** Saves the interview into the record now, as at a save point. */
    NC_SAVE_NOW?: () => Promise<void>;
  }
}

/**
 * What the interview's exit action does inside REDCap, in the protocol's
 * interface text (English only; another language keeps Network Canvas's own
 * wording, and wording that the protocol sets itself is kept). It is added
 * after the protocol's hash is computed, so a resumed interview still matches.
 * - Survey with Save & Return Later: the action submits REDCap's own "Save &
 *   Return Later", and REDCap's next page shows how to return: the return
 *   code, which the participant must keep (unless the survey lets
 *   respondents return without one), and the link, which REDCap emails when
 *   it knows the participant's address and otherwise offers to email.
 * - Data entry form: the action opens the REDCap record again.
 */
function withExitWording<
  P extends {
    interfaceText?: unknown;
    localization: { locales: readonly string[] };
  },
>(protocol: P, adapter: HostAdapter): P {
  const wording =
    adapter.mode === 'data-entry'
      ? {
          exitInterviewDescription:
            'Your answers so far will be saved, and the REDCap record will open again. You can continue the interview later from the record.',
        }
      : adapter.saveAndReturn
        ? {
            exitInterview: 'Save and return later',
            exitInterviewDescription: !adapter.returnCode
              ? 'Your answers so far will be saved. The next page explains how to return to the interview and continue it later.'
              : adapter.emailKnown
                ? 'Your answers so far will be saved. The next page shows a return code. Write it down or keep it somewhere safe, because you will need it to continue the interview. A link to the interview will also be emailed to you.'
                : 'Your answers so far will be saved. The next page shows a return code. Write it down or keep it somewhere safe, because you will need it to continue the interview. On that page, you can also ask for a link to the interview to be emailed to you.',
          }
        : null;
  if (!wording) return protocol;
  const current: Record<string, unknown> =
    typeof protocol.interfaceText === 'object' &&
    protocol.interfaceText !== null
      ? { ...protocol.interfaceText }
      : {};
  const navigation: Record<string, unknown> =
    typeof current.navigation === 'object' && current.navigation !== null
      ? { ...current.navigation }
      : {};
  for (const [key, text] of Object.entries(wording)) {
    // Every English locale that the protocol declares (en, en-US, …).
    const english = protocol.localization.locales.filter((l) =>
      /^en(-|$)/i.test(l),
    );
    if (english.length)
      navigation[key] ??= Object.fromEntries(english.map((l) => [l, text]));
  }
  return { ...protocol, interfaceText: { ...current, navigation } };
}

async function load(adapter: HostAdapter): Promise<Loaded> {
  const [{ bytes, payload, name, id, preview }, server] = await Promise.all([
    adapter.loadProtocol(),
    adapter.loadProgress(),
  ]);
  adapter.mark?.('protocol-fetched');
  // In REDCap only protocol.json arrives here; each resource is fetched from
  // its own address when a stage shows it (and the browser caches it).
  const {
    protocol: validated,
    assets,
    names,
    assetUrls,
  } = payload
    ? await preparePayload(payload)
    : await prepareProtocol(bytes ?? new Uint8Array(), name);
  // A stable id and import time: the same stored protocol is the same protocol
  // on every page load, so a resumed session points at it.
  // The hash is the stored protocol's: a stage of each node type that
  // shares a previous-wave roster asks for a copy of its own, which only the
  // runtime sees.
  const protocol = perTypePreviousWaveRosters(
    currentProtocolToPayload(
      preview && !preview.respectSkipLogic
        ? withoutSkipLogic(validated)
        : validated,
      {
        id,
        importedAt: '2026-01-01T00:00:00.000Z',
      },
    ),
  );
  const mappable: MappableProtocol = { ...validated, name };

  // Longitudinal: the previous wave's network, rebuilt from the record's
  // fields in that event (the export page's code), for the roster of the
  // people named then and for the participant's own ID.
  const wave = server.wave ?? null;
  let previous: RebuiltNetwork | null = null;
  let plan: RedcapPlan | null = null;
  if (wave) {
    plan = buildPlan(mappable, {
      hostInstrument: adapter.hostInstrument,
      names,
    });
    if (wave.previous && adapter.loadPreviousWave) {
      const res = await adapter.loadPreviousWave();
      previous = rowsToNetwork(plan, res.rows, adapter.record).network;
    }
  }
  const localeOptions = protocol.localization.locales.map((l) =>
    getLocaleMetadata(l),
  );

  const journal = server.journalKey
    ? await openJournal(server.journalKey)
    : null;
  const decision = chooseCopy(
    server,
    journal ? await journal.read() : null,
    protocol.hash,
  );
  if (decision.use === 'server' && decision.reason !== 'no-local-copy')
    journal?.clear();
  const protocolLabel = `${name} (${protocol.hash.slice(0, 12)})`;
  // A save point writes the same rows as the finish.
  const sync = new ProgressSync(adapter, journal, server.revision, {
    protocolLabel,
    rowsFor: (snapshot) =>
      storageDesign.records(mappable, snapshot.network, {
        hostInstrument: adapter.hostInstrument,
        recordIdField: adapter.recordIdField,
        record: adapter.record,
        names,
      }),
  });

  let session: SessionSnapshot;
  let step = preview?.startStep ?? 0;
  const resumeFrom =
    decision.use === 'journal' ? decision.entry.progress : server.progress;
  if (resumeFrom && resumeFrom.protocolHash === protocol.hash) {
    session = resumeFrom.snapshot;
    step = resumeFrom.step;
  } else {
    // Stored progress for another version of the protocol is ignored: the
    // interview starts again (an open product question).
    const now = new Date().toISOString();
    session = {
      // The session that the record names (see LoadedProgress.sessionId):
      // the server accepts saves only for it. An interview that starts again
      // (its saved progress is for another version of the protocol) keeps
      // the record's session ID.
      id: server.sessionId || crypto.randomUUID(),
      startTime: now,
      finishTime: null,
      exportTime: null,
      lastUpdated: now,
      network: createInitialNetwork(),
    };
    if (wave) {
      // Longitudinal: the participant keeps the ego ID of the previous wave,
      // and an ego variable named `wave` (if the protocol has one) is the
      // wave's number, for skip logic.
      const waveVariable = Object.entries(
        validated.codebook.ego?.variables ?? {},
      ).find(([, v]) => v.name === 'wave')?.[0];
      session.network = {
        ...session.network,
        ego: {
          ...session.network.ego,
          ...(previous?.ego._uid ? { _uid: previous.ego._uid } : {}),
          attributes: {
            ...session.network.ego.attributes,
            ...(waveVariable ? { [waveVariable]: wave.wave } : {}),
          },
        },
      };
    }
    if (preview?.exampleData)
      session = {
        ...session,
        ...(await exampleNetwork(validated, assetUrls ?? {}, step)),
      };
  }
  const completed = completedState(session, server);
  adapter.mark?.('protocol-ready');
  return {
    payload: {
      protocol: withExitWording(protocol, adapter),
      session: {
        ...completed.session,
        finishStageId: completed.finishStageId,
        localeOptions,
      },
    },
    assets: new Map(assets.map(({ id: assetId, data }) => [assetId, data])),
    assetUrls,
    mappable,
    names,
    step,
    initialStage: preview?.respectSkipLogic ? preview.startStep : undefined,
    protocolLabel,
    sync,
    decision,
    wave,
    previous,
    plan,
  };
}

export default function App() {
  const [adapter] = useState(() => getAdapter());
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [step, setStep] = useState(0);
  const stepRef = useRef(0);
  const snapshotRef = useRef<SessionSnapshot | null>(null);
  const ownerRef = useRef<AssetUrlOwner | null>(null);
  const loadedRef = useRef<Loaded | null>(null);
  const pointsRef = useRef<SavePoints | null>(null);

  useEffect(() => {
    const start = async () => {
      try {
        const l = await load(adapter);
        loadedRef.current = l;
        snapshotRef.current = l.payload.session;
        stepRef.current = l.step;
        l.sync.onConflict = () => setConflict(true);
        const hash = l.payload.protocol.hash;
        const progressOf = (
          snapshot: SessionSnapshot,
          at: number,
        ): Progress => ({ version: 2, protocolHash: hash, step: at, snapshot });
        // Changes that this browser kept but REDCap never received are not
        // in the record yet.
        const points = new SavePoints(
          l.sync,
          progressOf,
          { snapshot: l.payload.session, step: l.step },
          { savedInRecord: l.decision.use === 'server' },
        );
        pointsRef.current = points;
        window.NC_SYNC = l.sync;
        window.NC_SAVE_NOW = () => points.save(false);
        window.NC_RESUME = {
          decision: `${l.decision.use}:${l.decision.reason}`,
          runtimeVersion: __INTERVIEW_VERSION__,
        };
        setStep(l.step);
        setLoaded(l);
        if (l.decision.use === 'journal') {
          // Changes this browser kept but the record does not have: save
          // them now, before anything else can happen.
          l.sync.record(progressOf(l.payload.session, l.step));
          await points.save(false);
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    void start();
  }, [adapter]);

  // Every change goes to the write-ahead copy at once; the record is written
  // at the save points (SavePoints in progressSync.ts).
  const onSync = useCallback<SyncHandler>(async (_id, snapshot, options) => {
    snapshotRef.current = snapshot;
    await pointsRef.current?.change(snapshot, options);
  }, []);

  // The page is hidden or closed: save now, with keepalive (host.js). The
  // interview's own flush at this moment writes only a changed session, so
  // a change of stage alone would otherwise wait for the idle save.
  useEffect(() => {
    const saveNow = () => {
      void pointsRef.current?.save(true).catch(() => {});
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') saveNow();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', saveNow);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', saveNow);
    };
  }, []);

  // The step is not part of the session, but is needed to resume where the
  // participant was.
  const onStepChange = useCallback<StepChangeHandler>((next) => {
    stepRef.current = next;
    setStep(next);
    pointsRef.current?.stepChanged(next);
  }, []);

  const onRequestAsset = useCallback(async (assetId: string) => {
    // Longitudinal: the previous-wave roster is made here for this record,
    // in place of the placeholder file in the protocol.
    const l = loadedRef.current;
    const asset = l?.payload.protocol.assets.find((a) => a.assetId === assetId);
    if (l && asset && 'source' in asset && isPreviousWaveAsset(asset)) {
      const roster = previousWaveRosterFor(
        l.payload.protocol.stages,
        assetId,
        l.plan,
        l.previous,
      );
      return URL.createObjectURL(
        new Blob([JSON.stringify(roster)], { type: 'application/json' }),
      );
    }
    const url = loadedRef.current?.assetUrls?.[assetId];
    if (url) return url;
    ownerRef.current ??= createAssetUrlOwner();
    return ownerRef.current.resolve({
      key: assetId,
      scope: 'redcap',
      read: async () => {
        const data = loadedRef.current?.assets.get(assetId);
        if (data === undefined)
          throw new Error(`Asset ${assetId} is not part of this protocol`);
        return data;
      },
    });
  }, []);

  const onFinish = useCallback<FinishHandler>(
    async (_id, finish) => {
      const l = loadedRef.current;
      const snapshot = snapshotRef.current;
      if (!l || !snapshot) throw new Error('Nothing to save');
      if (l.sync.conflict)
        throw new Error('This interview was saved from another window.');
      pointsRef.current?.stop();
      const { rows, counts, warnings } = storageDesign.records(
        l.mappable,
        snapshot.network,
        {
          hostInstrument: adapter.hostInstrument,
          recordIdField: adapter.recordIdField,
          record: adapter.record,
          names: l.names,
        },
      );
      const res = await adapter.finish({
        ...l.sync.state(),
        sessionId: snapshot.id,
        step: stepRef.current,
        protocolHash: l.payload.protocol.hash,
        finish,
        // The interview leaves the finish time to the host: it is kept in
        // the session, from which a finished interview opens completed.
        snapshot: {
          ...snapshot,
          finishTime: snapshot.finishTime ?? new Date().toISOString(),
        },
        rows,
        counts,
        warnings,
        protocolLabel: l.protocolLabel,
      });
      if (res.conflict) {
        l.sync.markConflict(res.revision);
        throw new Error('This interview was saved from another window.');
      }
      l.sync.journal?.clear();
      if (adapter.mode === 'survey')
        setTimeout(() => adapter.afterFinish?.(), 0);
    },
    [adapter],
  );

  // Co-produced: back to the form. Survey with Save & Return Later: REDCap's
  // own save-and-return submit. A survey without it has no exit.
  // The interview has written a changed session before it calls this; the
  // step alone may still be unsaved.
  const onExit = useMemo(() => {
    const leave =
      adapter.mode === 'data-entry'
        ? () => adapter.close?.()
        : 'saveAndReturn' in adapter &&
            typeof adapter.saveAndReturn === 'function'
          ? () => adapter.saveAndReturn?.()
          : undefined;
    if (!leave) return undefined;
    return () => {
      void (pointsRef.current?.save(false) ?? Promise.resolve())
        .catch(() => {})
        .then(leave);
    };
  }, [adapter]);

  const completedActions = useMemo<readonly CompletedAction[] | undefined>(
    () =>
      adapter.mode === 'preview'
        ? [
            {
              label: 'Start the preview again',
              onAction: () => window.location.reload(),
            },
          ]
        : adapter.close
          ? [
              {
                label: 'Return to the REDCap record',
                onAction: () => adapter.close?.(),
              },
            ]
          : undefined,
    [adapter],
  );

  if (error) {
    return (
      <div
        style={{ padding: 32, fontFamily: 'sans-serif' }}
        data-testid="nc-error"
      >
        The interview could not be loaded: {error}
      </div>
    );
  }
  if (!loaded) {
    return (
      <div
        style={{ padding: 32, fontFamily: 'sans-serif' }}
        data-testid="nc-loading"
      >
        Loading the interview…
      </div>
    );
  }
  const preview = adapter.mode === 'preview';
  const shell = (
    <Shell
      requestedLocales={navigator.languages}
      payload={loaded.payload}
      currentStep={step}
      onStepChange={onStepChange}
      onSync={onSync}
      onFinish={onFinish}
      onRequestAsset={onRequestAsset}
      completedActions={completedActions}
      // The interview's own exit button saves and leaves.
      // The Shell writes every pending change before calling it. Co-produced:
      // back to the form. Survey with Save & Return Later: REDCap's own
      // save-and-return submit, which shows the return code.
      onExit={onExit}
      allowUserScaling
      allowStageNavigation={preview}
      initialStageOverrideIndex={loaded.initialStage}
      disableAnalytics
      analytics={{
        installationId: 'redcap-prototype',
        hostApp: 'redcap-external-module',
        appName: 'REDCap',
      }}
    />
  );
  if (preview) {
    return (
      <div className="flex h-dvh flex-col">
        <header className="border-outline bg-surface text-surface-contrast shrink-0 border-b px-4 py-2">
          <p className="m-0 text-sm font-semibold">
            Preview of the protocol in the editor. Nothing that you enter here
            is saved.
          </p>
        </header>
        <div className="min-h-0 flex-1">{shell}</div>
      </div>
    );
  }
  return (
    <div className="h-dvh">
      {shell}
      {/* The interview's own dialog component, in the interview's theme. It
          cannot be dismissed: this window may no longer save, so the only
          way on is to reload. */}
      {conflict && (
        <ThemedRegion
          theme="interview"
          className="fixed inset-0"
          data-testid="nc-conflict"
        >
          <Dialog
            open
            dismissible={false}
            accent="warning"
            title="This interview was saved somewhere else"
            description="Since you opened the interview here, it has been saved from another window or device. To keep those answers, changes that you make in this window are no longer saved."
            footer={
              <Button
                color="primary"
                autoFocus
                onClick={() => window.top?.location.reload()}
              >
                Reload the page
              </Button>
            }
          >
            <Paragraph>
              Reload the page to continue from the latest saved answers.
            </Paragraph>
          </Dialog>
        </ThemedRegion>
      )}
    </div>
  );
}
