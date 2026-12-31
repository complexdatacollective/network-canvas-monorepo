import { DownloadRefusedError } from '@codaco/protocol-builder-core/download/bundleProtocol';
import { findDownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
/*
 * Autosave to REDCap, REDCap's fields and publishing. What happens is shown
 * in Architect's own toolbar (redcap/*.tsx), which reads the state below
 * through `subscribe` / `getSyncState`.
 *
 * Every protocol commit Architect accepts (protocolCommitAccepted, the action
 * its own library listener persists) is also sent to the module, with the
 * module's data dictionary rows generated from it by the SAME code as the
 * interview (moduleDictionary + the selected storage design). The module
 * stores both and brings REDCap's fields in line as far as the project's
 * status allows (ArchitectTrait.php). Publishing happens on the server, from
 * the saved copy; in development, every save is published at once.
 */
import type {
  CurrentProtocol,
  ExtractedAsset,
} from '@codaco/protocol-validation';
import { protocolLibraryListenerMiddleware } from '~/ducks/middleware/protocolLibraryListener';
import { protocolCommitAccepted } from '~/ducks/protocolCommit';
import { saveProtocolAssets, subscribeToAssetStore } from '~/utils/assetUtils';
import { putStoredProtocol } from '~/utils/protocolLibrary';

import { moduleDictionary } from '../../host/src/redcap/dictionaryMerge.ts';
import { storageDesign } from '../../host/src/redcap/selectedDesign.ts';
import {
  assetSignature,
  type ResourceLink,
  type UploadTarget,
  uploadResources,
} from './assets';
import { call, parentHost } from './host';
import {
  fixNames,
  type Names,
  needsNames,
  normaliseNames,
  recordFieldNames,
} from './names';

type FieldChange = { field: string; columns: string[] };
export type SyncInfo = {
  at: string;
  /** manual: Architect may not write into drafts (system setting). */
  outcome: 'applied' | 'drafted' | 'held' | 'refused' | 'manual' | 'error';
  /** drafted by the researcher's own upload (manual mode). */
  byResearcher?: boolean;
  rightsSet?: string[];
  ms?: number;
  added?: string[];
  changed?: FieldChange[];
  removed?: string[];
  error?: string;
  repeatingSet?: string[];
  projectStatus: number;
  draftMode: number;
};
export type Published = {
  version: number;
  revision: number;
  at: string;
  by: string;
  file: string;
  auto: boolean;
};
export type Status = {
  projectStatus: number;
  draftMode: number;
  revision: number;
  saved: { at: string; by: string; revision: number } | null;
  pending: boolean;
  sync: SyncInfo | null;
  fieldProblems: string[];
  repeatingMissing: string[];
  hostInstrument: string;
  published: Published | null;
  canPublish: boolean;
  publishBlocked: string | null;
  upToDate: boolean;
  /** The interview's instrument is the project's first instrument. */
  hostFirst: boolean;
  firstInstrument: string | null;
  /** The administrators let Architect write into Draft Mode drafts. */
  draftWrites: boolean;
  publishError: { revision: number; error: string } | null;
};
export type LoadResponse = {
  names: Names | null;
  revision: number;
  protocol: string | null;
  /** The largest request that the server accepts, in bytes (PHP post_max_size). */
  maxRequestBytes: number | null;
  /**
   * No working copy yet: the project's interview protocol (protocol.json as
   * text, and its resources) to start from.
   */
  startFrom: {
    name: string;
    protocol: string;
    names: Names | null;
    resources: Record<string, ResourceLink>;
  } | null;
  /** The working copy's resources, each stored once in REDCap (ResourceTrait.php). */
  resources: Record<string, ResourceLink>;
  /** Where Architect uploads a resource file that REDCap does not have. */
  upload: UploadTarget;
  /** The published protocol as a .netcanvas file, put together by the server. */
  netcanvasUrl?: string;
  hostInstrument: string;
  status: Status;
  /** The project's own fields (live and draft), not the module's. */
  projectFields?: string[];
};
type SaveResponse =
  | { conflict: true; revision: number }
  | {
      ok: true;
      revision: number;
      sync: SyncInfo | null;
      status: Status;
      saveMs: number;
      publishMs: number | null;
      ms: number;
    };

const local = {
  id: '',
  revision: 0,
  host: 'network_canvas',
  status: null as Status | null,
  lastSent: '',
  assetSig: '',
  /**
   * A resource's stored bytes changed without a change to the protocol
   * (a missing file supplied under the id that the manifest already lists):
   * no commit is made, so the resources must be checked anyway.
   */
  assetsDirty: false,
  /** Where resource files are uploaded (pages/resource-upload.php). */
  upload: null as UploadTarget | null,
  /** What the current save is uploading ("Uploading video.mp4: 8.0 of 50.0 MB…"). */
  uploadNote: '',
  /** The last save's resource check: files hashed, uploaded, bytes uploaded. */
  lastUpload: null as {
    hashed: number;
    uploaded: number;
    bytes: number;
    ms: number;
  } | null,
  maxRequestBytes: null as number | null,
  /** The last save was too large to send: wait for the next change. */
  tooLarge: false,
  saving: false,
  queued: null as CurrentProtocol | null,
  lastSaved: null as CurrentProtocol | null,
  lastSaveMs: 0,
  lastSyncRoundTripMs: 0 as number | null,
  conflict: false,
  error: '',
  publishing: false,
  publishNote: '',
  /** How long the server took to publish the last save (development). */
  lastPublishMs: null as number | null,
  bootMs: 0,
  names: { variables: {}, types: {} } as Names,
  /** The project's own fields: a new REDCap name must not clash with them. */
  projectFields: new Set<string>(),
  /** Names saved before choice codes were: keep each variable's old codes. */
  legacyCodes: false,
  /** The frame's address before Architect moved it to /protocol. */
  base: '',
};

// Exposed for the end-to-end driver.
window.NC_ARCHITECT_STATE = local;

let timer: ReturnType<typeof setTimeout> | undefined;

/* ------------------------------------------- state for the toolbar (React) */

export type SyncState = Readonly<{
  status: Status | null;
  revision: number;
  saving: boolean;
  queued: boolean;
  error: string;
  conflict: boolean;
  tooLarge: boolean;
  /** What the current save is uploading, if anything. */
  uploadNote: string;
  publishing: boolean;
  publishNote: string;
  lastSaveMs: number;
  lastPublishMs: number | null;
  host: string;
}>;

const listeners = new Set<() => void>();
let snapshot: SyncState | null = null;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSyncState(): SyncState | null {
  return snapshot;
}

/** The saved protocol and its REDCap names (for comparisons and downloads). */
export function getSaved() {
  return {
    protocol: local.lastSaved,
    names: local.names,
    projectFields: local.projectFields,
    host: local.host,
    id: local.id,
  };
}

function render() {
  snapshot = {
    status: local.status,
    revision: local.revision,
    saving: local.saving,
    queued: local.queued !== null,
    error: local.error,
    conflict: local.conflict,
    tooLarge: local.tooLarge,
    uploadNote: local.uploadNote,
    publishing: local.publishing,
    publishNote: local.publishNote,
    lastSaveMs: local.lastSaveMs,
    lastPublishMs: local.lastPublishMs,
    host: local.host,
  };
  for (const listener of listeners) listener();
}

export function startSync({
  id,
  loaded,
  initial,
  isNew,
  bootMs,
  base,
}: {
  id: string;
  loaded: LoadResponse;
  initial: CurrentProtocol;
  isNew: boolean;
  bootMs: number;
  base: string;
}) {
  local.base = base;
  local.id = id;
  local.revision = loaded.revision;
  local.host = loaded.hostInstrument;
  local.status = loaded.status;
  local.bootMs = bootMs;
  local.maxRequestBytes = loaded.maxRequestBytes ?? null;
  local.names = normaliseNames(loaded.names);
  // Names saved before choice codes were, or a protocol file that REDCap's
  // fields were made from before Architect was opened: the existing fields
  // keep the codes that they have.
  local.legacyCodes = loaded.names
    ? !('codes' in loaded.names)
    : Boolean(loaded.startFrom);
  local.projectFields = new Set(loaded.projectFields ?? []);
  local.lastSaved = initial;
  local.lastSent = isNew ? '' : JSON.stringify(initial);
  local.upload = loaded.upload;
  // The resources REDCap has for the working copy are the ones Architect
  // holds: nothing to upload until the set changes or a file is replaced.
  local.assetSig = Object.entries(initial.assetManifest ?? {}).every(
    ([assetId, def]) => def.type === 'apikey' || loaded.resources?.[assetId],
  )
    ? assetSignature(initial)
    : '';
  render();

  protocolLibraryListenerMiddleware.startListening({
    actionCreator: protocolCommitAccepted,
    effect: (action) => {
      if (action.payload.id !== id || !action.payload.persistenceAllowed)
        return;
      queue(action.payload.protocol);
    },
  });
  if (isNew) queue(initial);
  // Names saved before choice codes or field names were: each existing
  // field's codes and name are stored as they are now. REDCap's fields keep
  // them, so this is not a change to the protocol: no revision, no sync and
  // no publication.
  else void storeExistingNames(initial);
  // Architect's resource store publishes every write of a resource's bytes.
  // (Seeding the store at start-up does not publish.)
  subscribeToAssetStore(() => {
    local.assetsDirty = true;
    queue(local.queued ?? local.lastSaved ?? initial);
  });

  setInterval(() => void poll(), 4000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void poll();
    // The window is being hidden or closed: send a waiting change now
    // rather than after the short delay that groups quick changes.
    else if (local.queued && !local.saving) {
      clearTimeout(timer);
      void flush();
    }
  });
}

