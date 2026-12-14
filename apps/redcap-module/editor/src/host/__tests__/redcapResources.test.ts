import { Predicate, Redacted } from 'effect';
import { afterEach, describe, expect, it } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import { ASSETS_SECTION } from '@codaco/protocol-builder/host/protocolSections';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import type {
  LoadResponse,
  ResourceLink,
  Status,
} from '../../redcap/actions.ts';
import { sha256Hex } from '../../redcap/resourceFiles.ts';
import { openRedcapEditor, type RedcapEditor } from '../client.ts';
import { replaceWorkingCopy } from '../importProtocol.ts';
import type { RedcapCall } from '../redcapProject.ts';

const PID = 42;
const PROTOCOL_ID = `redcap-${PID}`;
const UPLOAD_URL = 'https://redcap.test/resource-upload';
const fileUrl = (hash: string) => `https://redcap.test/resource?h=${hash}`;

const status = (revision: number): Status => ({
  projectStatus: 0,
  draftMode: 0,
  revision,
  saved: null,
  pending: false,
  sync: null,
  fieldProblems: [],
  repeatingMissing: [],
  hostInstrument: 'consent',
  published: null,
  canPublish: false,
  publishBlocked: null,
  upToDate: true,
  hostFirst: true,
  firstInstrument: 'consent',
  draftWrites: true,
  publishError: null,
});

class FakeRedcap {
  revision = 0;
  protocol: string | null = null;
  startFrom: LoadResponse['startFrom'] = null;
  map: Record<string, string> = {};
  readonly files = new Map<string, Uint8Array>();
  readonly sentMaps: (Record<string, string> | undefined)[] = [];
  readonly uploads: string[] = [];
  refuseNextSave = false;
  readonly #parts = new Map<string, Uint8Array>();

  link(hash: string): ResourceLink {
    const bytes = this.files.get(hash);
    if (bytes === undefined) throw new Error(`no file ${hash}`);
    return {
      hash,
      size: bytes.byteLength,
      type: 'image/png',
      url: fileUrl(hash),
    };
  }

  async store(bytes: Uint8Array): Promise<string> {
    const hash = await sha256Hex(new Blob([new Uint8Array(bytes)]));
    this.files.set(hash, bytes);
    return hash;
  }

  call: RedcapCall = <T>(action: string, payload = {}) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- stands in for parentFrame.ts `call`, which names the answer the same way
    Promise.resolve(this.answer(action, payload) as T);

  answer(action: string, payload: Record<string, unknown>): unknown {
    switch (action) {
      case 'architect-load':
        return {
          names: null,
          revision: this.revision,
          protocol: this.protocol,
          maxRequestBytes: null,
          startFrom: this.startFrom,
          resources: Object.fromEntries(
            Object.entries(this.map).map(([id, hash]) => [id, this.link(hash)]),
          ),
          upload: { url: UPLOAD_URL, chunkBytes: 4, csrf: 'csrf' },
          hostInstrument: 'consent',
          status: status(this.revision),
          projectFields: ['record_id'],
        } satisfies LoadResponse;
      case 'architect-fields':
        return { fields: ['record_id'] };
      case 'architect-have':
        return {
          missing: (Array.isArray(payload.hashes) ? payload.hashes : []).filter(
            (hash) => typeof hash === 'string' && !this.files.has(hash),
          ),
        };
      case 'architect-save':
        return this.save(payload);
      default:
        throw new Error(`unexpected action ${action}`);
    }
  }

  save(payload: Record<string, unknown>) {
    if (this.refuseNextSave) {
      this.refuseNextSave = false;
      throw new Error('REDCap refused the save.');
    }
    if (payload.revision !== this.revision)
      return { conflict: true, revision: this.revision };
    if (payload.resources === undefined) this.sentMaps.push(undefined);
    else {
      const sent: unknown =
        typeof payload.resources === 'string'
          ? JSON.parse(payload.resources)
          : undefined;
      if (!Predicate.isObject(sent)) throw new Error('Bad resources.');
      const map = Object.fromEntries(
        Object.entries(sent).map(([id, hash]) => [id, String(hash)]),
      );
      if (Object.values(map).some((hash) => !this.files.has(hash)))
        throw new Error('A resource file has not been uploaded yet.');
      this.map = map;
      this.sentMaps.push(map);
    }
    this.revision += 1;
    this.protocol = String(payload.protocol);
    return {
      ok: true,
      revision: this.revision,
      sync: null,
      status: status(this.revision),
      saveMs: 0,
      publishMs: null,
      ms: 0,
    };
  }

