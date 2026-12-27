import type {
  ResourceDescriptor,
  Revision,
} from '@codaco/protocol-builder-core/contract/schemas';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

/** What one write already did, for the retry that asks about it again. */
export type CompletedWrite = Readonly<{
  revision: Revision;
  /** The section a `create` minted, so a retry names the one it made. */
  createdSection?: ProtocolSectionId;
  promoted?: readonly ResourceDescriptor[];
}>;

export type WriteKey = Readonly<{
  /**
   * The caller's session, for a host that serves more than one: a request id
   * is promised to be stable across one client's retries, not unique across
   * clients. A host with a single session leaves it out.
   */
  sessionId?: string;
  operation:
    | 'submit'
    | 'create'
    | 'delete'
    | 'deleteVariable'
    | 'deleteEntityType'
    | 'setEdgeTypeDirection'
    | 'apply'
    | 'undo'
    | 'redo';
  requestId: string;
}>;

/**
 * The writes each request id has already made.
 *
 * Every write can carry a `requestId` that is stable across an uncertain
 * retry, so a client whose answer was lost calls again with the same one and
 * is told what that attempt wrote. Answering it is the whole of the retry: a
 * create that minted an id again would leave the protocol holding the stage
 * twice and tell the client about only one of them, and a submit written a
 * second time would make a revision nothing changed in — refused outright once
 * the editor had given its lock back, which turns a save that succeeded into
 * one the researcher is told to discard a draft over.
 *
 * The operation is part of the key for the reason the staging key carries the
 * request's kind: an id is promised to be stable across a retry of one intent,
 * not to be unique across the calls an editor makes.
 */
export class WriteLedger<Write = CompletedWrite> {
  readonly #completed = new Map<string, Write>();

  completed(key: WriteKey): Write | undefined {
    return this.#completed.get(indexOf(key));
  }

  record(key: WriteKey, write: Write): void {
    this.#completed.set(indexOf(key), write);
  }
}

// Encoded whole rather than joined with a separator: a session or request id
// is the client's own text and may hold any character a separator could be.
function indexOf(key: WriteKey): string {
  return JSON.stringify([key.sessionId ?? null, key.operation, key.requestId]);
}
