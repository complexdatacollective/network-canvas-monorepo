import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Redacted } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { navigate } from 'wouter/use-browser-location';

import { ProtocolNotFound } from '@codaco/protocol-builder-core/contract/errors';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type {
  EditorPlace,
  Readable,
} from '@codaco/protocol-builder/host/editorHost';
import {
  collectAssetReferences,
  type CurrentProtocol,
  CurrentProtocolSchema,
  type ExtractedAsset,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import sampleProtocol from '@codaco/protocols/sample';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId, setProtocolLockState } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';
import { refusedCommitError } from '~/utils/protocolLockMessages';
import { reportError } from '~/utils/reportError';
import { resolveTimelineNavTarget } from '~/utils/timelineNavigation';

import { createArchitectEditorHost } from '../architectEditorHost.ts';
import type { ArchitectStore } from '../architectStore.ts';
import { createArchitectClient } from '../client.ts';
import { placeToPath } from '../editorPlaces.ts';

const { capture, stored } = vi.hoisted(() => ({
  capture: vi.fn(),
  stored: {
    files: new Map<string, { id: string; name: string; data: Blob | string }>(),
    listeners: new Set<() => void>(),
    version: 0,
  },
}));

vi.mock('~/analytics', () => ({ posthog: { capture } }));
vi.mock('~/utils/reportError', () => ({ reportError: vi.fn() }));
vi.mock('~/components/PreviewHost/launchPreview', () => ({
  launchPreview: vi.fn(),
}));
// The files are kept in IndexedDB, which this environment does not have.
vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  saveAssetWithFallback: (asset: ExtractedAsset) => {
    stored.files.set(asset.id, asset);
    stored.version += 1;
    for (const listener of stored.listeners) listener();
    return Promise.resolve({ persisted: true });
  },
  getAssetById: (id: string) => Promise.resolve(stored.files.get(id)),
  getUnresolvedAssetIds: (manifest: CurrentProtocol['assetManifest']) =>
    Promise.resolve(
      Object.entries(manifest ?? {}).flatMap(([id, asset]) =>
        asset.type === 'apikey' || stored.files.has(id) ? [] : [id],
      ),
    ),
  subscribeToAssetStore: (listener: () => void) => {
    stored.listeners.add(listener);
    return () => stored.listeners.delete(listener);
  },
  getAssetStoreVersion: () => stored.version,
}));

const PROTOCOL_ID = 'library-row-1';

const PROTOCOL: CurrentProtocol = CurrentProtocolSchema.parse({
  ...allInterfaces,
  assetManifest: {
    ...allInterfaces.assetManifest,
    photo: { type: 'image', name: 'Our photo', source: 'photo.png' },
  },
});

const setup = () => {
  const store: ArchitectStore = configureStore({ reducer: rootReducer });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  store.dispatch(setActiveProtocol(PROTOCOL));
  const { adapter } = createArchitectClient(store, 'Another tab');
  const goTo = vi.fn(navigate);
  const host = createArchitectEditorHost({ store, adapter, navigate: goTo });
  return { store, host, goTo, saved: () => getProtocol(store.getState()) };
};

const openElsewhere = (store: ArchitectStore) =>
  store.dispatch(setProtocolLockState('open-elsewhere'));

/** Follows a value, as a component on the page does. */
const watch = (readable: Readable<unknown>) => {
  const listener = vi.fn();
  readable.subscribe(listener);
  return listener;
};

const image = (name: string) => new File(['pixels'], name);

beforeEach(() => {
  window.history.replaceState(null, '', '/protocol');
  stored.files.clear();
  stored.listeners.clear();
  vi.clearAllMocks();
});