  send: typeof fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url !== UPLOAD_URL) {
      const hash = new URL(url).searchParams.get('h') ?? '';
      const bytes = this.files.get(hash);
      return bytes === undefined
        ? new Response('Not found', { status: 404 })
        : new Response(new Uint8Array(bytes));
    }
    const form = init?.body;
    if (!(form instanceof FormData)) throw new Error('not a form');
    const hash = form.get('hash');
    if (typeof hash !== 'string') throw new Error('no hash');
    const size = Number(form.get('size'));
    const chunk = form.get('chunk');
    if (!(chunk instanceof Blob)) throw new Error('no chunk');
    const before = this.#parts.get(hash) ?? new Uint8Array();
    if (Number(form.get('offset')) !== before.byteLength)
      return Response.json({ ok: true, offset: before.byteLength });
    const joined = new Uint8Array([
      ...before,
      ...new Uint8Array(await chunk.arrayBuffer()),
    ]);
    if (joined.byteLength < size) {
      this.#parts.set(hash, joined);
      return Response.json({ ok: true, offset: joined.byteLength });
    }
    this.#parts.delete(hash);
    if ((await this.store(joined)) !== hash)
      return Response.json({
        error: 'The uploaded file did not arrive intact.',
      });
    const name = form.get('name');
    this.uploads.push(typeof name === 'string' ? name : '');
    return Response.json({ ok: true, stored: true });
  };
}

const editors: RedcapEditor[] = [];

afterEach(async () => {
  await Promise.all(editors.splice(0).map(({ runtime }) => runtime.dispose()));
});

async function open(redcap: FakeRedcap): Promise<RedcapEditor> {
  const editor = await openRedcapEditor({
    call: redcap.call,
    pid: PID,
    title: 'A REDCap project',
    send: redcap.send,
  });
  editors.push(editor);
  return editor;
}

const PICTURE = new TextEncoder().encode('a picture of a house');
const ROSTER = new TextEncoder().encode('name,age\nAda,36\nGrace,45\n');

let requests = 0;
const requestId = () => `request-${++requests}`;

async function stage(
  editor: RedcapEditor,
  editId: string,
  file: Readonly<{
    name: string;
    kind: 'image' | 'network';
    type: string;
    bytes: Uint8Array;
  }>,
) {
  const result = await editor.adapter.rpcCall('ResourcesStage', {
    protocolId: PROTOCOL_ID,
    editId,
    requestId: requestId(),
    request: {
      kind: 'content',
      contentKind: file.kind,
      name: Redacted.make(file.name),
      source: Redacted.make(file.name),
      contentType: file.type,
      bytes: Redacted.make(file.bytes),
    },
  });
  if (result.status !== 'ok') throw new Error(result.failure.message);
  return result.data.descriptor;
}

const picture = {
  name: 'house.png',
  kind: 'image',
  type: 'image/png',
  bytes: PICTURE,
} as const;

async function manifest(editor: RedcapEditor): Promise<SectionDoc> {
  const { document } = await editor.adapter.rpcCall('GetSection', {
    protocolId: PROTOCOL_ID,
    sectionId: ASSETS_SECTION,
  });
  return Redacted.value(document);
}

async function writeManifest(
  editor: RedcapEditor,
  document: SectionDoc,
  promote?: Readonly<{ editId: string; resourceIds: [string, ...string[]] }>,
) {
  const { revision } = await editor.adapter.rpcCall('AcquireLock', {
    protocolId: PROTOCOL_ID,
    sectionId: ASSETS_SECTION,
  });
  const result = await editor.adapter.rpcCall('Submit', {
    protocolId: PROTOCOL_ID,
    sectionId: ASSETS_SECTION,
    requestId: requestId(),
    document: Redacted.make(document),
    revision,
    ...(promote === undefined ? {} : { promote }),
  });
  await editor.adapter.rpcCall('ReleaseLock', {
    protocolId: PROTOCOL_ID,
    sectionId: ASSETS_SECTION,
  });
  return result;
}

const list = async (editor: RedcapEditor, editId?: string) => {
  const listed = await editor.adapter.rpcCall('ResourcesList', {
    protocolId: PROTOCOL_ID,
    ...(editId === undefined ? {} : { editId }),
  });
  if (listed.status !== 'ok') throw new Error(listed.failure.message);
  return listed.data.resources;
};

