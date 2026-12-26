import { Redacted } from 'effect';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { planOperation } from '@codaco/protocol-builder-core/planning/operationPlans';
import {
  SETTINGS_SECTION,
  STAGE_ORDER_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { prisma } from '~/lib/db';

import { applyToDraft, planContextOf, readDraft } from '../draftStore';
import { acquireLease, renewLease } from '../lease';
import type { Editor } from '../types';
import { watchDraft } from '../watchDraft';
import { ada, clearDrafts, createDraft, expireLease } from './draftFixture';

vi.mock('server-only', () => ({}));

const LINEAGE = 'study';
const STAGE = sectionId({
  kind: 'stage',
  stageId: '0b5c1a52-6a3e-4c0e-9d0e-4f1f3f0b7a11',
});

let editor: Editor;
let requests = 0;

const rename = (name: string) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'apply',
    requestId: `request-${(requests += 1)}`,
    plan: (draft) =>
      planOperation(
        planContextOf(draft),
        { type: 'setDetails', name },
        String(draft.sequence),
      ),
  });

const setStage = (document: Record<string, unknown> | undefined) =>
  applyToDraft({
    lineageId: LINEAGE,
    editor,
    operation: 'apply',
    requestId: `request-${(requests += 1)}`,
    plan: () => ({
      status: 'ok',
      writes: [
        [STAGE, document],
        [STAGE_ORDER_SECTION, { order: document ? ['a'] : [] }],
      ] as const,
    }),
  });

const watch = async (since?: string) => {
  const events = await watchDraft({ lineageId: LINEAGE, since });
  if (!events) throw new Error('no draft');
  return events;
};

const revisionsOf = (events: Awaited<ReturnType<typeof watch>>) =>
  events.filter((event) => event.type === 'revision');

beforeEach(async () => {
  await clearDrafts();
  await createDraft(LINEAGE);
  const lease = await acquireLease(LINEAGE, ada, { takeOver: false });
  if (lease.status !== 'acquired') throw new Error(lease.status);
  editor = lease.editor;
});

describe('watchDraft', () => {
  it('gives exactly one presence event when nothing is new', async () => {
    await expect(watch('0')).resolves.toEqual([
      {
        type: 'presence',
        present: [
          {
            sessionId: 'ada:ada-1',
            userId: 'ada',
            displayName: Redacted.make('ada'),
            mode: 'editing',
          },
        ],
      },
    ]);
  });

  it('names the section that the editor has open, and nobody without a lease', async () => {
    await renewLease(LINEAGE, editor, { active: true, openSectionId: STAGE });
    expect(await watch('0')).toMatchObject([
      { present: [{ userId: 'ada', sectionId: STAGE }] },
    ]);

    await expireLease(LINEAGE);
    expect(await watch('0')).toEqual([{ type: 'presence', present: [] }]);
  });

  it('gives two writes in order, with rising cursors', async () => {
    await rename('First');
    await rename('Second');

    expect(revisionsOf(await watch('0'))).toMatchObject([
      {
        sectionId: SETTINGS_SECTION,
        revision: { sequence: 1n },
        cursor: '1',
      },
      {
        sectionId: SETTINGS_SECTION,
        revision: { sequence: 2n },
        cursor: '2',
      },
    ]);
    expect(revisionsOf(await watch('1'))).toHaveLength(1);
  });

  it('gives the cursor of a write only with its last section', async () => {
    await setStage({ type: 'Information' });

    const [stage, order] = revisionsOf(await watch('0'));
    expect(stage?.document).toEqual(Redacted.make({ type: 'Information' }));
    expect(stage).not.toHaveProperty('cursor');
    expect(order).toMatchObject({ cursor: '1' });
  });

  it('gives a deleted section without a document', async () => {
    await setStage({ type: 'Information' });
    await setStage(undefined);

    const [stage] = revisionsOf(await watch('1'));
    expect(stage).toMatchObject({ sectionId: STAGE });
    expect(stage).not.toHaveProperty('document');
  });

  it.each([
    ['there is no position', undefined],
    ['the position is not one of this draft', '99'],
    ['the position is not a number', 'elsewhere'],
  ])('gives every section and a cursor when %s', async (_name, since) => {
    await setStage({ type: 'Information' });
    await setStage(undefined);

    const revisions = revisionsOf(await watch(since));

    const draft = await readDraft(LINEAGE);
    const current = Object.keys(draft?.sections ?? {});
    expect(
      revisions
        .filter((event) => event.document !== undefined)
        .map((event) => event.sectionId)
        .toSorted(),
    ).toEqual(current.toSorted());
    expect(
      revisions.filter((event) => event.document === undefined),
    ).toMatchObject([{ sectionId: STAGE, revision: { sequence: 2n } }]);
    expect(revisions.at(-1)?.cursor).toBe('2');
  });

  it('gives every section when some changes are no longer stored', async () => {
    await rename('First');
    await rename('Second');
    await prisma.protocolDraftEvent.deleteMany({ where: { sequence: 1n } });

    const draft = await readDraft(LINEAGE);
    expect(revisionsOf(await watch('0'))).toHaveLength(
      Object.keys(draft?.sections ?? {}).length,
    );
  });

  it('stores nothing', async () => {
    await rename('First');
    const before = await prisma.protocolDraftEvent.count();

    for (let call = 0; call < 100; call += 1) await watch('0');

    expect(await prisma.protocolDraftEvent.count()).toBe(before);
  });

  it('gives nothing for a protocol without a draft', async () => {
    await expect(
      watchDraft({ lineageId: 'unknown', since: undefined }),
    ).resolves.toBeNull();
    await expect(
      watchDraft({ lineageId: 'unknown', since: '0' }),
    ).resolves.toBeNull();
  });
});
