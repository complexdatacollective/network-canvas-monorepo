import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';
import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type { EditorPlace } from '../../host/editorHost.ts';
import {
  createInMemoryHost,
  type InMemoryHost,
} from '../host/createInMemoryHost.ts';
import {
  createEditorHostOver,
  createMemoryEditorHost,
  type MemoryEditorHost,
} from '../memoryEditorHost.tsx';
import { fixtureProtocol } from '../protocolFixture.ts';
import { renderWithEditorHost } from '../renderWithEditorHost.tsx';

const protocol = fixtureProtocol();
const SETTINGS = sectionId({ kind: 'settings' });

const stored = (host: MemoryEditorHost): CurrentProtocol =>
  host.protocol.getSnapshot().protocol;

const ROSTER = 'roster_data';
const KEY = 'mapbox_token';

describe('createMemoryEditorHost', () => {
  it('resolves an edit after subscribers have the new protocol', async () => {
    const host = createMemoryEditorHost({ protocol });
    const seen: string[] = [];
    host.protocol.subscribe(() => {
      seen.push(stored(host).name);
    });
    const { revision } = host.protocol.getSnapshot();
    const outcome = await host.edit({ type: 'setDetails', name: 'Renamed' });
    expect(seen).toEqual(['Renamed']);
    expect(outcome).toEqual({
      status: 'saved',
      protocol: stored(host),
      revision: host.protocol.getSnapshot().revision,
    });
    expect(host.protocol.getSnapshot().revision).not.toBe(revision);
    expect(host.operations).toEqual([{ type: 'setDetails', name: 'Renamed' }]);
  });

  it('says when an operation changes nothing or is refused', async () => {
    const host = createMemoryEditorHost({ protocol });
    await host.edit({ type: 'setDetails', name: 'Renamed' });
    const before = host.protocol.getSnapshot();
    expect(
      await host.edit({ type: 'setDetails', name: 'Renamed' }),
    ).toMatchObject({ status: 'unchanged' });
    expect(
      await host.edit({ type: 'removeResource', resourceId: 'none' }),
    ).toEqual({
      status: 'refused',
      refusal: { kind: 'resourceNotFound', resourceId: 'none' },
    });
    expect(host.protocol.getSnapshot()).toBe(before);
  });

  it('returns the previous protocol and the place of the change with undo', async () => {
    const host = createMemoryEditorHost({ protocol });
    const codebook: EditorPlace = { page: 'codebook' };
    host.links.navigate(codebook);
    await host.edit({ type: 'setDetails', name: 'Renamed' });
    host.links.navigate({ page: 'summary' });
    expect(host.history.state.getSnapshot()).toEqual({
      canUndo: true,
      canRedo: false,
    });

    expect(await host.history.undo()).toEqual({
      applied: true,
      movedTo: codebook,
    });
    expect(stored(host)).toEqual(protocol);
    expect(host.links.current.getSnapshot()).toEqual(codebook);
    expect(host.history.state.getSnapshot()).toEqual({
      canUndo: false,
      canRedo: true,
    });

    expect(await host.history.redo()).toEqual({ applied: true, movedTo: null });
    expect(stored(host).name).toBe('Renamed');
    expect(await host.history.redo()).toEqual({
      applied: false,
      movedTo: null,
    });
  });

  it('takes a change that is saved through the adapter', async () => {
    const host = createMemoryEditorHost({ protocol });
    const { protocolId } = host.protocol.getSnapshot();
    await rename(host.adapter, protocolId, 'From the adapter');
    expect(stored(host).name).toBe('From the adapter');
    expect(await host.history.undo()).toMatchObject({ applied: true });
    expect(stored(host)).toEqual(protocol);
  });

  it('refuses every write when the protocol is read-only', async () => {
    const reason = {
      kind: 'person',
      displayName: Redacted.make('Ada'),
    } as const;
    const host = createMemoryEditorHost({
      protocol,
      access: { state: 'readOnly', reason },
    });
    const before = host.protocol.getSnapshot();
    expect(await host.edit({ type: 'setDetails', name: 'Renamed' })).toEqual({
      status: 'readOnly',
      reason,
    });
    expect(
      await host.resources.importFile({ file: new File(['x'], 'x.csv') }),
    ).toMatchObject({ status: 'failed' });
    expect(
      await host.resources.addApiKey({ name: 'Key', value: 'example' }),
    ).toMatchObject({ status: 'failed' });
    await expect(
      rename(host.adapter, before.protocolId, 'From the adapter'),
    ).rejects.toThrow();
    expect(host.protocol.getSnapshot()).toBe(before);
    expect(host.operations).toEqual([]);
  });

  it('opens a stage read-only for its own reason, naming only a real person', async () => {
    const { stages } = protocol;
    const acquire = async (reason: ReadOnlyReason) => {
      const host = createMemoryEditorHost({
        protocol,
        access: { state: 'readOnly', reason },
      });
      const answer = await host.adapter.rpcCall('AcquireLock', {
        protocolId: host.protocol.getSnapshot().protocolId,
        sectionId: sectionId({ kind: 'stage', stageId: stages[0]?.id ?? '' }),
      });
      if (answer.lock !== 'readOnly') throw new Error('The stage is editable');
      return {
        reason: answer.reason,
        holder:
          answer.holder === undefined
            ? undefined
            : Redacted.value(answer.holder.displayName),
      };
    };
    const published = { kind: 'publishedVersion', versionNumber: 2 } as const;
    expect(await acquire(published)).toEqual({
      reason: published,
      holder: undefined,
    });
    const person = {
      kind: 'person',
      displayName: Redacted.make('Ada'),
    } as const;
    expect(await acquire(person)).toEqual({ reason: person, holder: 'Ada' });
  });

  it('follows a link and records the place', async () => {
    const place: EditorPlace = { page: 'resources', resourceId: ROSTER };
    const host = createMemoryEditorHost({ protocol });
    const { Link } = host.links;
    renderWithEditorHost(<Link place={place}>Roster</Link>, { host });
    await userEvent.click(screen.getByRole('link', { name: 'Roster' }));
    expect(host.places).toEqual([place]);
    expect(host.links.current.getSnapshot()).toEqual(place);
  });

  it('reads the files that it was given, and lists the others as missing', async () => {
    const file = new Blob(['name'], { type: 'text/csv' });
    const host = createMemoryEditorHost({
      protocol,
      resources: { [ROSTER]: file },
    });
    expect(await host.resources.readBlob(ROSTER)).toBe(file);
    expect(host.resources.missing.getSnapshot().has(ROSTER)).toBe(false);
    const bare = createMemoryEditorHost({ protocol });
    expect(bare.resources.missing.getSnapshot().has(ROSTER)).toBe(true);
    expect(await bare.resources.openUrl(ROSTER)).toBeNull();

    const repaired = vi.fn();
    bare.resources.missing.subscribe(repaired);
    expect(
      await bare.resources.replaceFile({
        resourceId: ROSTER,
        file: new File(['name'], 'people.csv'),
        mode: 'repairMissing',
      }),
    ).toMatchObject({ status: 'imported', resourceId: ROSTER });
    expect(bare.resources.missing.getSnapshot().has(ROSTER)).toBe(false);
    expect(repaired).toHaveBeenCalled();
  });

  it('gives a new version of a file its own id, and moves its references', async () => {
    const host = createMemoryEditorHost({ protocol });
    const outcome = await host.resources.replaceFile({
      resourceId: ROSTER,
      file: new File(['name'], 'people.csv'),
      mode: 'newVersion',
    });
    if (outcome.status !== 'imported') throw new Error('Not imported');
    expect(outcome.resourceId).not.toBe(ROSTER);
    const manifest = stored(host).assetManifest ?? {};
    expect(manifest[outcome.resourceId]).toMatchObject({ type: 'network' });
    expect(JSON.stringify(stored(host).stages)).not.toContain(ROSTER);

    await host.history.undo();
    expect(stored(host)).toEqual(protocol);
  });

  it('imports a new version of a file that nothing uses', async () => {
    const host = createMemoryEditorHost({ protocol });
    const unused = await host.resources.importFile({
      file: new File(['pixels'], 'photo.png', { type: 'image/png' }),
    });
    if (unused.status !== 'imported') throw new Error('Not imported');
    expect(
      await host.resources.replaceFile({
        resourceId: unused.resourceId,
        file: new File(['more pixels'], 'better.png', { type: 'image/png' }),
        mode: 'newVersion',
      }),
    ).toMatchObject({ status: 'imported' });
  });

  it('refuses a new version of another type', async () => {
    const host = createMemoryEditorHost({ protocol });
    expect(
      await host.resources.replaceFile({
        resourceId: ROSTER,
        file: new File(['{}'], 'map.geojson'),
        mode: 'newVersion',
      }),
    ).toMatchObject({
      status: 'failed',
      failure: { code: 'REPLACEMENT_TYPE_MISMATCH' },
    });
    expect(stored(host)).toBe(protocol);
  });

  it('says where an API key came from', async () => {
    const host = createMemoryEditorHost({ protocol });
    const origins = host.resources.apiKeyOrigins;
    expect([...origins.getSnapshot().keys()]).toEqual([KEY]);
    expect(origins.getSnapshot()).toBe(origins.getSnapshot());
    const added = await host.resources.addApiKey({
      name: 'Key',
      value: 'example',
    });
    if (added.status !== 'imported') throw new Error('Not added');
    expect(origins.getSnapshot().get(added.resourceId)).toBe('own');
  });

  it('goes back to Languages from the translation table', () => {
    const host = createMemoryEditorHost({ protocol });
    const table: EditorPlace = {
      page: 'translations',
      missing: { kind: 'all' },
    };
    host.links.navigate({ page: 'languages' });
    host.links.navigate(table);
    host.links.leaveTranslations();
    expect(host.links.current.getSnapshot()).toEqual({ page: 'languages' });
  });
});

