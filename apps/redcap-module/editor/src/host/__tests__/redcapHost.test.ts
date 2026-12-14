import { Predicate, Redacted } from 'effect';
import { afterEach, describe, expect, it } from 'vitest';

import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder/host/protocolSections';
import {
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import { sectionId } from '@codaco/studio-sync/taxonomy';

import type { DictionaryRow } from '../../../../host/src/redcap/dictionary.ts';
import type { LoadResponse, Status } from '../../redcap/actions.ts';
import type { Names } from '../../redcap/names.ts';
import {
  addLocales,
  removeLocale,
  setLocalizedStrings,
  type LocaleOperationResult,
} from '../../translations/localeOperations.ts';
import { isReadableProtocol } from '../../translations/readableProtocol.ts';
import { openRedcapEditor, type RedcapEditor } from '../client.ts';
import { replaceWorkingCopy } from '../importProtocol.ts';
import type { RedcapCall } from '../redcapProject.ts';

const PID = 42;
const PROTOCOL_ID = `redcap-${PID}`;
const EGO = sectionId({ kind: 'codebookEgo' });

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

type Saved = Readonly<{
  revision: number;
  protocol: Record<string, unknown>;
  rows: DictionaryRow[];
  names: Names;
}>;

const parse = (value: unknown): unknown => JSON.parse(String(value));

class FakeRedcap {
  revision = 0;
  protocol: string | null = null;
  names: Names | null = null;
  readonly saves: Saved[] = [];
  readonly projectFields = ['record_id', 'consent_given'];

  get last(): Saved {
    const saved = this.saves.at(-1);
    if (saved === undefined) throw new Error('nothing was saved');
    return saved;
  }

  call: RedcapCall = <T>(action: string, payload = {}) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- stands in for parentFrame.ts `call`, which names the answer the same way
    Promise.resolve(this.answer(action, payload) as T);

  answer(action: string, payload: Record<string, unknown>): unknown {
    switch (action) {
      case 'architect-load':
        return {
          names: this.names,
          revision: this.revision,
          protocol: this.protocol,
          maxRequestBytes: null,
          startFrom: null,
          resources: {},
          upload: { url: '', chunkBytes: 0, csrf: '' },
          hostInstrument: 'consent',
          status: status(this.revision),
          projectFields: this.projectFields,
        } satisfies LoadResponse;
      case 'architect-fields':
        return { fields: this.projectFields };
      case 'architect-status':
        return { status: status(this.revision) };
      case 'architect-save':
        return this.save(payload);
      default:
        throw new Error(`unexpected action ${action}`);
    }
  }

  save(payload: Record<string, unknown>) {
    if (payload.revision !== this.revision)
      return { conflict: true, revision: this.revision };
    const protocol = parse(payload.protocol);
    const rows = parse(payload.rows);
    const sent = parse(payload.names);
    if (
      !Predicate.isObject(protocol) ||
      !Array.isArray(rows) ||
      !Predicate.isObject(sent)
    )
      return { error: 'Bad protocol.' };
    this.names = merge(this.names, sent);
    this.revision += 1;
    this.protocol = String(payload.protocol);
    this.saves.push({
      revision: this.revision,
      protocol,
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the rows the editor generated, as sent
      rows: rows as DictionaryRow[],
      names: structuredClone(this.names),
    });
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
}

function merge(stored: Names | null, sent: Record<string, unknown>): Names {
  const names: Names = structuredClone(
    stored ?? { variables: {}, types: {}, scopes: {}, codes: {}, fields: {} },
  );
  const keep = (target: Record<string, unknown>, from: unknown): void => {
    if (!Predicate.isObject(from)) return;
    for (const [key, value] of Object.entries(from))
      if (!(key in target)) target[key] = value;
  };
  keep(names.variables, sent.variables);
  keep(names.types, sent.types);
  keep((names.scopes ??= {}), sent.scopes);
  keep((names.fields ??= {}), sent.fields);
  const codes = (names.codes ??= {});
  if (Predicate.isObject(sent.codes))
    for (const [id, byValue] of Object.entries(sent.codes))
      keep((codes[id] ??= {}), byValue);
  return names;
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
  });
  editors.push(editor);
  return editor;
}