describe('the protocol', () => {
  it('has the change when edit returns its promise', async () => {
    const { host, saved } = setup();
    const before = host.protocol.getSnapshot();
    const listener = watch(host.protocol);

    const outcome = host.edit({ type: 'setDetails', name: 'Renamed' });
    const after = host.protocol.getSnapshot();

    expect(after.protocol.name).toBe('Renamed');
    expect(after.revision).not.toBe(before.revision);
    expect(listener).toHaveBeenCalled();
    expect(saved()).toBe(after.protocol);
    await expect(outcome).resolves.toEqual({
      status: 'saved',
      protocol: after.protocol,
      revision: after.revision,
    });
  });

  it('gives the same snapshot until something in it changes', () => {
    const { host, store } = setup();
    const before = host.protocol.getSnapshot();

    host.preview.setOptions({ respectSkipLogic: true });
    expect(host.protocol.getSnapshot()).toBe(before);

    openElsewhere(store);
    const after = host.protocol.getSnapshot();
    expect(after.access).toEqual({
      state: 'readOnly',
      reason: { kind: 'ownOtherTab' },
      saveRefusal: refusedCommitError('open-elsewhere', 'nested-editor'),
    });
    expect(after.revision).toBe(before.revision);
  });

  it('is still there for the page that is closing with it', () => {
    const { host, store } = setup();
    const before = host.protocol.getSnapshot();
    store.dispatch({ type: 'activeProtocol/clearActiveProtocol' });
    expect(getProtocol(store.getState())).toBeNull();
    expect(host.protocol.getSnapshot()).toBe(before);
  });

  it('is not changed by a tab that does not own it', async () => {
    const { host, store, saved } = setup();
    openElsewhere(store);
    const before = saved();

    await expect(
      host.edit({ type: 'setDetails', name: 'Renamed' }),
    ).resolves.toEqual({ status: 'readOnly', reason: { kind: 'ownOtherTab' } });
    await expect(host.resources.remove('photo')).resolves.toMatchObject({
      status: 'readOnly',
    });
    await expect(
      host.resources.addApiKey({ name: 'Key', value: 'example' }),
    ).resolves.toMatchObject({ status: 'failed' });
    await expect(
      host.resources.importFile({ file: image('new.png') }),
    ).resolves.toMatchObject({ status: 'failed' });

    expect(saved()).toBe(before);
    expect(stored.files.size).toBe(0);
  });

  it('is not changed by an operation that changes nothing or is refused', async () => {
    const { host, saved } = setup();
    await host.edit({ type: 'setDetails', name: 'Renamed' });
    const before = saved();

    await expect(
      host.edit({ type: 'setDetails', name: 'Renamed' }),
    ).resolves.toMatchObject({ status: 'unchanged' });
    await expect(
      host.edit({ type: 'removeResource', resourceId: 'nothing' }),
    ).resolves.toEqual({
      status: 'refused',
      refusal: { kind: 'resourceNotFound', resourceId: 'nothing' },
    });
    expect(saved()).toBe(before);
  });

  it('is replaced only at the revision that the replacement was made from', async () => {
    const { host, saved } = setup();
    const { revision, protocol } = host.protocol.getSnapshot();
    const replacement = { ...protocol, name: 'Fixed' };
    await host.edit({ type: 'setDetails', name: 'Renamed' });

    await expect(
      host.edit({
        type: 'replaceProtocol',
        base: revision,
        protocol: replacement,
      }),
    ).resolves.toEqual({ status: 'refused', refusal: { kind: 'stale' } });
    expect(saved()?.name).toBe('Renamed');

    await host.edit({
      type: 'replaceProtocol',
      base: host.protocol.getSnapshot().revision,
      protocol: replacement,
    });
    expect(saved()?.name).toBe('Fixed');
  });
});

describe('undo and redo', () => {
  it('report the page that the timeline names', async () => {
    const { host, saved } = setup();
    const { name } = PROTOCOL;
    expect(host.history.state.getSnapshot()).toEqual({
      canUndo: false,
      canRedo: false,
    });

    window.history.replaceState(null, '', '/protocol/codebook');
    await host.edit({ type: 'setDetails', name: 'Renamed' });
    expect(host.history.state.getSnapshot()).toEqual({
      canUndo: true,
      canRedo: false,
    });
    window.history.replaceState(null, '', '/protocol/assets');

    const undone = await host.history.undo();
    expect(undone).toEqual({ applied: true, movedTo: { page: 'codebook' } });
    expect(undone.movedTo && placeToPath(undone.movedTo)).toBe(
      resolveTimelineNavTarget('/protocol/codebook', '/protocol/assets'),
    );
    expect(window.location.pathname).toBe('/protocol/codebook');
    expect(saved()?.name).toBe(name);

    await expect(host.history.redo()).resolves.toEqual({
      applied: true,
      movedTo: null,
    });
    expect(saved()?.name).toBe('Renamed');
  });

  it('are not applied in a tab that does not own the protocol', async () => {
    const { host, store, saved } = setup();
    await host.edit({ type: 'setDetails', name: 'Renamed' });
    openElsewhere(store);

    await expect(host.history.undo()).resolves.toEqual({
      applied: false,
      movedTo: null,
    });
    expect(saved()?.name).toBe('Renamed');
  });
});

