import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  planCommitResources,
  planOperation,
} from '@codaco/protocol-builder-core/planning/operationPlans';
import {
  planCreate,
  planDeleteStage,
} from '@codaco/protocol-builder-core/planning/sectionPlans';
import { contentHash } from '@codaco/protocol-builder-core/sections/apply';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import { prisma } from '~/lib/db';

import {
  applyToDraft,
  type Draft,
  planContextOf,
  readDraft,
  readEventsAfter,
  redoDraft,
  undoDraft,
  undoState,
} from '../draftStore';
import {
  acquireLease,
  answerLeaseRequest,
  readLease,
  releaseLease,
  requestLease,
} from '../lease';
import type { Editor, Person } from '../types';
import {
  ada,
  ben,
  clearDrafts,
  createDraft,
  expireLease,
  makeIdle,
} from './draftFixture';

vi.mock('server-only', () => ({}));

const LINEAGE = 'study';
const STAGE_ID = '0b5c1a52-6a3e-4c0e-9d0e-4f1f3f0b7a11';
const STAGE = sectionId({ kind: 'stage', stageId: STAGE_ID });
const KEY_VALUE = 'a-secret-key-value';

let requests = 0;
const nextRequest = () => `request-${(requests += 1)}`;

const take = async (person: Person) => {
  const outcome = await acquireLease(LINEAGE, person, { takeOver: true });
  if (outcome.status !== 'acquired') throw new Error(outcome.status);
  return outcome.editor;
};

const rename = (editor: Editor, name: string, requestId = nextRequest()) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'apply',
    requestId,
    plan: (draft) =>
      planOperation(
        planContextOf(draft),
        { type: 'setDetails', name },
        String(draft.sequence),
      ),
  });

const createStage = (editor: Editor) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'create',
    requestId: nextRequest(),
    plan: (draft) =>
      planCreate(planContextOf(draft), {
        kind: 'stage',
        document: {
          type: 'Information',
          label: 'Welcome',
          content: { en: 'Welcome.' },
        },
        position: 0,
        assetEntries: {
          picture: { type: 'image', name: 'Picture', source: 'picture.png' },
        },
        nextId: () => STAGE_ID,
      }),
  });

const commitAsset = (editor: Editor, assetId: string) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'apply',
    requestId: nextRequest(),
    plan: (draft) => ({
      ...planCommitResources(planContextOf(draft), {
        [assetId]: { type: 'image', name: assetId, source: `${assetId}.png` },
      }),
      assets: [`key-${assetId}`],
    }),
  });

const removeAsset = (editor: Editor, assetId: string) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'apply',
    requestId: nextRequest(),
    plan: (draft) => {
      const { [assetId]: _removed, ...rest } =
        draft.sections[ASSETS_SECTION]?.document ?? {};
      return { status: 'ok', writes: [[ASSETS_SECTION, rest] as const] };
    },
  });

const createAsset = (assetId: string, value?: string) =>
  prisma.asset.create({
    data: {
      key: `key-${assetId}`,
      assetId,
      name: assetId,
      type: value === undefined ? 'image' : 'apikey',
      url: '',
      size: 0,
      value,
    },
  });

const undo = (editor: Editor, requestId = nextRequest()) =>
  undoDraft({ lineageId: LINEAGE, editor, requestId });
const redo = (editor: Editor, requestId = nextRequest()) =>
  redoDraft({ lineageId: LINEAGE, editor, requestId });

const read = async (): Promise<Draft> => {
  const draft = await readDraft(LINEAGE);
  if (!draft) throw new Error('No draft');
  return draft;
};

const documentsNow = async () => planContextOf(await read()).documents;
const eventCount = () => prisma.protocolDraftEvent.count();
const connectedAssets = async () =>
  (await read()).assets.map(({ assetId }) => assetId);

let editor: Editor;

beforeEach(async () => {
  await clearDrafts();
  await createDraft(LINEAGE);
  editor = await take(ada);
});