let requests = 0;
const requestId = () => `request-${++requests}`;

async function failure(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('the call succeeded');
}

async function sectionOf(
  editor: RedcapEditor,
  id: ReturnType<typeof sectionId>,
): Promise<SectionDoc> {
  const { document } = await editor.adapter.rpcCall('GetSection', {
    protocolId: PROTOCOL_ID,
    sectionId: id,
  });
  return Redacted.value(document);
}

async function submit(
  editor: RedcapEditor,
  id: ReturnType<typeof sectionId>,
  document: SectionDoc,
) {
  const { revision } = await editor.adapter.rpcCall('AcquireLock', {
    protocolId: PROTOCOL_ID,
    sectionId: id,
  });
  const result = await editor.adapter.rpcCall('Submit', {
    protocolId: PROTOCOL_ID,
    sectionId: id,
    requestId: requestId(),
    document: Redacted.make(document),
    revision,
  });
  await editor.adapter.rpcCall('ReleaseLock', {
    protocolId: PROTOCOL_ID,
    sectionId: id,
  });
  return result;
}

const egoWith = (variables: Record<string, unknown>): SectionDoc => ({
  variables,
});

const fieldOf = (redcap: FakeRedcap, variableId: string) =>
  redcap.last.names.fields?.[`ego:var:${variableId}`];

const rowFields = (redcap: FakeRedcap) =>
  redcap.last.rows.map((row) => row.field_name);