function queue(protocol: CurrentProtocol) {
  local.queued = protocol;
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), 250);
}

async function flush() {
  if (local.saving || local.conflict || !local.queued) return;
  const protocol = local.queued;
  local.queued = null;
  const json = JSON.stringify(protocol);
  if (json === local.lastSent && !local.assetsDirty) return;
  const assetsDirty = local.assetsDirty;
  local.assetsDirty = false;
  local.saving = true;
  local.error = '';
  render();
  const t = performance.now();
  try {
    // A new variable or type: its REDCap name must not clash with a field
    // that the project has now (the researcher may have added one since).
    if (needsNames(protocol.codebook, local.names)) {
      const res = await call<{ fields: string[] }>('architect-fields');
      local.projectFields = new Set(res.fields);
    }
    fixNames(
      protocol.codebook,
      local.names,
      local.projectFields,
      local.legacyCodes,
    );
    const generated = moduleDictionary(
      storageDesign,
      { ...protocol, name: protocol.name },
      local.host,
      local.names,
      local.projectFields,
    );
    // The name of each new field is kept from now on (StableNames.fields).
    recordFieldNames(local.names, generated.fieldNames);
    // Architect's own check of whether a protocol may be handed to a host
    // (the server publishes only a revision that passes it).
    const refusal = findDownloadRefusal(protocol);
    const payload: Record<string, unknown> = {
      revision: local.revision,
      protocol: json,
      rows: JSON.stringify(generated.rows),
      repeating: JSON.stringify(generated.repeatingForms),
      names: JSON.stringify(local.names),
      labels: JSON.stringify(generated.instrumentLabels ?? {}),
      refusal: refusal ? new DownloadRefusedError(refusal).message : '',
    };
    // The resources: only when the set changed or a file was replaced. Each
    // file REDCap does not have yet is uploaded first (once per content, in
    // pieces under PHP's limits); the save itself carries only their hashes.
    const sig = assetSignature(protocol);
    if ((sig !== local.assetSig || assetsDirty) && local.upload) {
      const tu = performance.now();
      const { map, stats } = await uploadResources(
        protocol,
        local.id,
        local.upload,
        (text) => {
          local.uploadNote = text;
          render();
        },
      );
      local.uploadNote = '';
      local.lastUpload = { ...stats, ms: Math.round(performance.now() - tu) };
      payload.resources = JSON.stringify(map);
    }
    const size = Object.values(payload).reduce<number>(
      (n, v) => n + String(v).length,
      0,
    );
    if (local.maxRequestBytes && size > local.maxRequestBytes * 0.98) {
      local.tooLarge = true;
      throw new Error(tooLargeMessage('save', size));
    }
    local.tooLarge = false;
    const res = await call<SaveResponse>('architect-save', payload);
    if ('conflict' in res) {
      local.conflict = true;
      return;
    }
    local.revision = res.revision;
    local.lastSent = json;
    local.lastSaved = protocol;
    local.assetSig = sig;
    local.status = res.status;
    local.lastSaveMs = Math.round(performance.now() - t);
    local.lastSyncRoundTripMs = res.sync ? local.lastSaveMs : null;
    // In development the server has published this revision already.
    local.lastPublishMs = res.publishMs ?? null;
  } catch (error) {
    local.error = error instanceof Error ? error.message : String(error);
    local.queued ??= protocol;
    if (assetsDirty) local.assetsDirty = true;
  } finally {
    local.saving = false;
    local.uploadNote = '';
    render();
    // A save that is too large fails the same way every time: try again only
    // after the next change (for example, removing a resource).
    if (local.queued && !local.conflict && !local.tooLarge)
      timer = setTimeout(() => void flush(), local.error ? 3000 : 0);
  }
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function tooLargeMessage(what: 'save' | 'publish', bytes: number) {
  const limit = mb(local.maxRequestBytes ?? 0);
  return what === 'save'
    ? `the protocol is too large to save in REDCap. Saving it would send ${mb(bytes)}, and this REDCap server accepts at most ${limit} in one request. Until then, no changes to the protocol are saved.`
    : `the protocol file is too large to publish. Publishing it would send ${mb(bytes)}, and this REDCap server accepts at most ${limit} in one request. Remove or shrink the largest resources.`;
}

/**
 * Publishes the saved protocol: the server builds the .netcanvas file from
 * the saved copy and its stored resources (ArchitectTrait::archPublishNow).
 */
export async function publish() {
  if (local.publishing || local.conflict) return;
  local.publishing = true;
  local.publishNote = '';
  render();
  try {
    // The latest change first: publishing names the revision it publishes.
    await whenSaved();
    const res = await call<{ ok?: true; status?: Status }>(
      'architect-publish',
      { revision: local.revision },
    );
    if (res.status) local.status = res.status;
  } catch (error) {
    local.publishNote = error instanceof Error ? error.message : String(error);
  } finally {
    local.publishing = false;
    render();
  }
}

/**
 * Saves every change that has not reached REDCap yet, then opens `url` in
 * the REDCap page. When Architect is opened again, it loads the protocol
 * from REDCap's copy, so a change that was not saved would be lost. If
 * saving fails, Architect stays open and the promise rejects with the
 * reason.
 */
export async function saveAndLeave(url: string) {
  // A change that is waiting for the short delay that groups quick changes
  // is sent now.
  if (local.queued && !local.saving) {
    clearTimeout(timer);
    void flush();
  }
  await whenSaved();
  window.parent.location.href = url;
}

/** Resolves when nothing is waiting to be saved; rejects if saving failed. */
function whenSaved(): Promise<void> {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (local.conflict) {
        reject(new Error('the protocol was saved somewhere else.'));
        return;
      }
      if (local.error && !local.saving) {
        reject(new Error(local.error));
        return;
      }
      if (!local.saving && !local.queued) {
        resolve();
        return;
      }
      setTimeout(check, 100);
    };
    check();
  });
}

