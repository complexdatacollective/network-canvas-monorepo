import { Predicate, Redacted } from 'effect';

import { createMessageError } from '@codaco/app-i18n/messages';
import {
  ResourceKindSchema,
  type ResourceDescriptor,
  type ResourceDiscardInputSchema,
  type ResourceDiscardResultSchema,
  type ResourceGatewayFailureSchema,
  type ResourceInspectionSchema,
  type ResourceListInputSchema,
  type ResourceListSchema,
  type ResourcePreviewSchema,
  type ResourceScopedInputSchema,
  type StagedResourceSchema,
  type StageResourceInputSchema,
} from '@codaco/protocol-builder-core/contract/schemas';
import {
  oversizeFileMessage,
  resourceFailureMessages,
} from '@codaco/protocol-builder/resources/resourceMessages';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import type {
  LoadResponse,
  ResourceLink,
  UploadTarget,
} from '../redcap/actions.ts';
import {
  assetSignature,
  mb,
  sha256Hex,
  uploadFile,
} from '../redcap/resourceFiles.ts';
import { readRosterFacts } from './rosterFacts.ts';

type Failure = typeof ResourceGatewayFailureSchema.Type;
type Inspection = typeof ResourceInspectionSchema.Type;
type Preview = typeof ResourcePreviewSchema.Type;
type StageRequest = (typeof StageResourceInputSchema.Type)['request'];

type Result<T> =
  | Readonly<{ status: 'ok'; data: T }>
  | Readonly<{ status: 'failed'; failure: Failure }>;

export type PlannedPromotion = Readonly<{
  entries: Readonly<Record<string, unknown>>;
  promoted: readonly ResourceDescriptor[];
}>;

export type RedcapResources = Readonly<{
  list(
    input: typeof ResourceListInputSchema.Type,
  ): Promise<Result<typeof ResourceListSchema.Type>>;
  stage(
    input: typeof StageResourceInputSchema.Type,
  ): Promise<Result<typeof StagedResourceSchema.Type>>;
  discard(
    input: typeof ResourceDiscardInputSchema.Type,
  ): Promise<typeof ResourceDiscardResultSchema.Type>;
  inspect(
    input: typeof ResourceScopedInputSchema.Type,
  ): Promise<Result<Inspection>>;
  preview(
    input: typeof ResourceScopedInputSchema.Type,
  ): Promise<Result<Preview>>;
  planPromotion(
    editId: string,
    resourceIds: readonly string[],
  ): Result<PlannedPromotion>;
  completePromotion(resourceIds: readonly string[]): void;
  savePayload(
    protocol: Readonly<Record<string, unknown>>,
  ): Promise<string | undefined>;
  saved(resources: string): void;
}>;

const MAX_FILE_BYTES = 100 * 1024 * 1024;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const UNREACHABLE = createMessageError(resourceFailureMessages.unreachable);