describe('readDraft', () => {
  it('is null without a draft, and for a draft without sections', async () => {
    expect(await readDraft('missing')).toBeNull();
    await prisma.protocolDraft.create({ data: { lineageId: 'published' } });
    expect(await readDraft('published')).toBeNull();
  });

  it('gives the assets without the value of an API key', async () => {
    await createAsset('map', KEY_VALUE);
    await prisma.protocolDraft.update({
      where: { lineageId: LINEAGE },
      data: { assets: { connect: { key: 'key-map' } } },
    });
    const { assets } = await read();
    expect(assets).toMatchObject([{ assetId: 'map', type: 'apikey' }]);
    expect(assets[0]).not.toHaveProperty('value');
  });
});

describe('applyToDraft', () => {
  it('stores the sections, the name and one event', async () => {
    const before = await documentsNow();
    const outcome = await rename(editor, 'Renamed');
    const after = await read();
    const settings = after.sections[SETTINGS_SECTION];

    expect(outcome).toEqual({
      status: 'applied',
      result: {
        revision: {
          sequence: 1n,
          contentHash: contentHash(settings?.document ?? {}),
        },
        changedSections: [SETTINGS_SECTION],
      },
    });
    expect(after).toMatchObject({ name: 'Renamed', sequence: 1n });
    expect(settings).toMatchObject({
      sequence: '1',
      document: { name: 'Renamed' },
    });
    expect(after.sections[STAGE_ORDER_SECTION]?.sequence).toBe('0');
    expect(Math.abs(after.updatedAt.getTime() - Date.now())).toBeLessThan(5000);
    expect(await readEventsAfter(LINEAGE, 0n)).toEqual({
      events: [
        {
          sequence: 1n,
          operation: 'apply',
          changes: [
            {
              sectionId: SETTINGS_SECTION,
              before: before[SETTINGS_SECTION],
              after: settings?.document,
            },
          ],
          authorName: 'ada',
          createdAt: after.updatedAt,
        },
      ],
      sequence: 1n,
      gap: false,
    });
  });

  it('gives a repeated request its first result', async () => {
    const first = await rename(editor, 'First', 'same');
    await rename(editor, 'Second');
    expect(await rename(editor, 'First', 'same')).toEqual({
      ...first,
      status: 'repeated',
    });
    expect(await read()).toMatchObject({ name: 'Second', sequence: 2n });
  });

  it('writes once when the same request arrives four times at once', async () => {
    const outcomes = await Promise.all(
      Array.from({ length: 4 }, () => rename(editor, 'Once', 'same')),
    );
    expect(outcomes.map(({ status }) => status).toSorted()).toEqual([
      'applied',
      'repeated',
      'repeated',
      'repeated',
    ]);
    expect((await read()).sequence).toBe(1n);
    expect(await eventCount()).toBe(1);
  });

  it('gives 20 writes at once 20 sequences without a gap', async () => {
    const outcomes = await Promise.all(
      Array.from({ length: 20 }, (_, index) => rename(editor, `Name ${index}`)),
    );
    expect(new Set(outcomes.map(({ status }) => status))).toEqual(
      new Set(['applied']),
    );
    const { events, sequence, gap } = await readEventsAfter(LINEAGE, 0n);
    expect({ sequence, gap }).toEqual({ sequence: 20n, gap: false });
    // Each write saw the one before it.
    for (const [index, { changes }] of events.entries()) {
      if (index === 0) continue;
      expect(changes[0]?.before).toEqual(events[index - 1]?.changes[0]?.after);
    }
  });

  it('refuses a write after the lease was lost, but still repeats an earlier one', async () => {
    const first = await rename(editor, 'First', 'same');
    await expireLease(LINEAGE);
    expect(await rename(editor, 'Expired')).toMatchObject({
      status: 'leaseLost',
      lease: { holder: null },
    });

    await take(ben);
    expect(await rename(editor, 'Late')).toMatchObject({
      status: 'leaseLost',
      lease: { holder: { username: 'ben', isYou: false } },
    });
    expect(await read()).toMatchObject({ name: 'First', sequence: 1n });
    expect(await rename(editor, 'First', 'same')).toEqual({
      ...first,
      status: 'repeated',
    });
  });

  it('counts as activity', async () => {
    await makeIdle(LINEAGE, 11);
    await rename(editor, 'Active');
    expect((await readLease(LINEAGE, ben)).canStartNow).toBe(false);
  });

  it('does not give one person the result of another', async () => {
    await rename(editor, 'First', 'same');
    await expireLease(LINEAGE);
    expect(await rename(await take(ben), 'Second', 'same')).toEqual({
      status: 'requestIdTaken',
    });
    expect((await read()).name).toBe('First');
  });

  it('says when the protocol was deleted', async () => {
    await prisma.protocolDraft.delete({ where: { lineageId: LINEAGE } });
    expect(await rename(editor, 'Late')).toEqual({ status: 'noDraft' });
    expect(await undo(editor)).toEqual({ status: 'noDraft' });
  });

  it('writes nothing for a plan that refuses', async () => {
    const before = await read();
    const missing = sectionId({ kind: 'stage', stageId: 'missing' });
    expect(
      await applyToDraft({
        lineageId: LINEAGE,
        editor,
        operation: 'delete',
        requestId: nextRequest(),
        plan: (draft) => planDeleteStage(planContextOf(draft), 'missing'),
      }),
    ).toEqual({
      status: 'refused',
      refusal: { status: 'notFound', sectionId: missing },
    });
    expect(await read()).toEqual(before);
    expect(await eventCount()).toBe(0);
  });

  it('writes nothing for an unchanged Apply, and gives the sequence of the protocol', async () => {
    await createStage(editor);
    const before = await read();
    const settings = before.sections[SETTINGS_SECTION];
    expect(settings?.sequence).toBe('0');

    expect(await rename(editor, 'Study')).toEqual({
      status: 'applied',
      result: {
        revision: {
          sequence: 1n,
          contentHash: contentHash(settings?.document ?? {}),
        },
        changedSections: [],
      },
    });
    expect(await read()).toEqual(before);
    expect(await eventCount()).toBe(1);
  });

  it('refuses a write that was made for another sequence', async () => {
    await rename(editor, 'First');
    const plan = vi.fn(() => ({ status: 'ok', writes: [] }));
    const request = {
      lineageId: LINEAGE,
      editor,
      operation: 'replace' as const,
      plan,
    };
    expect(
      await applyToDraft({
        ...request,
        requestId: nextRequest(),
        expectedSequence: 0n,
      }),
    ).toEqual({ status: 'changed', sequence: 1n });
    expect(plan).not.toHaveBeenCalled();
    expect(
      await applyToDraft({
        ...request,
        requestId: nextRequest(),
        expectedSequence: 1n,
      }),
    ).toMatchObject({ status: 'applied' });
  });

  it('never stores or returns the value of an API key', async () => {
    const entry = { type: 'apikey', name: 'Map', value: KEY_VALUE };
    const outcome = await applyToDraft({
      lineageId: LINEAGE,
      editor,
      operation: 'apply',
      requestId: nextRequest(),
      plan: (draft) =>
        planCommitResources(planContextOf(draft), { map: entry }),
    });
    await removeAsset(editor, 'map');
    await undo(editor);

    const { sections } = await read();
    expect(sections[ASSETS_SECTION]?.document).toEqual({
      map: { type: 'apikey', name: 'Map' },
    });
    expect(outcome).toMatchObject({
      result: {
        revision: {
          contentHash: contentHash({ map: { type: 'apikey', name: 'Map' } }),
        },
      },
    });
    const [stored] = await prisma.$queryRaw<{ json: string }[]>`
      SELECT (SELECT string_agg(d::text, '') FROM "ProtocolDraft" d)
          || (SELECT string_agg(e::text, '') FROM "ProtocolDraftEvent" e)
          AS json`;
    expect(stored?.json).toContain('apikey');
    expect(stored?.json).not.toContain(KEY_VALUE);
  });
});

