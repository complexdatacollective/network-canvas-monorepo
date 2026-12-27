import { isEqual } from 'es-toolkit';

import type {
  InterfaceTextUpdate,
  ProtocolValidationResult,
} from '@codaco/protocol-validation';

import type { StageFormDraft } from '../../stageDocument.ts';
import type { StagedCodebook } from '../../state/stagedCodebook.ts';
import {
  type StageCheckResult,
  type StageCheckVerdict,
  UNCHECKED,
  UNCHECKED_MESSAGE,
} from './checkStageDraft.ts';
import type { ElsewhereProblem } from './classifyProblem.ts';
import { validateDraft, type ValidateCandidate } from './standingProblems.ts';

/** One check of a draft, ready to run. */
export type StageCheckRequest = Readonly<{
  /**
   * What tells this draft from another: the stage, the shared words, the
   * codebook changes and the stored reading it is checked against. Requests
   * with the same key share one validation of the protocol.
   */
  key: string;
  /** Runs the check, validating the protocol through `validate`. */
  run: (validate: ValidateCandidate) => Promise<StageCheckVerdict>;
}>;

/** A save's own values, checked as they are rather than as the form holds them. */
export type ExactDraft = Readonly<{
  fields: StageFormDraft;
  wording: readonly InterfaceTextUpdate[];
  /** The codebook changes it would write, when the save has read them. */
  staged?: StagedCodebook;
}>;

/** How far the protocol the draft is checked against has been read. */
export type StageCheckReading = 'reading' | 'unreadable' | 'read';

/** What the store asks of the editor it checks. */
export type StageCheckSource = Readonly<{
  reading: () => StageCheckReading;
  /** The check of the draft as it is now, or of `exactly` that draft. */
  prepare: (exactly?: ExactDraft) => StageCheckRequest;
  /**
   * Puts a result on screen: the values not given yet inside the stage only
   * while `reporting`, and every other problem always. `refused` says that a
   * save or a preview has been refused, which `reporting` does not: a stage
   * that the protocol already contains is reporting as soon as it opens.
   */
  apply: (
    result: StageCheckResult,
    reporting: boolean,
    refused: boolean,
  ) => void;
  /**
   * Shows every problem of a refused result that a refused save would show,
   * a field left empty included, then opens the list of problems and moves
   * focus to the first one.
   */
  reveal: (result: StageCheckResult) => void | Promise<void>;
}>;

export type StageCheckSnapshot = Readonly<{
  /** The last result applied, or undefined before the first one. */
  result: StageCheckResult | undefined;
  /** The draft has changed since `result` was reached: a check is pending. */
  stale: boolean;
  /** Whether the values not given yet inside the open stage are listed now. */
  reporting: boolean;
}>;

/**
 * The editor's one check of the draft, as a host reads it: the last result
 * (`getSnapshot`), and the result for exactly the draft on screen (`settle`).
 */
export type StageCheck = Readonly<{
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => StageCheckSnapshot;
  getServerSnapshot: () => StageCheckSnapshot;
  /**
   * The result for the draft as it is at the moment of the call, waiting for
   * the protocol to be read and for a pending check if need be. With
   * `reveal`, a refused result is put on screen as a refused save puts it:
   * the problems are listed and focus goes to the first one.
   */
  settle: (
    options?: Readonly<{ reveal?: boolean }>,
  ) => Promise<StageCheckResult>;
}>;

/** The problems the draft causes outside the open stage, as a host reads them. */
export type StageElsewhereStore = Readonly<{
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => readonly ElsewhereProblem[];
  getServerSnapshot: () => readonly ElsewhereProblem[];
}>;

/** How long the draft is left unchanged before it is checked again. */
export const STAGE_CHECK_DELAY_MS = 200;

const UNREADABLE_KEY = 'unreadable';

const unreadableResult = (): StageCheckResult => ({
  ...UNCHECKED,
  uncheckedReason: UNCHECKED_MESSAGE,
  inputKey: UNREADABLE_KEY,
});

/** Whether two results would put the same things on screen. */
const sameResult = (a: StageCheckResult, b: StageCheckResult): boolean => {
  if (a.inputKey !== b.inputKey) return false;
  const { preview: _a, ...restA } = a;
  const { preview: _b, ...restB } = b;
  return isEqual(restA, restB);
};

type Listener = () => void;

/** A list of listeners, told of every change. */
class Listeners {
  readonly #listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  notify(): void {
    for (const listener of this.#listeners) listener();
  }
}

const NOWHERE_ELSE: readonly ElsewhereProblem[] = Object.freeze([]);

/** What tells one list of problems elsewhere from another. */
const keysOf = (list: readonly ElsewhereProblem[]): string[] =>
  list.map(({ key, placeName }) => `${key}\u0000${placeName}`);