describe('resources in REDCap', () => {
  it('uploads a staged file, in pieces, with the write that promotes it', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const staged = await stage(editor, 'edit-1', picture);

    expect(await list(editor)).toEqual([]);
    expect(await list(editor, 'edit-1')).toMatchObject([
      { id: staged.id, status: 'staged' },
    ]);
    expect(redcap.uploads).toEqual([]);

    const result = await writeManifest(editor, await manifest(editor), {
      editId: 'edit-1',
      resourceIds: [staged.id],
    });

    const hash = await sha256Hex(new Blob([PICTURE]));
    expect(
      result.promoted?.map(({ source }) => source && Redacted.value(source)),
    ).toEqual([`${hash}.png`]);
    expect(redcap.uploads).toEqual(['house.png']);
    expect(redcap.map).toEqual({ [staged.id]: hash });
    expect(await manifest(editor)).toEqual({
      [staged.id]: { name: 'house.png', type: 'image', source: `${hash}.png` },
    });
    expect(await list(editor)).toMatchObject([
      { id: staged.id, status: 'committed', byteLength: PICTURE.byteLength },
    ]);
  });

  it('sends the map only when it changes, and finds the files again when reopened', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const staged = await stage(editor, 'edit-1', picture);
    const promoted = await writeManifest(editor, await manifest(editor), {
      editId: 'edit-1',
      resourceIds: [staged.id],
    });
    const committed = await manifest(editor);

    await writeManifest(editor, {
      ...committed,
      [staged.id]: { ...(committed[staged.id] as object), name: 'The house' },
    });
    expect(redcap.sentMaps.at(-1)).toBeUndefined();
    expect(promoted.promoted).toHaveLength(1);

    const reopened = await open(redcap);
    const preview = await reopened.adapter.rpcCall('ResourcesPreview', {
      protocolId: PROTOCOL_ID,
      resourceId: staged.id,
    });
    expect(preview).toMatchObject({ status: 'ok' });
    if (preview.status === 'ok')
      expect(Redacted.value(preview.data.url)).toBe(
        fileUrl(redcap.map[staged.id] ?? ''),
      );
  });

  it('takes back what an edit staged, and only that edit’s', async () => {
    const editor = await open(new FakeRedcap());
    const staged = await stage(editor, 'edit-1', picture);

    const other = await editor.adapter.rpcCall('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: 'edit-2',
      resourceId: staged.id,
    });
    expect(other).toMatchObject({
      status: 'failed',
      failure: { reason: 'not-found' },
    });

    await editor.adapter.rpcCall('ResourcesDiscard', {
      protocolId: PROTOCOL_ID,
      editId: 'edit-1',
    });
    expect(await list(editor, 'edit-1')).toEqual([]);
    const refused = await writeManifest(
      editor,
      {},
      {
        editId: 'edit-1',
        resourceIds: [staged.id],
      },
    ).catch((error: unknown) => error);
    expect(refused).toMatchObject({ _tag: 'PromotionFailed' });
  });

  it('reads a roster for the stage that uses it', async () => {
    const editor = await open(new FakeRedcap());
    const roster = await stage(editor, 'edit-1', {
      name: 'people.csv',
      kind: 'network',
      type: 'text/csv',
      bytes: ROSTER,
    });

    const inspected = await editor.adapter.rpcCall('ResourcesInspect', {
      protocolId: PROTOCOL_ID,
      editId: 'edit-1',
      resourceId: roster.id,
    });

    expect(inspected).toMatchObject({
      status: 'ok',
      data: { counts: { nodes: 2, edges: 0 } },
    });
    if (inspected.status === 'ok')
      expect(
        inspected.data.variableNames &&
          Redacted.value(inspected.data.variableNames),
      ).toEqual(['age', 'name']);
  });

  it('refuses an empty file', async () => {
    const editor = await open(new FakeRedcap());
    const result = await editor.adapter.rpcCall('ResourcesStage', {
      protocolId: PROTOCOL_ID,
      editId: 'edit-1',
      requestId: requestId(),
      request: {
        kind: 'content',
        contentKind: 'image',
        name: Redacted.make('empty.png'),
        source: Redacted.make('empty.png'),
        contentType: 'image/png',
        bytes: Redacted.make(new Uint8Array()),
      },
    });
    expect(result).toMatchObject({
      status: 'failed',
      failure: { reason: 'invalid-content' },
    });
  });

  it('keeps an existing project’s resources, matched by id, without sending them again', async () => {
    const redcap = new FakeRedcap();
    const hash = await redcap.store(PICTURE);
    redcap.map = { house: hash };
    redcap.protocol = JSON.stringify({
      ...createEmptyProtocol({ name: 'Older protocol' }),
      assetManifest: {
        house: { name: 'House', type: 'image', source: 'house-1234.png' },
      },
    });
    redcap.revision = 3;
    const editor = await open(redcap);

    expect(await list(editor)).toMatchObject([
      { id: 'house', status: 'committed', byteLength: PICTURE.byteLength },
    ]);
    await writeManifest(editor, {
      house: { name: 'The house', type: 'image', source: 'house-1234.png' },
    });
    expect(redcap.sentMaps).toEqual([undefined]);
    expect(redcap.map).toEqual({ house: hash });
  });

  it('replaces a resource’s file, keeping its id', async () => {
    const redcap = new FakeRedcap();
    const hash = await redcap.store(PICTURE);
    redcap.map = { house: hash };
    redcap.protocol = JSON.stringify({
      ...createEmptyProtocol({ name: 'Older protocol' }),
      assetManifest: {
        house: { name: 'House', type: 'image', source: 'house-1234.png' },
      },
    });
    const editor = await open(redcap);
    const before = await manifest(editor);
    const replacement = new TextEncoder().encode('a newer picture');
    const staged = await stage(editor, 'edit-1', {
      ...picture,
      bytes: replacement,
    });
    const added = await writeManifest(editor, before, {
      editId: 'edit-1',
      resourceIds: [staged.id],
    });
    const source = added.promoted?.[0]?.source;
    if (source === undefined) throw new Error('nothing was promoted');

    await writeManifest(editor, {
      house: { name: 'House', type: 'image', source: Redacted.value(source) },
    });

    const newHash = await sha256Hex(new Blob([replacement]));
    expect(redcap.map).toEqual({ house: newHash });
    expect(redcap.files.has(newHash)).toBe(true);
  });

  it('sends the resources of the protocol the project started from', async () => {
    const redcap = new FakeRedcap();
    const hash = await redcap.store(PICTURE);
    redcap.startFrom = {
      name: 'Uploaded',
      protocol: JSON.stringify({
        ...createEmptyProtocol({ name: 'Uploaded' }),
        assetManifest: {
          house: { name: 'House', type: 'image', source: 'house.png' },
        },
      }),
      names: null,
      resources: { house: redcap.link(hash) },
    };

    await open(redcap);

    expect(redcap.sentMaps).toEqual([{ house: hash }]);
    expect(redcap.uploads).toEqual([]);
  });

  it('uploads the files of an imported protocol file with the protocol', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);

    await replaceWorkingCopy(editor, {
      protocol: {
        ...createEmptyProtocol({ name: 'Imported' }),
        assetManifest: {
          house: {
            id: 'house',
            name: 'House',
            type: 'image',
            source: 'house.png',
          },
        },
      },
      assets: [{ id: 'house', name: 'house.png', data: new Blob([PICTURE]) }],
      names: null,
    });

    const hash = await sha256Hex(new Blob([PICTURE]));
    expect(redcap.map).toEqual({ house: hash });
    expect(redcap.uploads).toEqual(['House.png']);
  });

  it('keeps the current files when an imported protocol file is not saved', async () => {
    const redcap = new FakeRedcap();
    const hash = await redcap.store(PICTURE);
    redcap.map = { house: hash };
    redcap.protocol = JSON.stringify({
      ...createEmptyProtocol({ name: 'Older protocol' }),
      assetManifest: {
        house: { name: 'House', type: 'image', source: 'house-1234.png' },
      },
    });
    const editor = await open(redcap);

    redcap.refuseNextSave = true;
    await expect(
      replaceWorkingCopy(editor, {
        protocol: {
          ...createEmptyProtocol({ name: 'Imported' }),
          assetManifest: {
            house: {
              id: 'house',
              name: 'House',
              type: 'image',
              source: 'house.png',
            },
          },
        },
        assets: [
          {
            id: 'house',
            name: 'house.png',
            data: new Blob([new TextEncoder().encode('another picture')]),
          },
        ],
        names: null,
      }),
    ).rejects.toThrow('REDCap refused the save.');

    await writeManifest(editor, {
      house: { name: 'The house', type: 'image', source: 'house-1234.png' },
    });
    expect(redcap.map).toEqual({ house: hash });
  });
});