describe('a plan with three sections', () => {
  it('is one event, and one undo and redo', async () => {
    const before = await documentsNow();
    expect(await createStage(editor)).toMatchObject({
      status: 'applied',
      result: {
        sectionId: STAGE,
        revision: { sequence: 1n },
        changedSections: [STAGE, STAGE_ORDER_SECTION, ASSETS_SECTION],
      },
    });
    const after = await read();
    expect(after.sections[STAGE]?.document).toMatchObject({ id: STAGE_ID });
    expect(await eventCount()).toBe(1);

    expect(await undo(editor)).toMatchObject({
      status: 'applied',
      result: {
        revision: { sequence: 2n },
        changedSections: [STAGE, STAGE_ORDER_SECTION, ASSETS_SECTION],
        canUndo: false,
        canRedo: true,
      },
    });
    expect(await documentsNow()).toEqual(before);

    expect(await redo(editor)).toMatchObject({
      status: 'applied',
      result: { revision: { sequence: 3n }, canUndo: true, canRedo: false },
    });
    expect(await documentsNow()).toEqual(planContextOf(after).documents);
  });
});

describe('deleting an Anonymisation stage', () => {
  it('stops encrypting the attributes, and one undo restores both', async () => {
    const node = sectionId({ kind: 'codebookNode', typeId: 'person' });
    const seeded = await applyToDraft({
      lineageId: LINEAGE,
      editor,
      operation: 'create',
      requestId: nextRequest(),
      plan: ({ sections }) => ({
        status: 'ok',
        writes: [
          [STAGE, { id: STAGE_ID, type: 'Anonymisation', label: 'Privacy' }],
          [
            STAGE_ORDER_SECTION,
            {
              stages: [
                STAGE_ID,
                ...Object.keys(sections).flatMap((id) => {
                  const ref = parseSectionId(id);
                  return ref.kind === 'stage' ? [ref.stageId] : [];
                }),
              ],
            },
          ],
          [
            node,
            {
              name: 'Person',
              variables: {
                alias: { name: 'alias', type: 'text', encrypted: true },
              },
            },
          ],
        ],
      }),
    });
    expect(seeded.status).toBe('applied');
    const before = await documentsNow();

    expect(
      await applyToDraft({
        lineageId: LINEAGE,
        editor,
        operation: 'delete',
        requestId: nextRequest(),
        plan: (draft) => planDeleteStage(planContextOf(draft), STAGE_ID),
      }),
    ).toMatchObject({ status: 'applied' });
    const after = await documentsNow();
    expect(after[STAGE]).toBeUndefined();
    expect(after[node]).toEqual({
      name: 'Person',
      variables: { alias: { name: 'alias', type: 'text' } },
    });

    expect(await undo(editor)).toMatchObject({ status: 'applied' });
    expect(await documentsNow()).toEqual(before);
  });
});