describe('links', () => {
  const TRANSLATIONS: EditorPlace = {
    page: 'translations',
    missing: { kind: 'any' },
  };

  it('name the page that the address shows', () => {
    const { host } = setup();
    const listener = watch(host.links.current);

    host.links.navigate({ page: 'stage', stageId: 'one' });

    expect(listener).toHaveBeenCalled();
    const current = host.links.current.getSnapshot();
    expect(current).toEqual({ page: 'stage', stageId: 'one' });
    expect(host.links.current.getSnapshot()).toBe(current);
  });

  it('go back to Languages when Languages opened the translation table', async () => {
    const { host } = setup();
    host.links.navigate({ page: 'languages' });
    host.links.navigate(TRANSLATIONS);
    expect(host.links.current.getSnapshot()).toEqual(TRANSLATIONS);
    const back = vi.spyOn(window.history, 'back');

    host.links.leaveTranslations();

    expect(back).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(host.links.current.getSnapshot()).toEqual({ page: 'languages' }),
    );
    back.mockRestore();
  });

  it('put Languages in place of a translation table that another page opened', () => {
    const { host } = setup();
    host.links.navigate(TRANSLATIONS);
    const entries = window.history.length;
    const back = vi.spyOn(window.history, 'back');

    host.links.leaveTranslations();

    expect(back).not.toHaveBeenCalled();
    expect(window.history.length).toBe(entries);
    expect(host.links.current.getSnapshot()).toEqual({ page: 'languages' });
    back.mockRestore();
  });

  it('are drawn with the address of the place', async () => {
    const { host } = setup();
    window.history.replaceState(null, '', '/protocol/localization');
    const onClick = vi.fn();
    const { Link } = host.links;
    render(
      <Link place={TRANSLATIONS} className="underline" onClick={onClick}>
        Translate
      </Link>,
    );
    const link = screen.getByRole('link', { name: 'Translate' });
    expect(link).toHaveAttribute('href', placeToPath(TRANSLATIONS));
    expect(link).toHaveClass('underline');

    fireEvent.click(link);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(host.links.current.getSnapshot()).toEqual(TRANSLATIONS);
    host.links.leaveTranslations();
    await waitFor(() =>
      expect(host.links.current.getSnapshot()).toEqual({ page: 'languages' }),
    );
  });
});

