/*
 * A finished interview opens in its completed state (progressSync.ts,
 * completedState), even when its session has no finish time.
 *
 *   node --test host/scripts/finished.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { SessionSnapshot } from '@codaco/interview';

import { completedState } from '../src/progressSync.ts';

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the times are read
const session = {
  id: 'session',
  startTime: '2026-01-01T10:00:00.000Z',
  finishTime: null,
  lastUpdated: '2026-01-01T10:20:00.000Z',
} as unknown as SessionSnapshot;

test('a finished interview whose session has no finish time opens finished', () => {
  const finished = {
    finishTime: '2026-01-01T10:30:00+00:00',
    stageId: 'finish-stage',
  };
  assert.deepEqual(completedState(session, { status: '2', finished }), {
    session: { ...session, finishTime: finished.finishTime },
    finishStageId: 'finish-stage',
  });
});

test('a session that has a finish time keeps it', () => {
  const own = { ...session, finishTime: '2026-01-01T10:29:59.500Z' };
  const res = completedState(own, {
    status: '2',
    finished: { finishTime: '2026-01-01T10:30:00+00:00', stageId: null },
  });
  assert.equal(res.session.finishTime, own.finishTime);
});

test('an unfinished interview is left as it is', () => {
  assert.deepEqual(completedState(session, { status: '1' }), {
    session,
    finishStageId: null,
  });
});
