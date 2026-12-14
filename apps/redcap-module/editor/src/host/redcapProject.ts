import { CurrentProtocolSchema } from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import { assembleProtocolSections } from '@codaco/studio-sync/protocol-document';

import { moduleDictionary } from '../../../host/src/redcap/dictionaryMerge.ts';
import { storageDesign } from '../../../host/src/redcap/selectedDesign.ts';
import type { LoadResponse, SaveResponse, Status } from '../redcap/actions.ts';
import type { SavedProtocol } from '../redcap/compare.ts';
import { handoutRefusal } from '../redcap/handoutRefusal.ts';
import {
  fixNames,
  needsNames,
  normaliseNames,
  recordFieldNames,
  type Names,
} from '../redcap/names.ts';
import {
  mappableProtocol,
  redcapFields,
  type RedcapIssue,
} from './redcapRules.ts';
import type { RedcapResources } from './resources.ts';

export type RedcapCall = <T>(
  action: string,
  payload?: Record<string, unknown>,
) => Promise<T>;

export type SaveOutcome =
  | Readonly<{ status: 'saved'; revision: number }>
  | Readonly<{ status: 'conflict' }>
  | Readonly<{ status: 'refused'; issues: readonly RedcapIssue[] }>;

export type RedcapProjectState = Readonly<{
  status: Status | null;
  revision: number;
  saving: boolean;
  conflict: boolean;
  error: string;
  lastSaveMs: number;
  lastPublishMs: number | null;
  host: string;
}>;

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export class RedcapProject {
  readonly #call: RedcapCall;
  readonly #resources: RedcapResources;
  readonly #maxRequestBytes: number | null;
  #revision: number;
  #host: string;
  #names: Names;
  #projectFields: Set<string>;
  readonly #legacyCodes: boolean;
  #status: Status | null;
  #saved: SavedProtocol['protocol'] = null;
  #saving = false;
  #conflict = false;
  #error = '';
  #lastSaveMs = 0;
  #lastPublishMs: number | null = null;
  #snapshot: RedcapProjectState;
  readonly #listeners = new Set<() => void>();

  constructor(
    call: RedcapCall,
    loaded: LoadResponse,
    resources: RedcapResources,
  ) {
    this.#call = call;
    this.#resources = resources;
    this.#maxRequestBytes = loaded.maxRequestBytes ?? null;
    this.#revision = loaded.revision;
    this.#host = loaded.hostInstrument;
    this.#status = loaded.status;
    this.#names = normaliseNames(loaded.names);
    // Older names, or fields made before the editor opened: existing fields keep their codes.
    this.#legacyCodes = loaded.names
      ? !('codes' in loaded.names)
      : Boolean(loaded.startFrom);
    this.#projectFields = new Set(loaded.projectFields ?? []);
    this.#snapshot = this.#state();
  }

  get revision(): number {
    return this.#revision;
  }

  get conflict(): boolean {
    return this.#conflict;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  getState = (): RedcapProjectState => this.#snapshot;

  saved(): SavedProtocol {
    return {
      protocol: this.#saved,
      names: this.#names,
      projectFields: this.#projectFields,
      host: this.#host,
    };
  }

  async save(
    documents: Readonly<Record<string, SectionDoc>>,
  ): Promise<SaveOutcome> {
    if (this.#conflict) return { status: 'conflict' };
    this.#saving = true;
    this.#error = '';
    this.#render();
    const started = performance.now();
    try {
      const protocol = mappableProtocol(documents);
      if (needsNames(protocol.codebook, this.#names)) {
        const res = await this.#call<{ fields: string[] }>('architect-fields');
        this.#projectFields = new Set(res.fields);
      }
      const fields = redcapFields(
        protocol,
        this.#names,
        this.#projectFields,
        this.#legacyCodes,
        this.#host,
      );
      if (fields.status === 'refused') return fields;
      const assembled = assembleProtocolSections(documents);
      const json = JSON.stringify(assembled);
      const valid = await CurrentProtocolSchema.safeParseAsync(assembled);
      const payload: Record<string, unknown> = {
        revision: this.#revision,
        protocol: json,
        rows: JSON.stringify(fields.generated.rows),
        repeating: JSON.stringify(fields.generated.repeatingForms),
        names: JSON.stringify(fields.names),
        labels: JSON.stringify(fields.generated.instrumentLabels ?? {}),
        refusal: valid.success
          ? handoutRefusal(valid.data)
          : 'The protocol has problems that must be fixed before interviews can use it',
      };
      const resources = await this.#resources.savePayload(assembled);
      if (resources !== undefined) payload.resources = resources;
      const size = Object.values(payload).reduce<number>(
        (n, v) => n + String(v).length,
        0,
      );
      if (this.#maxRequestBytes && size > this.#maxRequestBytes * 0.98)
        return {
          status: 'refused',
          issues: [
            {
              sectionId: undefined,
              issue: {
                path: [],
                message: `The protocol is too large to save in REDCap. Saving it would send ${mb(size)}, and this REDCap server accepts at most ${mb(this.#maxRequestBytes)} in one request.`,
              },
            },
          ],
        };
      const res = await this.#call<SaveResponse>('architect-save', payload);
      if ('conflict' in res) {
        this.#conflict = true;
        return { status: 'conflict' };
      }
      if (resources !== undefined) this.#resources.saved(resources);
      this.#revision = res.revision;
      this.#names = fields.names;
      this.#status = res.status;
      this.#saved = valid.success ? valid.data : this.#saved;
      this.#lastSaveMs = Math.round(performance.now() - started);
      this.#lastPublishMs = res.publishMs ?? null;
      return { status: 'saved', revision: res.revision };
    } catch (error) {
      this.#error = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      this.#saving = false;
      this.#render();
    }
  }

  async storeExistingNames(
    documents: Readonly<Record<string, SectionDoc>>,
  ): Promise<void> {
    const protocol = mappableProtocol(documents);
    const before = JSON.stringify(this.#names);
    if (this.#legacyCodes)
      fixNames(protocol.codebook, this.#names, this.#projectFields, true);
    recordFieldNames(
      this.#names,
      moduleDictionary(
        storageDesign,
        protocol,
        this.#host,
        this.#names,
        this.#projectFields,
      ).fieldNames,
    );
    if (JSON.stringify(this.#names) === before) return;
    try {
      await this.#call('architect-names', {
        revision: this.#revision,
        names: JSON.stringify({
          scopes: this.#names.scopes,
          codes: this.#names.codes,
          fields: this.#names.fields,
        }),
      });
    } catch {
      // The next save sends the same codes (they are in the names kept here).
    }
  }

  async setSaved(documents: Readonly<Record<string, SectionDoc>>) {
    const valid = await CurrentProtocolSchema.safeParseAsync(
      assembleProtocolSections(documents),
    );
    if (valid.success) this.#saved = valid.data;
  }

  async poll(): Promise<void> {
    try {
      const res = await this.#call<{ status: Status }>('architect-status');
      if (res.status.revision >= this.#revision) this.#status = res.status;
      if (res.status.revision > this.#revision && !this.#saving)
        this.#conflict = true;
    } catch {
      // The next poll tries again.
    }
    this.#render();
  }

  async publish(): Promise<void> {
    const res = await this.#call<{ ok?: true; status?: Status }>(
      'architect-publish',
      { revision: this.#revision },
    );
    if (res.status) this.setStatus(res.status);
  }

  setStatus(status: Status): void {
    this.#status = status;
    this.#render();
  }

  #state(): RedcapProjectState {
    return {
      status: this.#status,
      revision: this.#revision,
      saving: this.#saving,
      conflict: this.#conflict,
      error: this.#error,
      lastSaveMs: this.#lastSaveMs,
      lastPublishMs: this.#lastPublishMs,
      host: this.#host,
    };
  }

  #render(): void {
    this.#snapshot = this.#state();
    for (const listener of this.#listeners) listener();
  }
}