describe('resources', () => {
  it('imports a file, and reports one that it cannot import', async () => {
    const { host, saved } = setup();
    const outcome = await host.resources.importFile({ file: image('new.png') });
    if (outcome.status !== 'imported') throw new Error('not imported');
    expect(outcome.duplicateRows).toBe(0);
    expect(saved()?.assetManifest?.[outcome.resourceId]).toMatchObject({
      type: 'image',
      name: 'new.png',
    });
    await expect(
      host.resources.readBlob(outcome.resourceId),
    ).resolves.toBeInstanceOf(Blob);

    const refused = await host.resources.importFile({ file: image('new.exe') });
    if (refused.status !== 'failed') throw new Error('imported');
    expect(refused.failure.fileName).toBe('new.exe');
    expect(refused.failure.message).not.toBe('');
  });

  it('adds an API key, and says whose it is', async () => {
    const { host } = setup();
    const outcome = await host.resources.addApiKey({
      name: 'My key',
      value: 'pk.example',
    });
    if (outcome.status !== 'imported') throw new Error('not added');
    expect(
      host.resources.apiKeyOrigins.getSnapshot().get(outcome.resourceId),
    ).toBe('own');
  });

  it('repairs a missing file under the same id', async () => {
    const { host, saved } = setup();
    watch(host.resources.missing);
    await waitFor(() =>
      expect(host.resources.missing.getSnapshot().has('photo')).toBe(true),
    );

    await expect(
      host.resources.replaceFile({
        resourceId: 'photo',
        file: image('found.png'),
        mode: 'repairMissing',
      }),
    ).resolves.toMatchObject({ status: 'imported', resourceId: 'photo' });

    expect(saved()?.assetManifest?.photo).toMatchObject({ name: 'Our photo' });
    await waitFor(() =>
      expect(host.resources.missing.getSnapshot().has('photo')).toBe(false),
    );
  });

  it('gives a new version of a file a new id, in one step of the history', async () => {
    const { host, saved } = setup();
    const uses = (resourceId: string) => {
      const protocol = saved();
      return protocol === null
        ? 0
        : collectAssetReferences(protocol).filter(
            ({ assetId }) => assetId === resourceId,
          ).length;
    };
    const usesBefore = uses('roster_data');
    expect(usesBefore).toBeGreaterThan(0);

    const outcome = await host.resources.replaceFile({
      resourceId: 'roster_data',
      file: new File(['name,age\nAda,36\n'], 'better.csv'),
      mode: 'newVersion',
    });
    if (outcome.status !== 'imported') throw new Error('not replaced');
    expect(outcome.resourceId).not.toBe('roster_data');
    expect(saved()?.assetManifest?.[outcome.resourceId]).toMatchObject({
      name: 'better.csv',
      type: 'network',
    });
    expect(uses(outcome.resourceId)).toBe(usesBefore);
    expect(uses('roster_data')).toBe(0);

    await host.history.undo();
    expect(uses('roster_data')).toBe(usesBefore);
    expect(saved()?.assetManifest).not.toHaveProperty(outcome.resourceId);
    expect(host.history.state.getSnapshot().canUndo).toBe(false);
  });

  it('gives a new version of a file that nothing uses', async () => {
    const { host, saved } = setup();
    const outcome = await host.resources.replaceFile({
      resourceId: 'photo',
      file: image('better.png'),
      mode: 'newVersion',
    });
    if (outcome.status !== 'imported') throw new Error('not replaced');
    expect(saved()?.assetManifest).toHaveProperty(outcome.resourceId);
  });

  it('does not replace a file with one of another type, or a resource that is gone', async () => {
    const { host, saved } = setup();
    const before = saved();
    const input = { file: image('sound.mp3'), mode: 'newVersion' } as const;
    await expect(
      host.resources.replaceFile({ ...input, resourceId: 'photo' }),
    ).resolves.toMatchObject({
      status: 'failed',
      failure: { code: 'REPLACEMENT_TYPE_MISMATCH' },
    });
    await expect(
      host.resources.replaceFile({ ...input, resourceId: 'gone' }),
    ).resolves.toMatchObject({ status: 'failed' });
    expect(saved()).toBe(before);
    expect(stored.files.size).toBe(0);
  });

  it('opens a file until it is released, and answers null for a missing one', async () => {
    const { host } = setup();
    await expect(host.resources.openUrl('photo')).resolves.toBeNull();
    await expect(host.resources.readBlob('photo')).resolves.toBeNull();

    stored.files.set('photo', {
      id: 'photo',
      name: 'photo.png',
      data: new Blob(['pixels']),
    });
    const create = vi.fn(() => 'blob:photo');
    const revoke = vi.fn();
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, {
        createObjectURL: create,
        revokeObjectURL: revoke,
      }),
    );
    const opened = await host.resources.openUrl('photo');
    expect(opened?.url).toBe('blob:photo');
    expect(revoke).not.toHaveBeenCalled();
    opened?.release();
    expect(revoke).toHaveBeenCalledWith('blob:photo');
    vi.unstubAllGlobals();
  });

  it('opens the copy that comes with Architect when no file is stored', async () => {
    const { host, store } = setup();
    const [id, asset] =
      Object.entries(sampleProtocol.assetManifest).find(
        ([, { type }]) => type === 'image',
      ) ?? [];
    if (id === undefined || asset === undefined) {
      throw new Error('The sample protocol has no image.');
    }
    store.dispatch(
      setActiveProtocol(
        CurrentProtocolSchema.parse({
          ...PROTOCOL,
          assetManifest: { ...PROTOCOL.assetManifest, [id]: asset },
        }),
      ),
    );

    const opened = await host.resources.openUrl(id);
    expect(opened?.url).toContain(asset.source);
  });
});

