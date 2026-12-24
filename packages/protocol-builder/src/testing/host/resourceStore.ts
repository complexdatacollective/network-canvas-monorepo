import { Redacted } from 'effect';
import { z } from 'zod';

import type {
  ResourceDescriptorSchema,
  ResourceGatewayFailureSchema,
  ResourceInspectionSchema,
  ResourcePreviewSchema,
  StageResourceInputSchema,
} from '@codaco/protocol-builder-core/contract/schemas';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';

import { readRosterFacts } from '../../resources/rosterFacts.ts';

type Descriptor = (typeof ResourceDescriptorSchema)['Type'];
type Failure = (typeof ResourceGatewayFailureSchema)['Type'];
type Inspection = (typeof ResourceInspectionSchema)['Type'];
type Preview = (typeof ResourcePreviewSchema)['Type'];
type ContractStageRequest =
  (typeof StageResourceInputSchema)['Type']['request'];
type StageRequest =
  | Exclude<ContractStageRequest, Readonly<{ kind: 'content' }>>
  | (Omit<
      Extract<ContractStageRequest, Readonly<{ kind: 'content' }>>,
      'bytes'
    > &
      Readonly<{ bytes: Blob }>);

export type ResourceOutcome<TData> =
  | Readonly<{ status: 'ok'; data: TData }>
  | Readonly<{ status: 'failed'; failure: Failure }>;

/** A discard has nothing to answer with, so its success is the status alone. */
export type DiscardOutcome =
  | Readonly<{ status: 'ok' }>
  | Readonly<{ status: 'failed'; failure: Failure }>;

/**
 * Whose staging a call is asking about: the edit that imported the file, in
 * the session that imported it. Neither alone is the unit — one session can
 * have a codebook dialog open over a stage editor, and two sessions are two
 * principals.
 */
export type EditScope = Readonly<{ sessionId: string; editId: string }>;

type StagedResult = Readonly<{ descriptor: Descriptor }>;

type StagedEntry = Readonly<{
  owner: EditScope;
  descriptor: Descriptor;
  /** The name the manifest will record these bytes under, once promoted. */
  contentName?: string;
  bytes?: Blob;
  secret?: Redacted.Redacted;
}>;