/** The problems the draft causes elsewhere, as the last result found them. */
export class ElsewhereStore implements StageElsewhereStore {
  #problems: readonly ElsewhereProblem[] = NOWHERE_ELSE;
  readonly #listeners = new Listeners();

  readonly subscribe = (listener: Listener) =>
    this.#listeners.subscribe(listener);

  readonly getSnapshot = () => this.#problems;

  readonly getServerSnapshot = () => this.#problems;

  set(problems: readonly ElsewhereProblem[]): void {
    if (isEqual(keysOf(problems), keysOf(this.#problems))) return;
    this.#problems = problems.length === 0 ? NOWHERE_ELSE : problems;
    this.#listeners.notify();
  }
}

/**
 * Runs the editor's one check of the draft (`checkStageDraft`) and holds its
 * result, for Preview, the list of problems and Save alike.
 *
 * A change is checked once the draft has been left alone for a moment
 * (`STAGE_CHECK_DELAY_MS`). One check runs at a time, in the order asked for,
 * and the validation of the protocol is shared by checks of the same draft
 * (`StageCheckRequest.key`), so showing a field's error, which changes the
 * form but not the draft, costs no validation. A result is never applied over
 * the result for a draft read after it: checks are ordered by when each read
 * the draft, which for a debounced check is when it starts.
 *
 * Save and Preview never act on a result for an earlier draft: Save checks
 * exactly what it is about to send (`checkExactly`), and Preview waits for the
 * result for the draft on screen (`settle`).
 *
 * Whether the values not given yet inside the open stage are listed
 * (`reporting`) starts true for a stage the protocol already contains, and
 * false for one being created, which is still being put in; it turns on when
 * a save or a preview is refused, and stays on, so that everything a later
 * check refuses is listed too. Every other problem, inside the stage or
 * elsewhere, is always listed: it is caused by something the researcher did,
 * not by something left to do.
 *
 * The store works while it is attached (`attach`), which an editor does for
 * as long as it is mounted.
 */
export class StageCheckStore implements StageCheck {
  readonly #source: StageCheckSource;
  readonly #validateProtocol: ValidateCandidate;
  readonly #delayMs: number;
  readonly #listeners = new Listeners();

  #snapshot: StageCheckSnapshot;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** The checks asked for and not finished, in order. */
  #tail: Promise<unknown> = Promise.resolve();
  #pending = 0;
  /** A debounced check is queued and has not started: a second need not be. */
  #queued = false;
  /** How many checks have read their draft: the order of the latest. */
  #requested = 0;
  #applied = 0;
  /** A save or a preview has been refused since the stage was opened. */
  #refused = false;
  #validation:
    | Readonly<{ key: string; result: Promise<ProtocolValidationResult> }>
    | undefined;
  readonly #waiting: (() => void)[] = [];
  #detached = false;

  constructor({
    source,
    reporting,
    validate = validateDraft,
    delayMs = STAGE_CHECK_DELAY_MS,
  }: Readonly<{
    source: StageCheckSource;
    reporting: boolean;
    validate?: ValidateCandidate;
    delayMs?: number;
  }>) {
    this.#source = source;
    this.#validateProtocol = validate;
    this.#delayMs = delayMs;
    this.#snapshot = Object.freeze({
      result: undefined,
      stale: false,
      reporting,
    });
  }

  readonly subscribe = (listener: Listener) =>
    this.#listeners.subscribe(listener);

  readonly getSnapshot = () => this.#snapshot;

  readonly getServerSnapshot = () => this.#snapshot;

  /** The draft, or what it is checked against, changed: check it again shortly. */
  changed(): void {
    if (this.#detached) return;
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      this.#scheduled();
    }, this.#delayMs);
    this.#publish({ stale: true });
  }

  /**
   * A rule's input changed outside the form (a file still being read, a
   * collaborator's change to another stage): check the draft again, although
   * it has not changed.
   */
  recheck(): void {
    this.changed();
  }

  /**
   * The protocol's reading moved. The first check is made as soon as it has
   * been read, without waiting; later readings are a change like any other.
   */
  readingChanged(): void {
    if (this.#detached) return;
    const reading = this.#source.reading();
    if (reading === 'reading') return;
    for (const resume of this.#waiting.splice(0)) resume();
    if (this.#snapshot.result === undefined && this.#pending === 0) {
      this.#scheduled();
      return;
    }
    this.changed();
  }

  readonly settle = async ({
    reveal = false,
  }: Readonly<{ reveal?: boolean }> = {}): Promise<StageCheckResult> => {
    await this.#read();
    // The check below covers every change made before it.
    if (this.#timer !== undefined) {
      clearTimeout(this.#timer);
      this.#timer = undefined;
    }
    const result = await this.#run(this.#prepare());
    if (reveal && !result.accepted) {
      this.#report(result);
      await this.#source.reveal(result);
    }
    return result;
  };

  /**
   * The result for exactly what a save is about to send. A refused one is put
   * on screen with the problems inside the stage listed, as a refused save
   * lists them.
   */
  async checkExactly(exactly: ExactDraft): Promise<StageCheckResult> {
    await this.#read();
    const result = await this.#run(this.#prepare(exactly));
    if (!result.accepted) this.#report(result);
    return result;
  }

  /**
   * A save was refused before the check was asked: a field's own rule refused
   * the form. The problems inside the stage are listed from now on, as for a
   * save the check refused, and the draft is checked again so the list is the
   * one for the draft on screen.
   */
  saveRefused(): void {
    if (this.#detached) return;
    this.#refused = true;
    const { result } = this.#snapshot;
    if (result === undefined) this.#publish({ reporting: true });
    else this.#report(result);
    this.changed();
  }

  /**
   * Keeps the store working, and returns what stops it: an editor attaches it
   * when it mounts and stops it when it unmounts. It can be attached again
   * after it was stopped, as React does when it runs an editor's effects a
   * second time (in StrictMode); a check stopped with it is asked again.
   */
  attach(): () => void {
    const wasDetached = this.#detached;
    this.#detached = false;
    if (wasDetached && this.#snapshot.stale && this.#pending === 0) {
      this.changed();
    }
    return () => this.#detach();
  }

  #detach(): void {
    this.#detached = true;
    if (this.#timer !== undefined) clearTimeout(this.#timer);
    this.#timer = undefined;
    for (const resume of this.#waiting.splice(0)) resume();
  }

  /** Waits until the protocol has been read, or has failed to be. */
  #read(): Promise<void> {
    if (this.#detached || this.#source.reading() !== 'reading') {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.#waiting.push(resolve);
    });
  }

  #prepare(exactly?: ExactDraft): StageCheckRequest | 'unreadable' {
    return this.#source.reading() === 'read'
      ? this.#source.prepare(exactly)
      : 'unreadable';
  }

  /** A debounced check: of the draft as it is when the check starts. */
  #scheduled(): void {
    if (this.#queued || this.#detached) return;
    if (this.#source.reading() === 'reading') return;
    this.#queued = true;
    void this.#run(() => {
      this.#queued = false;
      return this.#prepare();
    }).catch(() => undefined);
  }

  #run(
    request:
      | StageCheckRequest
      | 'unreadable'
      | (() => StageCheckRequest | 'unreadable'),
  ): Promise<StageCheckResult> {
    // A run is ordered by when it read its draft: at once for a draft it was
    // handed, and when it starts for one it reads then (`#scheduled`). A run
    // that reads the draft later reads a newer one, whenever it was queued.
    let order = typeof request === 'function' ? 0 : ++this.#requested;
    this.#pending += 1;
    this.#publish({ stale: true });
    const run = this.#tail.then(async (): Promise<StageCheckResult> => {
      let prepared: StageCheckRequest | 'unreadable';
      if (typeof request === 'function') {
        order = ++this.#requested;
        prepared = request();
      } else {
        prepared = request;
      }
      if (prepared === 'unreadable') return unreadableResult();
      const verdict = await prepared.run((protocol) =>
        this.#validate(prepared.key, protocol),
      );
      return { ...verdict, inputKey: prepared.key };
    });
    this.#tail = run.catch(() => undefined);
    return run
      .then((result) => {
        this.#apply(result, order);
        return result;
      })
      .finally(() => {
        this.#pending -= 1;
        this.#publish({
          stale: this.#pending > 0 || this.#timer !== undefined,
        });
      });
  }

  /** One validation per draft, shared by every check of it. */
  #validate(key: string, protocol: unknown): Promise<ProtocolValidationResult> {
    if (this.#validation?.key === key) return this.#validation.result;
    const result = this.#validateProtocol(protocol);
    this.#validation = { key, result };
    result.catch(() => {
      if (this.#validation?.result === result) this.#validation = undefined;
    });
    return result;
  }

  #apply(result: StageCheckResult, order: number): void {
    if (this.#detached || order < this.#applied) return;
    this.#applied = order;
    const previous = this.#snapshot;
    if (previous.result !== undefined && sameResult(previous.result, result)) {
      return;
    }
    this.#publish({ result });
    this.#source.apply(result, previous.reporting, this.#refused);
  }

  /** Lists the values not given yet inside the stage from now on. */
  #report(result: StageCheckResult): void {
    if (this.#detached) return;
    this.#refused = true;
    this.#publish({ reporting: true });
    this.#source.apply(result, true, true);
  }

  #publish(changes: Partial<StageCheckSnapshot>): void {
    const next = { ...this.#snapshot, ...changes };
    if (
      next.result === this.#snapshot.result &&
      next.stale === this.#snapshot.stale &&
      next.reporting === this.#snapshot.reporting
    ) {
      return;
    }
    this.#snapshot = Object.freeze(next);
    if (!this.#detached) this.#listeners.notify();
  }
}