describe('preview and preferences', () => {
  it('keeps the options, and opens the preview with those it is given', async () => {
    const { host } = setup();
    const options = host.preview.options.getSnapshot();
    expect(options).toEqual({
      useSyntheticData: true,
      earlierStageData: false,
      respectSkipLogic: false,
    });
    expect(host.preview.options.getSnapshot()).toBe(options);

    host.preview.setOptions({ useSyntheticData: false });
    expect(host.preview.options.getSnapshot()).toEqual({
      ...options,
      useSyntheticData: false,
    });

    vi.mocked(launchPreview).mockResolvedValue({ kind: 'popup-blocked' });
    const launch = { ...options, protocol: PROTOCOL, startStage: 2 };
    const opening = host.preview.open(launch);
    // In the click itself, or the browser blocks the window.
    expect(launchPreview).toHaveBeenCalledWith(launch);
    await expect(opening).resolves.toEqual({ kind: 'popup-blocked' });
  });

  it('remembers what the researcher dismissed', () => {
    const { host } = setup();
    const { preferences } = host;
    expect(preferences.dismissedMissingTranslations.getSnapshot()).toBeNull();
    expect(preferences.languageChooserNoteDismissed.getSnapshot()).toBe(false);

    preferences.dismissMissingTranslations(3);
    preferences.dismissLanguageChooserNote();

    expect(preferences.dismissedMissingTranslations.getSnapshot()).toBe(3);
    expect(preferences.languageChooserNoteDismissed.getSnapshot()).toBe(true);
  });
});

describe('events', () => {
  it('are recorded once', () => {
    const { host } = setup();
    host.recordEvent({ name: 'walkthrough_scene_failed', scene: 'intro' });
    expect(capture).toHaveBeenCalledWith('walkthrough_scene_failed', {
      scene: 'intro',
    });

    // `launchPreview` records this one, with more about the protocol.
    capture.mockClear();
    host.recordEvent({ name: 'protocol_previewed', useSyntheticData: true });
    expect(capture).not.toHaveBeenCalled();
  });

  it('say that a change to the whole protocol failed, without the message', async () => {
    capture.mockClear();
    const { store, host } = setup();
    vi.spyOn(store, 'dispatch').mockImplementationOnce(() => {
      throw new RangeError('Name one friend');
    });
    expect(
      await host.edit({ type: 'setDetails', name: 'Friends' }),
    ).toMatchObject({ status: 'failed' });
    expect(capture.mock.calls).toEqual([
      [
        'protocol_editor_call_failed',
        {
          procedure: 'Apply',
          error_type: 'RangeError',
          duration_ms: expect.any(Number),
        },
      ],
    ]);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('say that a save failed unexpectedly, without the message of the error', async () => {
    capture.mockClear();
    const { store, host } = setup();
    const { protocolId } = host.protocol.getSnapshot();
    const [stage] = PROTOCOL.stages;
    if (stage === undefined) throw new Error('No stage');
    const id = sectionId({ kind: 'stage', stageId: stage.id });
    const { document, revision } = await host.adapter.rpcCall('AcquireLock', {
      protocolId,
      sectionId: id,
    });
    const save = (requestId: string, label: string) =>
      host.adapter.rpcCall('Submit', {
        protocolId,
        requestId,
        sectionId: id,
        document: Redacted.make({ ...Redacted.value(document), label }),
        revision,
      });

    // A refusal is an answer, so it is not a failure.
    await expect(
      host.adapter.rpcCall('Submit', {
        protocolId,
        requestId: 'malformed',
        sectionId: id,
        document: Redacted.make({}),
        revision,
      }),
    ).rejects.toHaveProperty('_tag', 'InvalidShape');
    expect(capture).not.toHaveBeenCalled();

    vi.spyOn(store, 'dispatch').mockImplementationOnce(() => {
      throw new TypeError('Name one friend');
    });
    await expect(save('failing', 'Renamed')).rejects.toThrow();
    expect(capture.mock.calls).toEqual([
      [
        'protocol_editor_call_failed',
        {
          procedure: 'Submit',
          error_type: 'TypeError',
          duration_ms: expect.any(Number),
        },
      ],
    ]);

    // A defect is a failure, even one that looks like a refusal.
    vi.spyOn(store, 'dispatch').mockImplementationOnce(() => {
      throw new ProtocolNotFound({ protocolId });
    });
    await expect(save('looks-refused', 'Renamed')).rejects.toThrow();
    expect(capture).toHaveBeenLastCalledWith(
      'protocol_editor_call_failed',
      expect.objectContaining({ error_type: 'ProtocolNotFound' }),
    );

    await expect(save('working', 'Renamed')).resolves.toHaveProperty(
      'revision',
    );
    expect(capture).toHaveBeenCalledTimes(2);
  });
});
