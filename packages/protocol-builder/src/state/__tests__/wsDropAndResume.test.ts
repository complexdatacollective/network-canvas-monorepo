import { Redacted, Schema } from 'effect';
import { afterEach, describe, expect, it } from 'vitest';

import type { ProtocolEvent } from '@codaco/protocol-builder-core/contract/schemas';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { sectionsFromProtocol } from '../../testing/host/sectionsFromProtocol.ts';
import {
  createWebSocketHost,
  type WebSocketHost,
} from '../../testing/host/websocketHost.ts';
import { fixtureStageId } from '../../testing/protocolFixture.ts';
import { streamProtocolEvents } from '../channel.ts';

/** A fresh idempotency key: every write below is its own intent. */
let writes = 0;
const nextRequestId = (): string => `write-${++writes}`;

const FIXTURE: Record<string, unknown> = allInterfaces;
const INFORMATION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('information-1'),
});
const EGO_FORM = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('ego-form-1'),
});

const isEnglishLabel = Schema.is(Schema.Struct({ 'en-US': Schema.String }));

const WRITER = {
  sessionId: 'writer-session',
  userId: 'writer',
  displayName: 'Grace',
};

let served: WebSocketHost | undefined;

afterEach(async () => {
  await served?.close();
  served = undefined;
});

async function until(
  predicate: () => boolean,
  what: string,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('a protocol stream over a socket that drops mid-stream', () => {
  it('delivers every revision exactly once and in order across the drop', async () => {
    served = await createWebSocketHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    const { host, adapter, dropConnection } = served;

    const labels: string[] = [];
    const revisions: bigint[] = [];
    const controller = new AbortController();
    const collect = (event: ProtocolEvent) => {
      if (event.type !== 'revision') return;
      if (event.sectionId !== INFORMATION) return;
      revisions.push(event.revision.sequence);
      const label =
        event.document === undefined
          ? undefined
          : Redacted.value(event.document).label;
      if (isEnglishLabel(label)) labels.push(label['en-US']);
    };
    const channel = streamProtocolEvents(
      adapter,
      host.protocolId,
      collect,
      controller.signal,
    );

    const writer = host.asCollaborator(WRITER);
    const held = await writer.rpcCall('AcquireLock', {
      protocolId: host.protocolId,
      sectionId: INFORMATION,
    });
    const write = async (label: string) => {
      await writer.rpcCall('Submit', {
        protocolId: host.protocolId,
        requestId: nextRequestId(),
        sectionId: INFORMATION,
        document: Redacted.make({
          ...Redacted.value(held.document),
          label: { 'en-US': label },
        }),
        revision: held.revision,
      });
    };

    await write('before-1');
    await write('before-2');
    await until(() => labels.length === 2, 'the first two revisions');

    dropConnection();
    await write('during-1');
    await write('during-2');
    await write('after-1');

    await until(() => labels.length === 5, 'the revisions across the drop');
    // Nothing more should arrive: a resume that replays from the wrong cursor
    // would deliver a revision twice.
    await new Promise((resolve) => setTimeout(resolve, 300));

    controller.abort();
    await channel;

    expect(labels).toEqual([
      'before-1',
      'before-2',
      'during-1',
      'during-2',
      'after-1',
    ]);
    expect(revisions).toEqual(revisions.toSorted((a, b) => (a < b ? -1 : 1)));
    expect(new Set(revisions).size).toBe(revisions.length);
  });

  it('leaves the lock a client holds where it is when the socket drops', async () => {
    served = await createWebSocketHost({
      sections: sectionsFromProtocol(FIXTURE),
    });
    const { host, adapter, dropConnection } = served;

    const held = await adapter.rpcCall('AcquireLock', {
      protocolId: host.protocolId,
      sectionId: INFORMATION,
    });
    const labels: string[] = [];
    const controller = new AbortController();
    const channel = streamProtocolEvents(
      adapter,
      host.protocolId,
      (event) => {
        if (event.type !== 'revision') return;
        const label =
          event.document === undefined
            ? undefined
            : Redacted.value(event.document).label;
        if (isEnglishLabel(label)) labels.push(label['en-US']);
      },
      controller.signal,
    );

    // Another section, written to tell the channel apart from a channel that
    // is merely quiet: the one under test holds the lock this test is about.
    const writer = host.asCollaborator(WRITER);
    const other = await writer.rpcCall('AcquireLock', {
      protocolId: host.protocolId,
      sectionId: EGO_FORM,
    });
    const write = async (label: string) => {
      await writer.rpcCall('Submit', {
        protocolId: host.protocolId,
        requestId: nextRequestId(),
        sectionId: EGO_FORM,
        document: Redacted.make({
          ...Redacted.value(other.document),
          label: { 'en-US': label },
        }),
        revision: other.revision,
      });
    };
    await write('before the drop');
    await until(() => labels.includes('before the drop'), 'the first revision');

    dropConnection();
    await write('after the drop');
    await until(
      () => labels.includes('after the drop'),
      'the revision after the drop',
    );

    // The watch has been torn down and resumed on a new socket; the editor
    // behind it never stopped holding its draft, so its save is still taken.
    const written = await adapter.rpcCall('Submit', {
      protocolId: host.protocolId,
      requestId: nextRequestId(),
      sectionId: INFORMATION,
      document: Redacted.make({
        ...Redacted.value(held.document),
        label: { 'en-US': 'Saved after the drop' },
      }),
      revision: held.revision,
    });
    expect(written.revision.sequence).toBeGreaterThan(held.revision.sequence);

    controller.abort();
    await channel;
  });
});
