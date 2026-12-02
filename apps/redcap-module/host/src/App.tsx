import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type CompletedAction,
  createDebouncedSyncHandler,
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
import { chooseCopy, type JournalDecision, ProgressSync } from './progressSync';
import { buildPlan, type RedcapPlan } from './redcap/perTypeInstruments';
import {
  isPreviousWaveAsset,
  previousWaveRoster,
  rosterNodeTypes,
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
  /** REDCap name parts fixed by Architect in REDCap, if it published this file. */
  names: StableNames | undefined;
  step: number;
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
    /** Test hooks: the page's save state and the resume decision. */
    NC_SYNC?: ProgressSync;
    NC_RESUME?: { decision: string; runtimeVersion: string };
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
  const [{ bytes, payload, name, id }, server] = await Promise.all([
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
  const protocol = currentProtocolToPayload(validated, {
    id,
    importedAt: '2026-01-01T00:00:00.000Z',
  });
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
  const sync = new ProgressSync(adapter, journal, server.revision);

  let session: SessionSnapshot;
  let step = 0;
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
      id: crypto.randomUUID(),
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
  }
  adapter.mark?.('protocol-ready');
  return {
    payload: {
      protocol: withExitWording(protocol, adapter),
      session: { ...session, localeOptions },
    },
    assets: new Map(assets.map(({ id: assetId, data }) => [assetId, data])),
    assetUrls,
    mappable,
    names,
    step,
    protocolLabel: `${name} (${protocol.hash.slice(0, 12)})`,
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

  const progressNow = useCallback(
    (snapshot: SessionSnapshot): Progress | null => {
      const l = loadedRef.current;
      if (!l) return null;
      return {
        version: 2,
        protocolHash: l.payload.protocol.hash,
        step: stepRef.current,
        snapshot,
      };
    },
    [],
  );

  useEffect(() => {
    const start = async () => {
      try {
        const l = await load(adapter);
        loadedRef.current = l;
        snapshotRef.current = l.payload.session;
        stepRef.current = l.step;
        l.sync.onConflict = () => setConflict(true);
        window.NC_SYNC = l.sync;
        window.NC_RESUME = {
          decision: `${l.decision.use}:${l.decision.reason}`,
          runtimeVersion: __INTERVIEW_VERSION__,
        };
        setStep(l.step);
        setLoaded(l);
        if (l.decision.use === 'journal') {
          // Changes this browser kept but the server never confirmed: save
          // them now, before anything else can happen.
          const progress = progressNow(l.payload.session);
          if (progress) {
            l.sync.record(progress);
            await l.sync.send(progress, false);
          }
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e));
      }
    };
    void start();
  }, [adapter, progressNow]);

  // One rate-limited writer for both kinds of change: a session change
  // (onSync) and a step change, which is not part of the session but is
  // needed to resume where the participant was.
  const write = useMemo(
    () =>
      createDebouncedSyncHandler(
        async (_id, snapshot, { unloading }) => {
          const l = loadedRef.current;
          const progress = progressNow(snapshot);
          if (!l || !progress) return;
          await l.sync.send(progress, unloading);
        },
        { waitMs: 1500 },
      ),
    [progressNow],
  );

  const onSync = useCallback<SyncHandler>(
    (id, snapshot, options) => {
      snapshotRef.current = snapshot;
      const progress = progressNow(snapshot);
      // Every change goes to the write-ahead copy at once; the server write
      // is rate-limited.
      if (progress && !options.unloading)
        loadedRef.current?.sync.record(progress);
      return write(id, snapshot, options);
    },
    [write, progressNow],
  );

  const onStepChange = useCallback<StepChangeHandler>(
    (next) => {
      stepRef.current = next;
      setStep(next);
      const snapshot = snapshotRef.current;
      if (!snapshot) return;
      const progress = progressNow(snapshot);
      if (progress) loadedRef.current?.sync.record(progress);
      void write(snapshot.id, snapshot, { immediate: false, unloading: false });
    },
    [write, progressNow],
  );

  const onRequestAsset = useCallback(async (assetId: string) => {
    // Longitudinal: the previous-wave roster is made here for this record,
    // in place of the placeholder file in the protocol.
    const l = loadedRef.current;
    const asset = l?.payload.protocol.assets.find((a) => a.assetId === assetId);
    if (l && asset && 'source' in asset && isPreviousWaveAsset(asset)) {
      const [typeId] = rosterNodeTypes(l.payload.protocol.stages, assetId);
      const roster =
        typeId && l.plan
          ? previousWaveRoster(l.plan, l.previous, typeId)
          : { nodes: [] };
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
        finish,
        snapshot,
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
  const onExit = useMemo(() => {
    if (adapter.mode === 'data-entry') return () => adapter.close?.();
    if (
      'saveAndReturn' in adapter &&
      typeof adapter.saveAndReturn === 'function'
    )
      return () => adapter.saveAndReturn?.();
    return undefined;
  }, [adapter]);

  const completedActions = useMemo<readonly CompletedAction[] | undefined>(
    () =>
      adapter.close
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
  return (
    <div className="h-dvh">
      <Shell
        requestedLocales={navigator.languages}
        payload={loaded.payload}
        currentStep={step}
        onStepChange={onStepChange}
        onSync={onSync}
        onFinish={onFinish}
        onRequestAsset={onRequestAsset}
        completedActions={completedActions}
        // The interview's own "Exit interview" (settings menu) saves and leaves.
        // The Shell writes every pending change before calling it. Co-produced:
        // back to the form. Survey with Save & Return Later: REDCap's own
        // save-and-return submit, which shows the return code.
        onExit={onExit}
        allowUserScaling
        disableAnalytics
        analytics={{
          installationId: 'redcap-prototype',
          hostApp: 'redcap-external-module',
          appName: 'REDCap',
        }}
      />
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