describe('the REDCap host', () => {
  it('opens a project without a protocol by saving a new one', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);

    expect(redcap.revision).toBe(1);
    expect(redcap.last.protocol.name).toBe('A REDCap project');
    const { sectionIds } = await editor.adapter.rpcCall('ListSections', {
      protocolId: PROTOCOL_ID,
    });
    expect(sectionIds).toContain(STAGE_ORDER_SECTION);
    const order = await sectionOf(editor, STAGE_ORDER_SECTION);
    expect(order.stages).toHaveLength(1);
  });

  it('answers only for the project’s own protocol', async () => {
    const editor = await open(new FakeRedcap());

    const error = await failure(
      editor.adapter.rpcCall('ListSections', { protocolId: 'redcap-7' }),
    );
    expect(error).toMatchObject({ _tag: 'ProtocolNotFound' });
  });

  it('saves a write into REDCap before it becomes a revision', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const age = createProtocolObjectId();

    const { revision } = await submit(
      editor,
      EGO,
      egoWith({ [age]: { name: 'age', type: 'number' } }),
    );

    expect(revision.sequence).toBe(2n);
    expect(redcap.revision).toBe(2);
    const field = fieldOf(redcap, age);
    expect(field).toBeDefined();
    expect(rowFields(redcap)).toContain(field);
    expect(redcap.last.protocol.codebook).toMatchObject({
      ego: { variables: { [age]: { name: 'age' } } },
    });
  });

  it('creates a stage in front of the finish stage, and refuses to move one after it', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const [finish] = (await sectionOf(editor, STAGE_ORDER_SECTION))
      .stages as string[];

    const created = await editor.adapter.rpcCall('Create', {
      protocolId: PROTOCOL_ID,
      requestId: requestId(),
      kind: 'stage',
      document: Redacted.make({
        type: 'Information',
        label: { en: 'Welcome' },
        content: { en: 'Welcome to the study.' },
      }),
      position: 5,
    });

    const order = (await sectionOf(editor, STAGE_ORDER_SECTION))
      .stages as string[];
    expect(order[1]).toBe(finish);
    expect(created.sectionId).toBe(
      sectionId({ kind: 'stage', stageId: order[0] ?? '' }),
    );
    expect(redcap.last.protocol.stages).toHaveLength(2);

    const error = await failure(
      submit(editor, STAGE_ORDER_SECTION, { stages: order.toReversed() }),
    );
    expect(error).toMatchObject({ _tag: 'InvalidShape' });
    expect(redcap.revision).toBe(2);
  });

  it('refuses to delete the interview’s last finish stage', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const [finish = ''] = (await sectionOf(editor, STAGE_ORDER_SECTION))
      .stages as string[];

    const error = await failure(
      editor.adapter.rpcCall('Delete', {
        protocolId: PROTOCOL_ID,
        sectionId: sectionId({ kind: 'stage', stageId: finish }),
      }),
    );
    expect(error).toMatchObject({ _tag: 'ReferencesRemain' });
    expect(redcap.revision).toBe(1);
  });

  it('keeps a field’s REDCap name through a rename, and never gives a deleted one out again', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const age = createProtocolObjectId();

    await submit(
      editor,
      EGO,
      egoWith({ [age]: { name: 'age', type: 'number' } }),
    );
    const field = fieldOf(redcap, age);
    expect(field).toBeDefined();

    await submit(
      editor,
      EGO,
      egoWith({ [age]: { name: 'age_in_years', type: 'number' } }),
    );
    expect(fieldOf(redcap, age)).toBe(field);
    expect(rowFields(redcap)).toContain(field);

    await editor.adapter.rpcCall('RefactorDeleteVariable', {
      protocolId: PROTOCOL_ID,
      subject: { entity: 'ego' },
      variableId: age,
    });
    expect(rowFields(redcap)).not.toContain(field);

    const again = createProtocolObjectId();
    await submit(
      editor,
      EGO,
      egoWith({ [again]: { name: 'age', type: 'number' } }),
    );
    const recreated = fieldOf(redcap, again);
    expect(recreated).toBeDefined();
    expect(recreated).not.toBe(field);
    expect(rowFields(redcap)).toContain(recreated);
    expect(redcap.last.names.fields?.[`ego:var:${age}`]).toBe(field);
  });

  it('keeps the names REDCap stored when the protocol is opened again', async () => {
    const redcap = new FakeRedcap();
    const first = await open(redcap);
    const age = createProtocolObjectId();
    await submit(
      first,
      EGO,
      egoWith({ [age]: { name: 'age', type: 'number' } }),
    );
    const field = fieldOf(redcap, age);

    const second = await open(redcap);
    const ego = await sectionOf(second, EGO);
    await submit(second, EGO, {
      ...ego,
      variables: {
        ...(Predicate.isObject(ego.variables) ? ego.variables : {}),
        [createProtocolObjectId()]: { name: 'height', type: 'number' },
      },
    });

    expect(fieldOf(redcap, age)).toBe(field);
    expect(rowFields(redcap)).toContain(field);
  });

  it('makes a window read-only once another window has saved', async () => {
    const redcap = new FakeRedcap();
    const one = await open(redcap);
    const two = await open(redcap);
    const age = createProtocolObjectId();

    await submit(one, EGO, egoWith({ [age]: { name: 'age', type: 'number' } }));
    expect(redcap.revision).toBe(2);

    const held = await two.adapter.rpcCall('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
    });
    const refused = await failure(
      two.adapter.rpcCall('Submit', {
        protocolId: PROTOCOL_ID,
        sectionId: EGO,
        requestId: requestId(),
        revision: held.revision,
        document: Redacted.make(
          egoWith({
            [createProtocolObjectId()]: { name: 'mine', type: 'text' },
          }),
        ),
      }),
    );
    expect(refused).toMatchObject({ _tag: 'NotLockHolder' });
    expect(redcap.revision).toBe(2);
    expect(two.project.getState().conflict).toBe(true);

    const lock = await two.adapter.rpcCall('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
    });
    expect(lock.lock).toBe('readOnly');
    const created = await failure(
      two.adapter.rpcCall('Create', {
        protocolId: PROTOCOL_ID,
        requestId: requestId(),
        kind: 'stage',
        document: Redacted.make({
          type: 'Information',
          label: { en: 'Late' },
          content: { en: 'Late' },
        }),
      }),
    );
    expect(created).toMatchObject({ _tag: 'SectionsLocked' });
    expect(redcap.revision).toBe(2);
  });

  it('notices another window’s save from REDCap’s status', async () => {
    const redcap = new FakeRedcap();
    const one = await open(redcap);
    const two = await open(redcap);

    await submit(
      one,
      EGO,
      egoWith({ [createProtocolObjectId()]: { name: 'age', type: 'number' } }),
    );
    await two.project.poll();

    expect(two.project.getState().conflict).toBe(true);
    const lock = await two.adapter.rpcCall('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
    });
    expect(lock.lock).toBe('readOnly');
  });

  it('answers a retried write without saving it twice', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const held = await editor.adapter.rpcCall('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
    });
    const write = {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
      requestId: requestId(),
      revision: held.revision,
      document: Redacted.make(
        egoWith({
          [createProtocolObjectId()]: { name: 'age', type: 'number' },
        }),
      ),
    };

    const first = await editor.adapter.rpcCall('Submit', write);
    const retried = await editor.adapter.rpcCall('Submit', write);

    expect(retried.revision).toEqual(first.revision);
    expect(redcap.saves).toHaveLength(2);
  });
});