function failed(
  reason: Failure['reason'],
  message: string,
  resourceId?: string,
): Readonly<{ status: 'failed'; failure: Failure }> {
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

function storedSource(hash: string, filename: string): string {
  const dot = filename.lastIndexOf('.');
  const extension = dot > 0 ? filename.slice(dot).toLowerCase() : '';
  return /^\.[a-z0-9]{1,16}$/.test(extension) ? `${hash}${extension}` : hash;
}

function hashOfSource(source: unknown): string | undefined {
  if (typeof source !== 'string') return undefined;
  const dot = source.indexOf('.');
  const hash = dot === -1 ? source : source.slice(0, dot);
  return SHA256_HEX.test(hash) ? hash : undefined;
}

const isKind = (value: unknown): value is ResourceDescriptor['kind'] =>
  ResourceKindSchema.literals.some((kind) => kind === value);

type Scope = Readonly<{ editId: string }>;

type Staged = Readonly<{
  editId: string;
  descriptor: ResourceDescriptor;
  hash?: string;
  contentName?: string;
  secret?: Redacted.Redacted;
}>;

type Content = { blob?: Blob; link?: ResourceLink; stored: boolean };

const editPrefix = (editId: string) => `${editId}\u0000`;
const requestKey = (editId: string, kind: string, requestId: string) =>
  `${editPrefix(editId)}${kind}\u0000${requestId}`;

export type RedcapResourceOptions = Readonly<{
  call: <T>(action: string, payload?: Record<string, unknown>) => Promise<T>;
  loaded: LoadResponse;
  initialManifest: Readonly<Record<string, unknown>>;
  manifest: () => SectionDoc;
  send?: typeof fetch;
}>;

export class RedcapResourceStore implements RedcapResources {
  readonly #call: RedcapResourceOptions['call'];
  readonly #target: UploadTarget;
  readonly #manifest: () => SectionDoc;
  readonly #send: typeof fetch;
  readonly #hashById = new Map<string, string>();
  readonly #imported = new Map<string, string>();
  readonly #content = new Map<string, Content>();
  readonly #staged = new Map<string, Staged>();
  readonly #byRequest = new Map<string, string>();
  readonly #staging = new Map<
    string,
    Promise<Result<{ descriptor: ResourceDescriptor }>>
  >();
  readonly #cancelled = new Set<string>();
  readonly #objectUrls = new Map<string, string>();
  readonly #listeners = new Set<() => void>();
  #signature: string;
  #map: string;
  #pending: Readonly<{ signature: string; map: string }> | undefined;
  #note = '';

  constructor({
    call,
    loaded,
    initialManifest,
    manifest,
    send = (...args) => fetch(...args),
  }: RedcapResourceOptions) {
    this.#call = call;
    this.#target = loaded.upload;
    this.#manifest = manifest;
    this.#send = send;
    const links = loaded.protocol
      ? loaded.resources
      : (loaded.startFrom?.resources ?? loaded.resources);
    for (const [id, link] of Object.entries(links ?? {})) {
      this.#hashById.set(id, link.hash);
      this.#content.set(link.hash, { link, stored: true });
    }
    // A protocol started from the uploaded file has no REDCap map yet, so its first save must send one.
    const stored = loaded.resources ?? {};
    this.#signature = Object.entries(initialManifest).every(
      ([id, entry]) =>
        (Predicate.isObject(entry) && entry.type === 'apikey') ||
        stored[id] !== undefined,
    )
      ? assetSignature({ assetManifest: initialManifest })
      : '';
    this.#map = mapJson(
      Object.fromEntries(
        Object.entries(stored).map(([id, link]) => [id, link.hash]),
      ),
    );
  }

  get uploadNote(): string {
    return this.#note;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #setNote(note: string): void {
    this.#note = note;
    for (const listener of this.#listeners) listener();
  }

  list(
    input: typeof ResourceListInputSchema.Type,
  ): Promise<Result<typeof ResourceListSchema.Type>> {
    const resources = [
      ...this.#committedDescriptors(),
      ...(input.editId === undefined
        ? []
        : this.#stagedOf(input.editId).map(({ descriptor }) => descriptor)),
    ].filter(
      (descriptor) =>
        (input.kinds === undefined || input.kinds.includes(descriptor.kind)) &&
        (input.status === undefined || descriptor.status === input.status),
    );
    return Promise.resolve({ status: 'ok', data: { resources } });
  }

  stage(
    input: typeof StageResourceInputSchema.Type,
  ): Promise<Result<{ descriptor: ResourceDescriptor }>> {
    const key = requestKey(input.editId, input.request.kind, input.requestId);
    const existing = this.#staged.get(this.#byRequest.get(key) ?? '');
    if (existing !== undefined)
      return Promise.resolve({
        status: 'ok',
        data: { descriptor: existing.descriptor },
      });
    const running = this.#staging.get(key);
    if (running !== undefined) return running;
    const started = this.#import(
      { editId: input.editId },
      key,
      input.request,
    ).finally(() => {
      this.#staging.delete(key);
      this.#cancelled.delete(key);
    });
    this.#staging.set(key, started);
    return started;
  }

  async #import(
    scope: Scope,
    key: string,
    request: StageRequest,
  ): Promise<Result<{ descriptor: ResourceDescriptor }>> {
    const id = crypto.randomUUID();
    if (request.kind === 'secret') {
      const entry: Staged = {
        editId: scope.editId,
        descriptor: {
          id,
          kind: 'apikey',
          name: request.name,
          status: 'staged',
        },
        secret: request.value,
      };
      return this.#record(key, entry);
    }
    const bytes = Redacted.value(request.bytes);
    if (bytes.byteLength === 0)
      return failed('invalid-content', 'That file is empty.');
    if (bytes.byteLength > MAX_FILE_BYTES)
      return failed('too-large', oversizeFileMessage(MAX_FILE_BYTES));
    const blob = new Blob([new Uint8Array(bytes)], {
      type: request.contentType,
    });
    const hash = await sha256Hex(blob);
    if (this.#cancelled.has(key))
      return failed(
        'not-found',
        'That edit was closed while this file was being read.',
      );
    const content = this.#content.get(hash);
    this.#content.set(hash, {
      ...content,
      blob: content?.blob ?? blob,
      stored: content?.stored ?? false,
    });
    return this.#record(key, {
      editId: scope.editId,
      descriptor: {
        id,
        kind: request.contentKind,
        name: request.name,
        status: 'staged',
        source: request.source,
        byteLength: bytes.byteLength,
        contentType: request.contentType,
      },
      hash,
      contentName: storedSource(hash, Redacted.value(request.source)),
    });
  }

  #record(
    key: string,
    entry: Staged,
  ): Result<{ descriptor: ResourceDescriptor }> {
    this.#staged.set(entry.descriptor.id, entry);
    this.#byRequest.set(key, entry.descriptor.id);
    return { status: 'ok', data: { descriptor: entry.descriptor } };
  }

  discard(
    input: typeof ResourceDiscardInputSchema.Type,
  ): Promise<typeof ResourceDiscardResultSchema.Type> {
    const { editId, resourceId } = input;
    if (resourceId === undefined) {
      for (const { descriptor } of this.#stagedOf(editId))
        this.#drop(descriptor.id);
      for (const key of this.#byRequest.keys())
        if (key.startsWith(editPrefix(editId))) this.#byRequest.delete(key);
      for (const key of this.#staging.keys())
        if (key.startsWith(editPrefix(editId))) this.#cancelled.add(key);
      return Promise.resolve({ status: 'ok' });
    }
    if (this.#staged.get(resourceId)?.editId !== editId)
      return Promise.resolve(
        failed('not-found', 'That file was not imported here.', resourceId),
      );
    this.#drop(resourceId);
    return Promise.resolve({ status: 'ok' });
  }

  #drop(resourceId: string): void {
    const entry = this.#staged.get(resourceId);
    this.#staged.delete(resourceId);
    const hash = entry?.hash;
    if (hash === undefined) return;
    const content = this.#content.get(hash);
    const stillUsed =
      content?.link !== undefined ||
      [...this.#staged.values()].some((other) => other.hash === hash) ||
      Object.values(this.#manifest()).some(
        (value) =>
          Predicate.isObject(value) && hashOfSource(value.source) === hash,
      );
    if (stillUsed) return;
    this.#content.delete(hash);
    const url = this.#objectUrls.get(hash);
    if (url !== undefined) URL.revokeObjectURL(url);
    this.#objectUrls.delete(hash);
  }

  planPromotion(
    editId: string,
    resourceIds: readonly string[],
  ): Result<PlannedPromotion> {
    const entries: Record<string, unknown> = {};
    const promoted: ResourceDescriptor[] = [];
    for (const resourceId of resourceIds) {
      const entry = this.#staged.get(resourceId);
      if (entry === undefined || entry.editId !== editId)
        return failed(
          'not-found',
          'That file is no longer waiting to be saved.',
          resourceId,
        );
      const name = Redacted.value(entry.descriptor.name);
      entries[resourceId] =
        entry.secret === undefined
          ? { name, type: entry.descriptor.kind, source: entry.contentName }
          : { name, type: 'apikey', value: Redacted.value(entry.secret) };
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

  completePromotion(resourceIds: readonly string[]): void {
    for (const resourceId of resourceIds) {
      this.#staged.delete(resourceId);
      for (const [key, id] of this.#byRequest)
        if (id === resourceId) this.#byRequest.delete(key);
    }
  }

  async inspect(
    input: typeof ResourceScopedInputSchema.Type,
  ): Promise<Result<Inspection>> {
    const found = this.#find(input.resourceId, input.editId);
    if (found === undefined)
      return failed(
        'not-found',
        'This resource is not in the protocol.',
        input.resourceId,
      );
    const { descriptor } = found;
    if (descriptor.kind === 'apikey') {
      const value = found.secret ?? found.value;
      return {
        status: 'ok',
        data: { descriptor, ...(value === undefined ? {} : { value }) },
      };
    }
    if (descriptor.kind !== 'network')
      return { status: 'ok', data: { descriptor } };
    const bytes = await this.#bytes(found.hash);
    if (bytes === undefined)
      return failed('unavailable', UNREACHABLE, input.resourceId);
    if (bytes === null)
      return failed('not-found', missingFile(descriptor), input.resourceId);
    const roster = await readRosterFacts({
      bytes,
      contentType: descriptor.contentType ?? '',
      ...(descriptor.source === undefined
        ? {}
        : { source: Redacted.value(descriptor.source) }),
    });
    if ('unreadable' in roster)
      return failed('invalid-content', roster.unreadable, input.resourceId);
    return {
      status: 'ok',
      data: {
        descriptor,
        counts: roster.counts,
        variableNames: Redacted.make([...roster.variableNames]),
      },
    };
  }

  preview(
    input: typeof ResourceScopedInputSchema.Type,
  ): Promise<Result<Preview>> {
    const found = this.#find(input.resourceId, input.editId);
    if (found === undefined)
      return Promise.resolve(
        failed(
          'not-found',
          'This resource is not in the protocol.',
          input.resourceId,
        ),
      );
    const url = this.#urlOf(found.hash);
    if (url === undefined)
      return Promise.resolve(
        failed('not-found', missingFile(found.descriptor), input.resourceId),
      );
    return Promise.resolve({
      status: 'ok',
      data: { resourceId: input.resourceId, url: Redacted.make(url) },
    });
  }

  async savePayload(
    protocol: Readonly<Record<string, unknown>>,
  ): Promise<string | undefined> {
    const manifest = Predicate.isObject(protocol.assetManifest)
      ? protocol.assetManifest
      : {};
    const signature = assetSignature({ assetManifest: manifest });
    const map: Record<string, string> = {};
    const files = new Map<string, Readonly<{ blob: Blob; name: string }>>();
    for (const [id, entry] of Object.entries(manifest)) {
      if (!Predicate.isObject(entry) || entry.type === 'apikey') continue;
      const hash = this.#hashOf(id, entry);
      const content = hash === undefined ? undefined : this.#content.get(hash);
      // Left out of the map on purpose; publishing reports it as missing.
      if (hash === undefined || content === undefined) continue;
      if (!content.stored && content.blob === undefined) continue;
      map[id] = hash;
      if (!content.stored && content.blob !== undefined && !files.has(hash))
        files.set(hash, {
          blob: content.blob,
          name: typeof entry.name === 'string' ? fileName(entry) : hash,
        });
    }
    const json = mapJson(map);
    if (signature === this.#signature && json === this.#map) return undefined;
    if (files.size > 0) {
      const { missing } = await this.#call<{ missing: string[] }>(
        'architect-have',
        { hashes: [...files.keys()] },
      );
      const wanted = new Set(missing);
      try {
        for (const [hash, file] of files) {
          if (wanted.has(hash)) {
            const total = mb(file.blob.size);
            this.#setNote(`Uploading ${file.name} (${total} MB)…`);
            await uploadFile(
              this.#target,
              file.blob,
              hash,
              file.name,
              (sent) =>
                this.#setNote(
                  `Uploading ${file.name}: ${mb(sent)} of ${total} MB…`,
                ),
              this.#send,
            );
          }
          const content = this.#content.get(hash);
          if (content !== undefined) content.stored = true;
        }
      } finally {
        this.#setNote('');
      }
    }
    this.#pending = { signature, map: json };
    return json;
  }

  async adopt(
    files: readonly Readonly<{ id: string; data: Blob }>[],
  ): Promise<() => void> {
    const previous = new Map(this.#imported);
    for (const { id, data } of files) {
      const hash = await sha256Hex(data);
      const content = this.#content.get(hash);
      this.#content.set(hash, {
        ...content,
        blob: content?.blob ?? data,
        stored: content?.stored ?? false,
      });
      this.#imported.set(id, hash);
    }
    return () => {
      this.#imported.clear();
      for (const [id, hash] of previous) this.#imported.set(id, hash);
    };
  }

  saved(resources: string): void {
    if (this.#pending?.map !== resources) return;
    this.#signature = this.#pending.signature;
    this.#map = this.#pending.map;
    this.#pending = undefined;
  }

  #hashOf(id: string, entry: Readonly<Record<string, unknown>>) {
    return (
      this.#imported.get(id) ??
      hashOfSource(entry.source) ??
      this.#hashById.get(id)
    );
  }

  #stagedOf(editId: string): Staged[] {
    return [...this.#staged.values()].filter(
      (entry) => entry.editId === editId,
    );
  }

  #committedDescriptors(): ResourceDescriptor[] {
    return Object.entries(this.#manifest()).flatMap(([id, entry]) => {
      const descriptor = this.#committed(id, entry);
      return descriptor === undefined ? [] : [descriptor];
    });
  }

  #committed(id: string, entry: unknown): ResourceDescriptor | undefined {
    if (!Predicate.isObject(entry)) return undefined;
    const { type, name, source } = entry;
    if (!isKind(type) || typeof name !== 'string') return undefined;
    const hash = this.#hashOf(id, entry);
    const content = hash === undefined ? undefined : this.#content.get(hash);
    const byteLength = content?.blob?.size ?? content?.link?.size;
    const contentType = content?.blob?.type || content?.link?.type;
    return {
      id,
      kind: type,
      name: Redacted.make(name),
      status: 'committed',
      ...(typeof source === 'string' ? { source: Redacted.make(source) } : {}),
      ...(byteLength === undefined ? {} : { byteLength }),
      ...(contentType === undefined || contentType === ''
        ? {}
        : { contentType }),
    };
  }

  #find(
    resourceId: string,
    editId: string | undefined,
  ):
    | Readonly<{
        descriptor: ResourceDescriptor;
        hash?: string;
        secret?: Redacted.Redacted;
        value?: Redacted.Redacted;
      }>
    | undefined {
    const staged = this.#staged.get(resourceId);
    if (staged !== undefined && staged.editId === editId) return staged;
    if (staged !== undefined) return undefined;
    const entry = this.#manifest()[resourceId];
    const descriptor = this.#committed(resourceId, entry);
    if (descriptor === undefined || !Predicate.isObject(entry))
      return undefined;
    const hash = this.#hashOf(resourceId, entry);
    return {
      descriptor,
      ...(hash === undefined ? {} : { hash }),
      ...(typeof entry.value === 'string'
        ? { value: Redacted.make(entry.value) }
        : {}),
    };
  }

  links(
    manifest: Readonly<Record<string, unknown>>,
  ): Record<string, ResourceLink> {
    const links: Record<string, ResourceLink> = {};
    for (const [id, entry] of Object.entries(manifest)) {
      if (!Predicate.isObject(entry) || entry.type === 'apikey') continue;
      const hash = this.#hashOf(id, entry);
      const url = this.#urlOf(hash);
      const content = hash === undefined ? undefined : this.#content.get(hash);
      if (hash === undefined || url === undefined || content === undefined)
        continue;
      links[id] = {
        hash,
        url,
        size: content.blob?.size ?? content.link?.size ?? 0,
        type: content.blob?.type || content.link?.type || '',
      };
    }
    return links;
  }

  #urlOf(hash: string | undefined): string | undefined {
    const content = hash === undefined ? undefined : this.#content.get(hash);
    if (hash === undefined || content === undefined) return undefined;
    if (content.link !== undefined) return content.link.url;
    if (content.blob === undefined) return undefined;
    const existing = this.#objectUrls.get(hash);
    if (existing !== undefined) return existing;
    const url = URL.createObjectURL(content.blob);
    this.#objectUrls.set(hash, url);
    return url;
  }

  async #bytes(
    hash: string | undefined,
  ): Promise<Uint8Array | null | undefined> {
    const content = hash === undefined ? undefined : this.#content.get(hash);
    if (content?.blob !== undefined)
      return new Uint8Array(await content.blob.arrayBuffer());
    if (content?.link === undefined) return null;
    try {
      const res = await this.#send(content.link.url, {
        credentials: 'same-origin',
      });
      if (!res.ok) return undefined;
      const blob = await res.blob();
      content.blob = new Blob([blob], { type: content.link.type });
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      return undefined;
    }
  }
}

function mapJson(map: Readonly<Record<string, string>>): string {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(map).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ),
  );
}

function fileName(entry: Readonly<Record<string, unknown>>): string {
  const source = typeof entry.source === 'string' ? entry.source : '';
  const name = typeof entry.name === 'string' ? entry.name : '';
  const dot = source.lastIndexOf('.');
  const extension = dot > 0 ? source.slice(dot) : '';
  return name.toLowerCase().endsWith(extension.toLowerCase())
    ? name
    : `${name}${extension}`;
}

function missingFile(descriptor: ResourceDescriptor): string {
  return `REDCap does not have the file for “${Redacted.value(descriptor.name)}”. Choose the file again on the Resources page.`;
}