function failure(
  reason: Failure['reason'],
  message: string,
  resourceId?: string,
): ResourceOutcome<never> {
  return {
    status: 'failed',
    failure: {
      reason,
      message,
      retryable: reason === 'unavailable' || reason === 'promotion-failed',
      ...(resourceId === undefined ? {} : { resourceId }),
    },
  };
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Everything one edit's staging requests are keyed under. */
function editPrefix(scope: EditScope): string {
  return `${scope.sessionId}\u0000${scope.editId}\u0000`;
}

/** A staging request's identity: whose it is, what it asked for, and its id. */
function requestKey(scope: EditScope, kind: string, requestId: string): string {
  return `${editPrefix(scope)}${kind}\u0000${requestId}`;
}

function sameEdit(owner: EditScope, scope: EditScope): boolean {
  return owner.sessionId === scope.sessionId && owner.editId === scope.editId;
}

/** What staging answers with: the descriptor, never the bytes. */
function stagedResult(entry: StagedEntry): StagedResult {
  return { descriptor: entry.descriptor };
}

/**
 * The name a promoted file is committed under: its content, and the extension
 * of the file the researcher picked.
 *
 * Content-addressed because the caller's filename is not unique — two edits
 * importing different pictures both called `portrait.png` would otherwise
 * commit one set of bytes under both manifest entries, silently changing an
 * asset an earlier stage already names. The extension is kept so a host
 * serving the file, or an export reading it back, still knows what it is.
 */
async function contentName(bytes: Blob, source: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    await bytes.arrayBuffer(),
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  const dot = source.lastIndexOf('.');
  return `${hex}${dot > 0 ? source.slice(dot).toLowerCase() : ''}`;
}

function descriptorFromManifestEntry(
  id: string,
  entry: Record<string, unknown>,
): Descriptor | undefined {
  const kind = entry.type;
  const name = entry.name;
  if (typeof kind !== 'string' || typeof name !== 'string') return undefined;
  const parsed = KindSchema.safeParse(kind);
  if (!parsed.success) return undefined;
  return {
    id,
    kind: parsed.data,
    name: Redacted.make(name),
    status: 'committed',
    ...(typeof entry.source === 'string'
      ? { source: Redacted.make(entry.source) }
      : {}),
  };
}

const KindSchema = z.enum([
  'audio',
  'geojson',
  'image',
  'network',
  'video',
  'apikey',
]);

/**
 * Staged resources for the in-memory host: bytes and secrets an edit imported,
 * kept until its submit promotes them or its cancel drops them.
 *
 * Every staged entry belongs to one edit in one session, and no procedure
 * reaches another edit's: a protocol has as many edits open as it has editors,
 * and an editor may have two of its own, so staging keyed by anything wider
 * would let one cancel take away the file another was about to submit.
 * Committed resources are the protocol's and are shared by everyone.
 */
export class InMemoryResourceStore {
  readonly #staged = new Map<string, StagedEntry>();
  readonly #byRequest = new Map<string, string>();
  /**
   * Staging attempts that have not settled yet, by request key.
   *
   * Registered before the digest is awaited, because that await is long enough
   * for a second attempt of the same intent to arrive: a client whose socket
   * dropped mid-upload retries under the request id it used the first time,
   * and the host is still hashing that first attempt's bytes. Both would
   * otherwise miss the record below and import the file twice, leaving the
   * researcher with two staged copies and the retry holding the id of the one
   * its submit will not promote.
   */
  readonly #staging = new Map<string, Promise<ResourceOutcome<StagedResult>>>();
  /**
   * Attempts whose edit discarded its staging while they were in flight. The
   * file belongs to an edit that is over, so it is refused rather than
   * inserted behind the discard that was meant to drop it.
   */
  readonly #cancelled = new Set<string>();
  /**
   * What staging knew about each promoted resource. The asset manifest records
   * a name, a type and a source; the MIME type and the size are the host's to
   * keep, and a committed image previewed as `application/octet-stream` is one
   * a media element can refuse to play.
   */
  readonly #committed = new Map<string, Descriptor>();
  /** Committed bytes, by the `source` the manifest names them under. */
  readonly #content: Map<string, Blob>;
  readonly #nextId: () => string;

  constructor(nextId: () => string, content: Readonly<Record<string, Blob>>) {
    this.#nextId = nextId;
    this.#content = new Map(Object.entries(content));
  }

  /** The committed bytes that the manifest names `source`. */
  content(source: string): Blob | undefined {
    return this.#content.get(source);
  }

  /** Commits bytes that no edit staged; answers with their `source`. */
  async commitContent(bytes: Blob, fileName: string): Promise<string> {
    const source = await contentName(bytes, fileName);
    this.#content.set(source, bytes);
    return source;
  }

  /** Commits the bytes of a manifest entry that has a `source` already. */
  restoreContent(source: string, bytes: Blob): void {
    this.#content.set(source, bytes);
  }

  /** A staged entry, if this edit is the one that staged it. */
  #owned(scope: EditScope, resourceId: string): StagedEntry | undefined {
    const entry = this.#staged.get(resourceId);
    return entry !== undefined && sameEdit(entry.owner, scope)
      ? entry
      : undefined;
  }

  stagedDescriptors(scope: EditScope): Descriptor[] {
    return [...this.#staged.values()]
      .filter((entry) => sameEdit(entry.owner, scope))
      .map((entry) => entry.descriptor);
  }

  committedDescriptors(assets: SectionDoc): Descriptor[] {
    const descriptors: Descriptor[] = [];
    for (const [id, entry] of Object.entries(assets)) {
      if (!isRecord(entry)) continue;
      const descriptor = this.#committedDescriptor(id, entry);
      if (descriptor !== undefined) descriptors.push(descriptor);
    }
    return descriptors;
  }

  stage(
    scope: EditScope,
    requestId: string,
    request: StageRequest,
  ): Promise<ResourceOutcome<StagedResult>> {
    // The kind is part of the key because the contract asks only that a
    // request id be stable across a retry of one intent, not that it be unique
    // across the pickers an editor has open: a secret answered with an earlier
    // upload's descriptor is a resource the submit cannot promote.
    const key = requestKey(scope, request.kind, requestId);
    const existingId = this.#byRequest.get(key);
    const existing =
      existingId === undefined ? undefined : this.#staged.get(existingId);
    if (existing !== undefined) {
      return Promise.resolve({ status: 'ok', data: stagedResult(existing) });
    }
    // The same intent, still running. Answered with that attempt rather than
    // started again, so one import is one staged file however many times a
    // client that lost its answer asks.
    const running = this.#staging.get(key);
    if (running !== undefined) return running;
    const started = this.#import(scope, key, request).finally(() => {
      this.#staging.delete(key);
      this.#cancelled.delete(key);
    });
    this.#staging.set(key, started);
    return started;
  }

  async #import(
    scope: EditScope,
    key: string,
    request: StageRequest,
  ): Promise<ResourceOutcome<StagedResult>> {
    if (request.kind === 'content' && request.bytes.size === 0) {
      // An empty file promotes into a manifest entry an interview would try to
      // show: an image with no pixels, a roster with no network.
      return failure('invalid-content', 'that file is empty');
    }
    // Read before anything is minted, and the cancel checked after: a discard
    // that landed while these bytes were being hashed is one this file belongs
    // to.
    const named =
      request.kind === 'content'
        ? await contentName(request.bytes, Redacted.value(request.source))
        : undefined;
    if (this.#cancelled.has(key)) {
      // The edit gave up its staging while these bytes were being read.
      // Inserting the file now would leave the host holding an import behind a
      // cancel, which is the one thing a discard has to be able to promise.
      return failure(
        'not-found',
        'that edit discarded its staged files while this one was being read',
      );
    }
    const id = this.#nextId();
    const entry: StagedEntry =
      request.kind === 'secret'
        ? {
            owner: scope,
            descriptor: {
              id,
              kind: 'apikey',
              name: request.name,
              status: 'staged',
            },
            secret: request.value,
          }
        : {
            owner: scope,
            descriptor: {
              id,
              kind: request.contentKind,
              name: request.name,
              status: 'staged',
              source: request.source,
              byteLength: request.bytes.size,
              contentType: request.contentType,
            },
            ...(named === undefined ? {} : { contentName: named }),
            bytes: request.bytes,
          };
    this.#staged.set(id, entry);
    this.#byRequest.set(key, id);
    return { status: 'ok', data: stagedResult(entry) };
  }

  /**
   * The manifest entries for a promotion, or the reason it cannot be made.
   * Nothing here is committed: the protocol store writes these entries in the
   * submitting section's own revision, and only then is the promotion
   * completed, so a refused submit leaves staging as it was.
   */
  manifestFor(
    scope: EditScope,
    resourceIds: readonly string[],
  ): ResourceOutcome<
    Readonly<{ entries: Record<string, unknown>; promoted: Descriptor[] }>
  > {
    const entries: Record<string, unknown> = {};
    const promoted: Descriptor[] = [];
    for (const resourceId of resourceIds) {
      const entry = this.#owned(scope, resourceId);
      if (entry === undefined) {
        return failure('not-found', 'no such staged resource', resourceId);
      }
      if (entry.secret === undefined) {
        entries[resourceId] = {
          name: Redacted.value(entry.descriptor.name),
          type: entry.descriptor.kind,
          source: entry.contentName,
        };
      } else {
        entries[resourceId] = {
          name: Redacted.value(entry.descriptor.name),
          type: 'apikey',
          value: Redacted.value(entry.secret),
        };
      }
      promoted.push({
        ...entry.descriptor,
        status: 'committed',
        ...(entry.contentName === undefined
          ? {}
          : { source: Redacted.make(entry.contentName) }),
      });
    }
    return { status: 'ok', data: { entries, promoted } };
  }

  /**
   * Commits what a written section's promotion named: the bytes under the name
   * the manifest entries record, and the descriptors the host knows more about
   * than the manifest does. Called only once the section itself is written, so
   * a refused submit leaves staging as it was.
   */
  commitPromotion(
    promoted: readonly Descriptor[],
    resourceIds: readonly string[],
  ): void {
    for (const descriptor of promoted) {
      this.#committed.set(descriptor.id, descriptor);
    }
    for (const resourceId of resourceIds) {
      const entry = this.#staged.get(resourceId);
      if (entry?.bytes !== undefined && entry.contentName !== undefined) {
        this.#content.set(entry.contentName, entry.bytes);
      }
      this.#staged.delete(resourceId);
    }
  }

  /** Drops what this edit staged: one resource, or everything it holds. */
  discard(scope: EditScope, resourceId: string | undefined): DiscardOutcome {
    if (resourceId === undefined) {
      for (const [id, entry] of this.#staged) {
        if (sameEdit(entry.owner, scope)) this.#staged.delete(id);
      }
      for (const key of this.#byRequest.keys()) {
        if (key.startsWith(editPrefix(scope))) this.#byRequest.delete(key);
      }
      // An import this edit started but the host has not finished reading is
      // staging too: it is refused where it would have been inserted, so a
      // cancel drops the file whichever side of the digest it lands on.
      for (const key of this.#staging.keys()) {
        if (key.startsWith(editPrefix(scope))) this.#cancelled.add(key);
      }
      return { status: 'ok' };
    }
    if (this.#owned(scope, resourceId) === undefined) {
      return failure('not-found', 'no such staged resource', resourceId);
    }
    this.#staged.delete(resourceId);
    return { status: 'ok' };
  }

  /**
   * What a picker needs to know about a resource before a stage points at it.
   *
   * A network is read, not merely described: a roster the interview runtime
   * cannot load is one the researcher has to be told about while choosing a
   * different file is still what they would do, and the variable names and
   * counts a summary shows are in the bytes and nowhere else. Every other kind
   * is its descriptor.
   */
  async inspect(
    assets: SectionDoc,
    resourceId: string,
    scope: EditScope | undefined,
  ): Promise<ResourceOutcome<Inspection>> {
    const descriptor = this.#descriptor(assets, resourceId, scope);
    if (descriptor === undefined) {
      return failure('not-found', 'no such resource', resourceId);
    }
    if (descriptor.kind === 'apikey') {
      const value = this.#secretValue(assets, resourceId, scope);
      return {
        status: 'ok',
        data: { descriptor, ...(value === undefined ? {} : { value }) },
      };
    }
    if (descriptor.kind !== 'network') {
      return { status: 'ok', data: { descriptor } };
    }
    const bytes = this.#bytes(descriptor, resourceId, scope);
    if (bytes === undefined) {
      return failure(
        'not-found',
        'this host holds no bytes for that resource',
        resourceId,
      );
    }
    const roster = await readRosterFacts({
      bytes: new Uint8Array(await bytes.arrayBuffer()),
      contentType: descriptor.contentType ?? '',
      ...(descriptor.source === undefined
        ? {}
        : { source: Redacted.value(descriptor.source) }),
    });
    if ('unreadable' in roster) {
      return failure('invalid-content', roster.unreadable, resourceId);
    }
    return {
      status: 'ok',
      data: {
        descriptor,
        counts: roster.counts,
        variableNames: Redacted.make([...roster.variableNames]),
        columns: Redacted.make([...roster.columns]),
      },
    };
  }

  async preview(
    assets: SectionDoc,
    resourceId: string,
    scope: EditScope | undefined,
  ): Promise<ResourceOutcome<Preview>> {
    const descriptor = this.#descriptor(assets, resourceId, scope);
    if (descriptor === undefined) {
      return failure('not-found', 'no such resource', resourceId);
    }
    const bytes = this.#bytes(descriptor, resourceId, scope);
    if (bytes === undefined) {
      return failure(
        'not-found',
        'this host holds no bytes for that resource',
        resourceId,
      );
    }
    const contentType = descriptor.contentType ?? 'application/octet-stream';
    return {
      status: 'ok',
      data: {
        resourceId,
        url: Redacted.make(`data:${contentType};base64,${await base64(bytes)}`),
      },
    };
  }

  /**
   * An API key's own value: this edit's staged one, or the committed manifest
   * entry's. Every host writes it into the manifest at promotion, so a stage
   * editor can read it back and build the map the participant will see.
   */
  #secretValue(
    assets: SectionDoc,
    resourceId: string,
    scope: EditScope | undefined,
  ): Redacted.Redacted | undefined {
    const staged =
      scope === undefined ? undefined : this.#owned(scope, resourceId)?.secret;
    if (staged !== undefined) return staged;
    const entry = assets[resourceId];
    if (!isRecord(entry)) return undefined;
    return typeof entry.value === 'string'
      ? Redacted.make(entry.value)
      : undefined;
  }

  /** The bytes behind a resource: this edit's staged ones, or the committed. */
  #bytes(
    descriptor: Descriptor,
    resourceId: string,
    scope: EditScope | undefined,
  ): Blob | undefined {
    const staged =
      scope === undefined ? undefined : this.#owned(scope, resourceId)?.bytes;
    if (staged !== undefined) return staged;
    return descriptor.source === undefined
      ? undefined
      : this.#content.get(Redacted.value(descriptor.source));
  }

  #descriptor(
    assets: SectionDoc,
    resourceId: string,
    scope: EditScope | undefined,
  ): Descriptor | undefined {
    const staged =
      scope === undefined ? undefined : this.#owned(scope, resourceId);
    if (staged !== undefined) return staged.descriptor;
    const entry = assets[resourceId];
    return isRecord(entry)
      ? this.#committedDescriptor(resourceId, entry)
      : undefined;
  }

  /**
   * A committed resource as this host can describe it: what the manifest
   * records, and what only the host knows — the MIME type and size staging
   * supplied, or the bytes' own when they were seeded rather than staged.
   */
  #committedDescriptor(
    resourceId: string,
    entry: Record<string, unknown>,
  ): Descriptor | undefined {
    const descriptor = descriptorFromManifestEntry(resourceId, entry);
    if (descriptor === undefined) return undefined;
    const bytes =
      descriptor.source === undefined
        ? undefined
        : this.#content.get(Redacted.value(descriptor.source));
    const promoted = this.#committed.get(resourceId);
    const contentType =
      promoted?.contentType ??
      (bytes === undefined || bytes.type === '' ? undefined : bytes.type);
    const byteLength = promoted?.byteLength ?? bytes?.size;
    return {
      ...descriptor,
      ...(contentType === undefined ? {} : { contentType }),
      ...(byteLength === undefined ? {} : { byteLength }),
    };
  }
}