/** Renames the protocol through the section procedures. */
async function rename(
  adapter: InMemoryHost['adapter'],
  protocolId: string,
  name: string,
): Promise<void> {
  const acquired = await adapter.rpcCall('AcquireLock', {
    protocolId,
    sectionId: SETTINGS,
  });
  await adapter.rpcCall('Submit', {
    protocolId,
    sectionId: SETTINGS,
    requestId: name,
    document: Redacted.make({ ...Redacted.value(acquired.document), name }),
    revision: acquired.revision,
  });
}

describe('createEditorHostOver', () => {
  const [stage] = protocol.stages;
  const overStageOutsideOrder = (options?: { tolerateStageOrder: boolean }) => {
    const host = createInMemoryHost({
      sections: {
        ...Object.fromEntries(protocolSections({ ...protocol, stages: [] })),
        [sectionId({ kind: 'stage', stageId: stage?.id ?? '' })]: { ...stage },
      },
    });
    return createEditorHostOver(host, options);
  };

  it('does not make a protocol from a stage that the order does not name', () => {
    expect(() => overStageOutsideOrder()).toThrow(/order/i);
  });

  it('leaves such a stage out for a test that writes it before its place', () => {
    expect(
      stored(overStageOutsideOrder({ tolerateStageOrder: true })).stages,
    ).toEqual([]);
  });
});
