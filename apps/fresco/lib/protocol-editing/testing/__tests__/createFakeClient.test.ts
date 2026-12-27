import { Redacted } from 'effect';
import { describe, expect, it, vi } from 'vitest';

import { fixtureProtocol } from '@codaco/protocol-builder/testing/protocolFixture';

import type { LeaseView } from '../../viewModels';
import { createFakeClient } from '../createFakeClient';

const protocol = fixtureProtocol();
const RENAME = { type: 'setDetails', name: 'Renamed' } as const;
const FOLLOWING: LeaseView = {
  status: 'following',
  editor: { userId: 'ana', username: 'Ana María López' },
  tab: 'other-user',
  openStageId: null,
  savedAt: null,
  canStartNow: false,
  requested: false,
};

describe('createFakeClient', () => {
  it('stores a write while editing', async () => {
    const client = createFakeClient({ protocol });
    const host = client.host('draft');
    expect(await host.edit(RENAME)).toMatchObject({ status: 'saved' });
    expect(host.protocol.getSnapshot().protocol.name).toBe('Renamed');
  });

  it('denies a write while following', async () => {
    const client = createFakeClient({ protocol, lease: FOLLOWING });
    const host = client.host('draft');
    const outcome = await host.edit(RENAME);
    expect(outcome).toMatchObject({
      status: 'readOnly',
      reason: { kind: 'person' },
    });
    expect(
      outcome.status === 'readOnly' &&
        outcome.reason.kind === 'person' &&
        Redacted.value(outcome.reason.displayName),
    ).toBe('Ana María López');
    expect(host.protocol.getSnapshot().protocol.name).toBe(protocol.name);
  });

  it('denies a write to a version', async () => {
    const client = createFakeClient({ protocol });
    expect(await client.host('v2').edit(RENAME)).toEqual({
      status: 'readOnly',
      reason: { kind: 'publishedVersion', versionNumber: 2 },
    });
  });

  it('returns the place of the undone change', async () => {
    const host = createFakeClient({ protocol }).host('draft');
    host.links.navigate({ page: 'details' });
    await host.edit(RENAME);
    host.links.navigate({ page: 'stages' });
    expect(await host.history.undo()).toEqual({
      applied: true,
      movedTo: { page: 'details' },
    });
    expect(host.protocol.getSnapshot().protocol.name).toBe(protocol.name);
  });

  it('allows writes after a follower starts to edit, on the same protocol', async () => {
    const client = createFakeClient({ protocol });
    await client.host('draft').edit(RENAME);
    client.setLease({ ...FOLLOWING, canStartNow: true });
    const listener = vi.fn();
    client.lease.subscribe(listener);
    expect(await client.lease.startNow()).toEqual({ data: null, error: null });
    expect(listener).toHaveBeenCalledOnce();
    expect(client.lease.getSnapshot()).toEqual({
      status: 'editing',
      request: null,
    });
    const host = client.host('draft');
    expect(host.protocol.getSnapshot().protocol.name).toBe('Renamed');
    expect(
      await host.edit({ type: 'setDetails', name: 'Again' }),
    ).toMatchObject({ status: 'saved' });
  });

  it('hands the lease over only for the request that is there now', async () => {
    const request = {
      person: { userId: 'ben', username: 'Ben Okafor' },
      requestedAt: '2026-01-01T00:00:00.000Z',
    };
    const client = createFakeClient({
      protocol,
      lease: { status: 'editing', request },
    });
    await client.lease.answer({ ...request, requestedAt: 'earlier' }, true);
    expect(client.lease.getSnapshot()).toEqual({ status: 'editing', request });
    await client.lease.answer(request, true);
    expect(client.lease.getSnapshot()).toMatchObject({
      status: 'following',
      editor: request.person,
    });
  });

  it('refuses to publish a draft that changed after its review', async () => {
    const client = createFakeClient({ protocol });
    const review = await client.publish.review();
    if (review.data === null) throw new Error(review.error);
    const reviewedSequence = review.data.sequence;
    const input = { note: '', requestId: 'request' };
    await client.host('draft').edit(RENAME);
    expect(
      await client.publish.confirm({ ...input, reviewedSequence }),
    ).toEqual({ data: null, error: 'draft-changed' });
    expect(
      await client.publish.confirm({
        ...input,
        reviewedSequence: reviewedSequence + 1,
      }),
    ).toEqual({ data: { versionNumber: 1 }, error: null });
    client.setLease(FOLLOWING);
    expect(
      await client.publish.confirm({
        ...input,
        reviewedSequence: reviewedSequence + 1,
      }),
    ).toEqual({ data: null, error: 'not-editor' });
  });
});