describe('a change to the protocol’s languages', () => {
  const change =
    (operation: (protocol: CurrentProtocol) => LocaleOperationResult) =>
    (protocol: Readonly<Record<string, unknown>>) => {
      if (!isReadableProtocol(protocol))
        return { status: 'refuse' as const, refusal: 'unreadable' };
      const result = operation(protocol);
      return result.ok
        ? { status: 'write' as const, protocol: result.protocol }
        : { status: 'refuse' as const, refusal: result.reason };
    };

  it('is saved into REDCap as one write', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const before = redcap.saves.length;

    const added = await editor.rewrite(
      change((protocol) => addLocales(protocol, ['fr'])),
    );

    expect(added).toEqual({ status: 'written' });
    expect(redcap.saves).toHaveLength(before + 1);
    expect(redcap.last.protocol.localization).toMatchObject({
      locales: ['en', 'fr'],
    });
  });

  it('writes a translation, and removes it with its language', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    await editor.rewrite(change((protocol) => addLocales(protocol, ['fr'])));
    const [stageId] = (await sectionOf(editor, STAGE_ORDER_SECTION))
      .stages as string[];
    const finish = sectionId({ kind: 'stage', stageId: stageId ?? '' });
    const label = (await sectionOf(editor, finish)).label;
    expect(label).toHaveProperty('fr');

    await editor.rewrite(
      change((protocol) =>
        setLocalizedStrings(protocol, [
          {
            path: ['stages', 0, 'label'],
            value: { ...(label as Record<string, string>), fr: 'Merci' },
          },
        ]),
      ),
    );
    expect(redcap.last.protocol.stages).toMatchObject([
      { label: { fr: 'Merci' } },
    ]);

    await editor.rewrite(change((protocol) => removeLocale(protocol, 'fr')));
    expect(redcap.last.protocol.localization).toMatchObject({
      locales: ['en'],
    });
    expect((await sectionOf(editor, finish)).label).not.toHaveProperty('fr');
  });

  it('refuses a change that would remove the default language', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    const before = redcap.saves.length;

    const removed = await editor.rewrite(
      change((protocol) => removeLocale(protocol, 'en')),
    );

    expect(removed).toEqual({ status: 'refused', refusal: 'default-locale' });
    expect(redcap.saves).toHaveLength(before);
  });

  it('refuses a change to a section an editor holds', async () => {
    const editor = await open(new FakeRedcap());
    await editor.adapter.rpcCall('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: SETTINGS_SECTION,
    });

    const added = await editor.rewrite(
      change((protocol) => addLocales(protocol, ['de'])),
    );

    expect(added).toMatchObject({ status: 'held' });
  });

  it('imports a protocol file after a write already asked for', async () => {
    const redcap = new FakeRedcap();
    const editor = await open(redcap);
    await editor.adapter.rpcCall('AcquireLock', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
    });
    const { revision } = await editor.adapter.rpcCall('GetSection', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
    });

    const written = editor.adapter.rpcCall('Submit', {
      protocolId: PROTOCOL_ID,
      sectionId: EGO,
      requestId: requestId(),
      document: Redacted.make(egoWith({})),
      revision,
    });
    const imported = replaceWorkingCopy(editor, {
      protocol: createEmptyProtocol({ name: 'Imported' }),
      assets: [],
      names: null,
    });
    await Promise.all([written, imported]);

    expect(editor.project.conflict).toBe(false);
    expect(redcap.last.protocol.name).toBe('Imported');
  });
});
