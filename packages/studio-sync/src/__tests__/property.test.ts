// The DB-backed lease/commit interleaving property. Each case is real
// Postgres traffic, so it runs fewer cases than the apply engine's pure
// properties in @codaco/protocol-builder-core.
import fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LeaseRejectedError } from '../server.ts';
import {
  assertLinearChain,
  dbAvailable,
  expireLease,
  makeDraft,
  makeServer,
  type RunTenant,
  type SyncFacade,
} from './helpers.ts';

describe.skipIf(!dbAvailable)(
  'lease/commit interleaving property (DB-backed, 25 schedules)',
  () => {
    let dispose: () => Promise<void>;
    let run: RunTenant;
    let server: SyncFacade;

    beforeAll(async () => {
      ({ run, server, dispose } = await makeServer('sync_property'));
    });

    afterAll(async () => {
      await dispose();
    });

    // Random schedules of two contenders (acquire, renew, commit, expire,
    // takeover) against one section, with a model tracking who SHOULD hold the
    // lease. Invariants: epochs never decrease; a commit under a stale
    // (owner, epoch) never succeeds; an expired-and-not-renewed lease never
    // accepts a commit; the manifest chain stays linear.
    const op = fc.constantFrom(
      'acquireA',
      'acquireB',
      'renewA',
      'renewB',
      'commitA',
      'commitB',
      'expire',
      'takeoverB',
    );

    it('holds every invariant on random schedules', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(op, { minLength: 5, maxLength: 25 }),
          async (ops) => {
            const draft = await makeDraft(server, {
              s: { label: 'x', prompts: [] },
            });
            type Holder = {
              who: 'A' | 'B';
              epoch: bigint;
              expired: boolean;
            } | null;
            let model: Holder = null;
            let lastEpoch = 0n;
            const leases = {
              A: null as bigint | null,
              B: null as bigint | null,
            };
            const seqs = { A: 1n, B: 1n };

            for (const o of ops) {
              if (o === 'expire') {
                await expireLease(run, draft, 's');
                if (model) model.expired = true;
              } else if (o === 'acquireA' || o === 'acquireB') {
                const who = o === 'acquireA' ? 'A' : 'B';
                const lease = await server.acquire(draft, 's', `tab-${who}`);
                // Same-owner re-acquire of an ACTIVE lease is idempotent
                // (same epoch); everything else succeeds only on a free or
                // expired lease and bumps the epoch. (Derived consts appear
                // only inside expressions, never as branch conditions — the
                // loop back-edge makes branch-narrowing over aliases of
                // `model` circular for the checker.)
                const shouldSucceed =
                  model === null || model.expired || model.who === who;
                expect(lease !== null).toBe(shouldSucceed);
                if (lease) {
                  const wasIdempotent =
                    model !== null && !model.expired && model.who === who;
                  expect(
                    wasIdempotent
                      ? lease.epoch === model?.epoch
                      : lease.epoch > lastEpoch ||
                          (model === null && lease.epoch === 1n),
                  ).toBe(true);
                  lastEpoch = lease.epoch;
                  leases[who] = lease.epoch;
                  model = { who, epoch: lease.epoch, expired: false };
                }
              } else if (o === 'takeoverB') {
                const lease = await server.takeover(draft, 's', 'tab-B');
                // takeover succeeds iff a lease row exists at all
                if (lease) {
                  expect(lease.epoch).toBeGreaterThan(lastEpoch);
                  lastEpoch = lease.epoch;
                  leases.B = lease.epoch;
                  model = { who: 'B', epoch: lease.epoch, expired: false };
                } else {
                  expect(model).toBeNull();
                }
              } else if (o === 'renewA' || o === 'renewB') {
                const who = o === 'renewA' ? 'A' : 'B';
                const epoch = leases[who];
                if (epoch === null) continue;
                const renewed = await server.renew(
                  draft,
                  's',
                  `tab-${who}`,
                  epoch,
                );
                const shouldSucceed =
                  model !== null &&
                  model.who === who &&
                  model.epoch === epoch &&
                  !model.expired;
                expect(renewed !== null).toBe(shouldSucceed);
              } else {
                const who = o === 'commitA' ? 'A' : 'B';
                const epoch = leases[who];
                if (epoch === null) continue;
                const shouldSucceed =
                  model !== null &&
                  model.who === who &&
                  model.epoch === epoch &&
                  !model.expired;
                try {
                  await server.commit({
                    draftId: draft,
                    sectionId: 's',
                    owner: `tab-${who}`,
                    epoch,
                    clientSeq: seqs[who],
                    commands: [
                      { op: 'set', key: 'label', value: `${who}-${seqs[who]}` },
                    ],
                  });
                  seqs[who] += 1n;
                  expect(shouldSucceed).toBe(true);
                } catch (err) {
                  expect(err).toBeInstanceOf(LeaseRejectedError);
                  expect(shouldSucceed).toBe(false);
                }
              }
            }
            await assertLinearChain(server, draft);
          },
        ),
        { numRuns: 25 },
      );
    }, 120_000);
  },
);