export async function enterDraftMode() {
  const { ctx } = parentHost();
  // REDCap's own "Enter Draft Mode" request (the Online Designer's button).
  await fetch(ctx.urls.enterDraft, {
    method: 'POST',
    credentials: 'same-origin',
    body: new URLSearchParams({ redcap_csrf_token: ctx.csrf }),
  });
  const res = await call<{ status: Status }>('architect-apply');
  local.status = res.status;
  render();
}

/**
 * Replaces the working copy with a protocol from a .netcanvas file: its
 * resources go into Architect's storage, the protocol is saved to REDCap
 * (which brings the fields in line, as for any change), and the frame is
 * loaded again from REDCap's copy, so Architect starts with the new protocol
 * and an empty undo history. Variables and types that the working copy
 * already had (same ids) keep their REDCap names; new ones get new names.
 */
export async function replaceWorkingCopy(
  protocol: CurrentProtocol,
  assets: ExtractedAsset[],
) {
  await whenSaved();
  if (assets.length > 0) await saveProtocolAssets(assets, local.id);
  await putStoredProtocol({
    id: local.id,
    protocol,
    name: protocol.name,
    description: protocol.description,
  });
  local.assetsDirty = true;
  local.lastSent = '';
  local.queued = protocol;
  clearTimeout(timer);
  await flush();
  await whenSaved();
  window.location.replace(new URL('index.html', local.base).href);
}

async function storeExistingNames(saved: CurrentProtocol) {
  const before = JSON.stringify(local.names);
  if (local.legacyCodes)
    fixNames(saved.codebook, local.names, local.projectFields, true);
  // The names that the saved protocol gives REDCap's fields now.
  recordFieldNames(
    local.names,
    moduleDictionary(
      storageDesign,
      { ...saved, name: saved.name },
      local.host,
      local.names,
      local.projectFields,
    ).fieldNames,
  );
  if (JSON.stringify(local.names) === before) return;
  try {
    await call('architect-names', {
      revision: local.revision,
      names: JSON.stringify({
        scopes: local.names.scopes,
        codes: local.names.codes,
        fields: local.names.fields,
      }),
    });
  } catch {
    // The next save sends the same codes (they are in local.names).
  }
}

async function poll() {
  if (document.hidden) return;
  try {
    const res = await call<{ status: Status }>('architect-status');
    local.status = res.status;
    if (res.status.revision > local.revision && !local.saving)
      local.conflict = true;
  } catch {
    // The next poll tries again.
  }
  render();
}
