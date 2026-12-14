import type { SessionFinish, SessionSnapshot } from '@codaco/interview';

import type { ProtocolPayload } from './prepareProtocol';
import {
  isPreviewPayload,
  PREVIEW_READY,
  type PreviewOptions,
} from './preview';
import type { RecordRow } from './redcap/dictionary';

/**
 * An unfinished interview: the session and the step to resume at. The module
 * stores it in the record's network file (nc_network).
 */
export type Progress = {
  version: 2;
  protocolHash: string;
  step: number;
  snapshot: SessionSnapshot;
};

/** Which page is writing, and what it has seen (see progressSync.ts). */
export type WriterState = {
  /** The server revision this page last saw. */
  revision: number;
  /** A random ID for this page load. */
  writer: string;
  /** This page's change number. */
  seq: number;
};

export type LoadedProgress = {
  status: string;
  progress: Progress | null;
  revision: number;
  writer: string | null;
  seq: number;
  /** Key for the encrypted write-ahead copy in this browser (absent: none). */
  journalKey?: string;
  /**
   * The ID of the record's interview session, which a new session takes.
   * A record that is deleted and created again gets a new one, so a copy in
   * the browser for the deleted record is never recovered into it. Empty
   * when the server could not store one.
   */
  sessionId?: string;
  /** Longitudinal projects only: this wave, and the latest earlier finished one. */
  wave?: WaveInfo | null;
  /**
   * A finished interview (status 2): when it finished (ISO 8601) and the
   * finish stage that ended it, as the record has them.
   */
  finished?: { finishTime: string | null; stageId: string | null } | null;
};

/** A wave of a longitudinal study: a REDCap event where the interview runs. */
export type WaveInfo = {
  /** Position among the arm's events that run the interview (1 for the first). */
  wave: number;
  eventId: number;
  eventName: string;
  label: string;
  previous: {
    wave: number;
    eventId: number;
    eventName: string;
    label: string;
  } | null;
};

/**
 * A save point: the whole interview, written into the record as the finish
 * writes it (the session, and the storage design's rows).
 */
export type SaveRequest = WriterState & {
  progress: Progress;
  rows: RecordRow[];
  warnings: string[];
  protocolLabel: string;
  unloading: boolean;
};
export type SaveResult =
  | { conflict: true; revision: number }
  | { conflict?: false; revision: number; ignored?: boolean };

export type FinishRequest = WriterState & {
  sessionId: string;
  step: number;
  protocolHash: string;
  finish: SessionFinish;
  snapshot: SessionSnapshot;
  rows: RecordRow[];
  counts: Record<string, number>;
  warnings: string[];
  protocolLabel: string;
};
export type FinishResult =
  | { conflict: true; revision: number }
  | { conflict?: false; ok: true };

/**
 * The bundle's only view of its host. In REDCap the module's PHP injects it
 * on the parent page (survey page or data entry form) as
 * `window.NC_REDCAP_HOST`, wrapping the External Module framework's ajax
 * endpoint, so every request carries REDCap's trusted context
 * (project, record, survey hash or signed-in user).
 */
export type HostAdapter = {
  mode: 'survey' | 'data-entry' | 'standalone' | 'preview';
  record: string;
  recordIdField: string;
  hostInstrument: string;
  /**
   * The protocol: in REDCap, protocol.json and an address for each resource
   * (`payload`); standalone, a whole .netcanvas file (`bytes`).
   */
  loadProtocol(): Promise<{
    name: string;
    id: string;
    bytes?: Uint8Array;
    payload?: ProtocolPayload;
    preview?: PreviewOptions;
  }>;
  loadProgress(): Promise<LoadedProgress>;
  /**
   * Longitudinal: the record's fields on the previous wave's `nc_`
   * instruments (REDCap's flat export rows), for the previous-wave roster.
   */
  loadPreviousWave?(): Promise<{
    wave: WaveInfo | null;
    rows: Record<string, string>[];
  }>;
  saveProgress(request: SaveRequest): Promise<SaveResult>;
  finish(request: FinishRequest): Promise<FinishResult>;
  /** Survey mode: hand control back to REDCap (submit the survey page). */
  afterFinish?(): void;
  /** Survey mode with Save & Return Later: REDCap's own "save and return" submit. */
  saveAndReturn?(): void;
  /** Save & Return Later gives the participant a return code (REDCap's default). */
  returnCode?: boolean;
  /** REDCap has the participant's email address, so it emails the link itself. */
  emailKnown?: boolean;
  /** Data entry mode: leave the interview and show the REDCap form again. */
  close?(): void;
  /** Timings the host wants to report (ms since navigation start). */
  mark?(name: string): void;
};

declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- global augmentation needs an interface
  interface Window {
    NC_REDCAP_HOST?: HostAdapter;
    NC_STANDALONE?: { finished?: FinishRequest; saves: number };
  }
}

function standaloneAdapter(): HostAdapter {
  const params = new URLSearchParams(window.location.search);
  const protocolUrl = params.get('protocol');
  if (!protocolUrl) throw new Error('No host adapter and no ?protocol= URL');
  const record = params.get('record') ?? 'standalone-1';
  const key = `nc-standalone:${record}`;
  const state: { saves: number; finished?: FinishRequest } = { saves: 0 };
  window.NC_STANDALONE = state;
  let revision = 0;
  return {
    mode: 'standalone',
    record,
    recordIdField: 'record_id',
    hostInstrument: 'interview',
    async loadProtocol() {
      const res = await fetch(protocolUrl);
      if (!res.ok) throw new Error(`${protocolUrl}: ${res.status}`);
      return {
        bytes: new Uint8Array(await res.arrayBuffer()),
        name: decodeURIComponent(
          protocolUrl.split('/').pop() ?? 'protocol',
        ).replace(/\.netcanvas$/i, ''),
        id: `standalone:${protocolUrl}`,
      };
    },
    async loadProgress() {
      const raw = localStorage.getItem(key);
      const progress: unknown = raw ? JSON.parse(raw) : null;
      const valid =
        typeof progress === 'object' &&
        progress !== null &&
        'snapshot' in progress;
      return {
        status: valid ? '1' : '0',
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- standalone test adapter only
        progress: valid ? (progress as Progress) : null,
        revision,
        writer: null,
        seq: 0,
      };
    },
    async saveProgress(request) {
      localStorage.setItem(key, JSON.stringify(request.progress));
      state.saves += 1;
      revision += 1;
      return { revision };
    },
    async finish(request) {
      state.finished = request;
      return { ok: true };
    },
  };
}

const PREVIEW_WAIT_MS = 30_000;

function previewAdapter(): HostAdapter {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- lib.dom types window.opener as any
  const opener = window.opener as Window | null;
  return {
    mode: 'preview',
    record: 'preview',
    recordIdField: 'record_id',
    hostInstrument: 'interview',
    loadProtocol: () =>
      new Promise((resolve, reject) => {
        if (!opener) {
          reject(
            new Error(
              'this preview has ended. Open it again from the protocol editor.',
            ),
          );
          return;
        }
        const cleanup = () => {
          clearTimeout(timer);
          window.removeEventListener('message', onMessage);
        };
        const onMessage = (event: MessageEvent) => {
          if (event.source !== opener) return;
          if (event.origin !== window.location.origin) return;
          if (!isPreviewPayload(event.data)) return;
          cleanup();
          const { payload, options } = event.data;
          document.title = `Preview of ${payload.name}`;
          resolve({
            name: payload.name,
            id: payload.id,
            payload,
            preview: options,
          });
        };
        const timer = setTimeout(() => {
          cleanup();
          reject(
            new Error(
              'the protocol editor did not send the protocol. Close this tab and open the preview again from the protocol editor.',
            ),
          );
        }, PREVIEW_WAIT_MS);
        window.addEventListener('message', onMessage);
        opener.postMessage({ type: PREVIEW_READY }, window.location.origin);
      }),
    loadProgress: () =>
      Promise.resolve({
        status: '0',
        progress: null,
        revision: 0,
        writer: null,
        seq: 0,
      }),
    saveProgress: () => Promise.resolve({ revision: 0 }),
    finish: () => Promise.resolve({ ok: true }),
  };
}

export function getAdapter(): HostAdapter {
  if (new URLSearchParams(window.location.search).has('preview'))
    return previewAdapter();
  if (window.NC_REDCAP_HOST) return window.NC_REDCAP_HOST;
  try {
    if (window.parent !== window && window.parent.NC_REDCAP_HOST)
      return window.parent.NC_REDCAP_HOST;
  } catch {
    // cross-origin parent: fall through
  }
  return standaloneAdapter();
}