describe('undo and redo', () => {
  const nameNow = async () => (await read()).name;

  it('go back and forward, and a new write forgets the redo', async () => {
    await rename(editor, 'One');
    await rename(editor, 'Two');
    await undo(editor);
    expect(await nameNow()).toBe('One');
    await undo(editor);
    expect(await nameNow()).toBe('Study');
    expect(await undo(editor)).toEqual({ status: 'nothing' });

    await redo(editor);
    expect(await nameNow()).toBe('One');
    expect(await undoState(LINEAGE, ada)).toEqual({
      canUndo: true,
      canRedo: true,
    });

    await rename(editor, 'Three');
    expect(await redo(editor)).toEqual({ status: 'nothing' });
    expect(await undoState(LINEAGE, ada)).toEqual({
      canUndo: true,
      canRedo: false,
    });
    await undo(editor);
    expect(await nameNow()).toBe('One');
  });

  it('leave no unpublished changes when they lead back to the published content', async () => {
    const changes = async () => {
      const { sequence, cleanSequence } = await read();
      return sequence - cleanSequence;
    };
    await rename(editor, 'One');
    await rename(editor, 'Two');
    await undo(editor);
    expect(await changes()).toBe(3n);
    await undo(editor);
    expect(await changes()).toBe(0n);

    await redo(editor);
    expect(await changes()).toBe(1n);
    await undo(editor);
    expect(await changes()).toBe(0n);
    expect(await nameNow()).toBe('Study');
  });

  it('are made once for a repeated request', async () => {
    await rename(editor, 'One');
    await rename(editor, 'Two');
    const first = await undo(editor, 'same');
    expect(await undo(editor, 'same')).toEqual({
      ...first,
      status: 'repeated',
    });
    expect(await nameNow()).toBe('One');
  });

  it('reach only the changes made since the person took over', async () => {
    await rename(editor, 'By Ada');
    await makeIdle(LINEAGE, 11);
    const benEditor = await take(ben);

    expect(await undoState(LINEAGE, ben)).toEqual({
      canUndo: false,
      canRedo: false,
    });
    expect(await undo(benEditor)).toEqual({ status: 'nothing' });

    await rename(benEditor, 'By Ben');
    await undo(benEditor);
    expect(await nameNow()).toBe('By Ada');
    expect(await undo(benEditor)).toEqual({ status: 'nothing' });
    expect(await nameNow()).toBe('By Ada');
  });

  it('are not offered to anybody without the lease', async () => {
    await rename(editor, 'One');
    const nothing = { canUndo: false, canRedo: false };
    expect(await undoState(LINEAGE, ben)).toEqual(nothing);
    expect(await undoState(LINEAGE, { ...ada, tabId: 'ada-2' })).toEqual(
      nothing,
    );
    expect(await undoState(LINEAGE, ada)).toMatchObject({ canUndo: true });

    await expireLease(LINEAGE);
    expect(await undoState(LINEAGE, ada)).toEqual(nothing);
    expect(await undo(editor)).toMatchObject({ status: 'leaseLost' });
    expect(await nameNow()).toBe('One');
  });

  it('are not possible when an event since then is no longer stored', async () => {
    await rename(editor, 'One');
    await rename(editor, 'Two');
    await prisma.protocolDraftEvent.deleteMany({ where: { sequence: 1n } });
    expect(await undo(editor)).toEqual({ status: 'nothing' });
    expect(await nameNow()).toBe('Two');
  });
});

describe('readEventsAfter', () => {
  it('gives the later events, or says that there is a gap', async () => {
    await rename(editor, 'One');
    await rename(editor, 'Two');
    await rename(editor, 'Three');
    const sequences = async (after: bigint) => {
      const { events, gap } = await readEventsAfter(LINEAGE, after);
      return gap ? 'gap' : events.map(({ sequence }) => sequence);
    };
    expect(await sequences(1n)).toEqual([2n, 3n]);
    expect(await sequences(3n)).toEqual([]);
    expect(await sequences(4n)).toBe('gap');

    await prisma.protocolDraftEvent.deleteMany({
      where: { sequence: { lte: 2n } },
    });
    expect(await sequences(1n)).toBe('gap');
    expect(await sequences(2n)).toEqual([3n]);

    await prisma.protocolDraft.delete({ where: { lineageId: LINEAGE } });
    expect(await sequences(0n)).toBe('gap');
  });
});

describe('the assets of a draft', () => {
  const releasedFiles = async () =>
    (await prisma.unreferencedFile.findMany({ orderBy: { key: 'asc' } })).map(
      ({ key }) => key,
    );

  beforeEach(async () => {
    await prisma.unreferencedFile.deleteMany();
    await createAsset('picture');
    await createAsset('other');
  });

  it('stay connected while an undo or a redo can bring them back', async () => {
    await commitAsset(editor, 'picture');
    expect(await connectedAssets()).toEqual(['picture']);
    await removeAsset(editor, 'picture');
    expect(await connectedAssets()).toEqual(['picture']);

    await undo(editor);
    await undo(editor);
    expect((await documentsNow())[ASSETS_SECTION]).toEqual({});
    expect(await connectedAssets()).toEqual(['picture']);
    await redo(editor);
    expect((await documentsNow())[ASSETS_SECTION]).toHaveProperty('picture');
    expect(await connectedAssets()).toEqual(['picture']);
    expect(await releasedFiles()).toEqual([]);
  });

  it('stay connected when the person removes one that an earlier editor added', async () => {
    await commitAsset(editor, 'picture');
    await expireLease(LINEAGE);
    const benEditor = await take(ben);

    await removeAsset(benEditor, 'picture');
    expect((await documentsNow())[ASSETS_SECTION]).toEqual({});
    expect(await connectedAssets()).toEqual(['picture']);

    await undo(benEditor);
    expect((await documentsNow())[ASSETS_SECTION]).toHaveProperty('picture');
    expect(await connectedAssets()).toEqual(['picture']);
  });

  it('are deleted by the write that makes them unreachable', async () => {
    await commitAsset(editor, 'picture');
    await undo(editor);
    expect(await connectedAssets()).toEqual(['picture']);

    await commitAsset(editor, 'other');
    expect(await connectedAssets()).toEqual(['other']);
    expect(await prisma.asset.count()).toBe(1);
    expect(await releasedFiles()).toEqual(['key-picture']);
  });

  it.each([
    {
      cause: 'the editor leaves',
      end: () => releaseLease(LINEAGE, editor),
    },
    {
      cause: 'another person starts after the lease expired',
      end: async () => {
        await expireLease(LINEAGE);
        await take(ben);
      },
    },
    {
      cause: 'the same person starts again after the lease expired',
      end: async () => {
        await expireLease(LINEAGE);
        await take(ada);
      },
    },
    {
      cause: 'the editor hands the draft over',
      end: async () => {
        const { request } = await requestLease(LINEAGE, ben);
        if (!request) throw new Error('There is no request');
        await answerLeaseRequest(LINEAGE, editor, request, 'handOver');
      },
    },
  ])(
    'are deleted when $cause, except those that the draft uses',
    async ({ end }) => {
      await commitAsset(editor, 'picture');
      await commitAsset(editor, 'other');
      await removeAsset(editor, 'picture');

      await end();

      expect(await connectedAssets()).toEqual(['other']);
      expect(await prisma.asset.findMany({ select: { key: true } })).toEqual([
        { key: 'key-other' },
      ]);
      expect(await releasedFiles()).toEqual(['key-picture']);
    },
  );

  it('stay while the same person goes on in another tab', async () => {
    await commitAsset(editor, 'picture');
    await removeAsset(editor, 'picture');

    const elsewhere = await take({ ...ada, tabId: 'ada-2' });
    expect(await connectedAssets()).toEqual(['picture']);
    await undo(elsewhere);
    expect((await documentsNow())[ASSETS_SECTION]).toHaveProperty('picture');
    expect(await releasedFiles()).toEqual([]);
  });

  it('stay in storage while a version or another draft uses them', async () => {
    await commitAsset(editor, 'picture');
    await commitAsset(editor, 'other');
    await createDraft('copy');
    await prisma.protocolDraft.update({
      where: { lineageId: 'copy' },
      data: { assets: { connect: { key: 'key-picture' } } },
    });
    await prisma.protocol.create({
      data: {
        hash: 'hash',
        name: 'Study',
        schemaVersion: 9,
        lastModified: new Date(),
        stages: [],
        codebook: {},
        assets: { connect: { key: 'key-other' } },
      },
    });
    await removeAsset(editor, 'picture');
    await removeAsset(editor, 'other');

    await releaseLease(LINEAGE, editor);

    expect(await connectedAssets()).toEqual([]);
    expect(await prisma.asset.count()).toBe(2);
    expect(await releasedFiles()).toEqual([]);
  });

  it('are deleted once when two drafts stop using them at the same time', async () => {
    await createDraft('copy');
    await commitAsset(editor, 'picture');
    await removeAsset(editor, 'picture');
    await prisma.protocolDraft.update({
      where: { lineageId: 'copy' },
      data: { assets: { connect: { key: 'key-picture' } } },
    });

    await Promise.all([
      releaseLease(LINEAGE, editor),
      acquireLease('copy', ben, { takeOver: false }),
    ]);

    expect(await releasedFiles()).toEqual(['key-picture']);
  });
});
