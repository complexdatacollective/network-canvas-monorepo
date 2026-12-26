import { isEqual } from 'es-toolkit';
import { isEqual as isEqualDeep } from 'es-toolkit/compat';

import {
  type FormFieldsSnapshot,
  formValuesOf,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { FieldState } from '@codaco/fresco-ui/form/store/types';
import { formatObjectPath } from '@codaco/fresco-ui/form/utils/objectPath';

import {
  type StageNameOwnership,
  stageNameOwnership,
} from '../naming/stageNameInternals.ts';
import type { StageHistoryStore } from '../stage-editor-contract.ts';
import {
  holdsStagedCodebook,
  SHARED_WORDING_PATH,
  type StageFormDraft,
} from '../stageDocument.ts';
import { withoutMissingValues } from './absentValues.ts';
import {
  documentFromSubmission,
  dormantFieldsOf,
  mountedPathsOf,
} from './documentFromSubmission.ts';
import { rewriteFields } from './rewriteFormStore.ts';
import { type StageChoices, StageChoicesStore } from './stageChoices.ts';
import type { StageFormStoreApi } from './stageEditorContext.ts';
import { textEntryOf } from './textEntry.ts';

/** How many steps are kept. The oldest is forgotten first. */
export const STAGE_HISTORY_LIMIT = 100;

/**
 * How long typing in one control can stop and still be one step: what the rich
 * text editor's own history uses (ProseMirror's `newGroupDelay`).
 */
export const TYPING_PAUSE_MS = 500;

/**
 * Everything a save would write, and the choices that decide what is on
 * screen, at one moment. The form's state and the document are immutable, so
 * this holds them and copies nothing.
 */
type Moment = FormFieldsSnapshot &
  Readonly<{
    /** The document that structural writes go to (`WorkingDocument`). */
    document: StageFormDraft;
    choices: StageChoices;
    /** Who wrote the stage's name: a restored proposal is still a proposal. */
    name: Readonly<StageNameOwnership>;
  }>;

/** The last step taken, while a later change can still join it. */
type OpenStep = {
  /** The control that was typed in, and when, for a step made by typing. */
  typing: { control: Element; at: number } | undefined;
  /** What Redo would have done, had this step not been taken. */
  displaced: readonly Moment[];
};

/** What the researcher last did that no change to the stage has answered. */
type Gesture = Readonly<{ typedIn: Element | undefined }>;

/** The document that structural writes go to, as the history reads it. */
export type StageHistoryDocument = Readonly<{
  read: () => StageFormDraft;
  write: (document: StageFormDraft) => void;
  subscribe: (listener: () => void) => () => void;
  /**
   * A draft as a save would write it (`stageAsSaved`), without what the form
   * keeps for the text editors' own Undo: the settings of a field that has
   * left the text, for one.
   */
  asSaved: (draft: StageFormDraft) => unknown;
}>;

const NOTHING_TO_STEP = Object.freeze({ canUndo: false, canRedo: false });

const MODIFIER_KEYS: ReadonlySet<string> = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
]);

/**
 * The undo history of the open stage editor.
 *
 * A step is everything that one act of the researcher changed: the form's
 * fields, mounted and parked, among them the codebook changes and the shared
 * words that the form keeps beside the stage; the document that structural
 * writes go to; the stage's name and who wrote it; and which optional
 * sections are switched on (`StageChoicesStore`). Undo and Redo put all of it
 * back in one update.
 *
 * Nothing that changes the stage has to say so. The history listens for what
 * the researcher does (a press, a key, a drop) and for changes:
 *
 * - The first change after an act starts a step. Every change that follows
 *   before the next act joins it: the reset that a new subject causes, a
 *   default that a section writes as it opens, the value that chooses an
 *   attribute just created. So a step is never half of an action.
 * - Typing in one control goes on as one step until it stops for
 *   `TYPING_PAUSE_MS`, or something else is done.
 * - A change with no act before it is the editor's own. It joins the last
 *   step; after an Undo, or before the first step, it is no step at all, and
 *   Redo stands. What the editor writes at a time of its own is declared with
 *   `join`, because an act may have come just before it by chance.
 * - Changes made while a dialog is open (`hold`) are one step, taken as the
 *   dialog closes, so a cancelled dialog leaves none.
 * - A step that comes to nothing (a character typed and deleted, a new field
 *   taken out again as its settings close) is dropped, and what Redo offered
 *   before it is offered again.
 *
 * The text editors keep their own histories, which their toolbars and the
 * undo keys in the text use. An editor's own Undo is a change to the stage
 * like any other, so it is a step here, and Undo here takes it back: nothing
 * is lost by going from one to the other. A step here that changes the text
 * of an open editor shows it the text as the form then holds it, and that
 * editor's own history starts again, because its steps were made to a
 * document that is no longer shown (`showHostDocument`).
 */
export class StageHistory implements StageHistoryStore {
  readonly choices = new StageChoicesStore();

  readonly #storeApi: StageFormStoreApi;
  readonly #listeners = new Set<() => void>();
  #document: StageHistoryDocument | undefined;
  #past: Moment[] = [];
  #future: readonly Moment[] = [];
  #current: Moment | undefined;
  #open: OpenStep | undefined;
  #gesture: Gesture | undefined;
  /** Counts presses, to tell what the press on Undo itself did. */
  #press = 0;
  /** The press during which the last step was dropped. */
  #droppedIn: number | undefined;
  #holds = 0;
  #joining = 0;
  #restoring = false;
  #snapshot: Readonly<{ canUndo: boolean; canRedo: boolean }> = NOTHING_TO_STEP;

  constructor(storeApi: StageFormStoreApi) {
    this.#storeApi = storeApi;
  }

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  readonly getSnapshot = () => this.#snapshot;

  readonly getServerSnapshot = () => NOTHING_TO_STEP;

  /**
   * Starts the history at the stage as it is now, and returns what ends it.
   * Attached only while the stage can be written: a read-only editor has no
   * history.
   */
  attach(document: StageHistoryDocument): () => void {
    this.#document = document;
    this.reset();
    const changed = () => this.#changed();
    const unsubscribe = [
      this.#storeApi.subscribe(changed),
      document.subscribe(changed),
      this.choices.subscribe(changed),
      this.#listenForGestures(),
    ];
    return () => {
      for (const stop of unsubscribe) stop();
      this.#document = undefined;
      this.reset();
    };
  }

  /** Forgets every step: the stage as it is now is where Undo ends. */
  reset(): void {
    this.#past = [];
    this.#future = [];
    this.#open = undefined;
    this.#gesture = undefined;
    this.#current = this.#capture();
    this.#publish();
  }

  readonly undo = (): boolean => {
    // Pressing Undo can itself take back the last step before the press is
    // answered: it closes the settings of a field just put in, which takes the
    // empty field out. That is the whole of this Undo.
    if (this.#droppedIn === this.#press) {
      this.#droppedIn = undefined;
      this.#gesture = undefined;
      return true;
    }
    return this.#step('undo');
  };

  readonly redo = (): boolean => this.#step('redo');

  /**
   * Counts the changes made until the returned function is called as one step,
   * taken then if they come to anything. `joinsLast` makes them part of the
   * step before them instead: what finishes something that step put in.
   */
  hold({
    joinsLast = false,
  }: Readonly<{ joinsLast?: boolean }> = {}): () => void {
    this.#holds += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.#holds -= 1;
      if (this.#holds > 0) return;
      const next = this.#capture();
      if (this.#current === undefined || next === undefined) return;
      if (sameContent(this.#current, next)) {
        this.#current = next;
      } else if (joinsLast && this.#open !== undefined) {
        this.#current = next;
        this.#gesture = undefined;
        this.#dropEmptyStep(true);
      } else {
        this.#take(next, undefined);
      }
    };
  }

  /**
   * Makes a change of the editor's own, which joins the last step whatever the
   * researcher has done since.
   */
  join<T>(change: () => T): T {
    this.#joining += 1;
    try {
      return change();
    } finally {
      this.#joining -= 1;
    }
  }

  /**
   * Carries a change that the host made to the stored stage into every step
   * (see `mapDocuments`), so that Undo cannot bring back what it took away: a
   * translation in a language that the protocol no longer has. A step that
   * was only about that comes to nothing, and goes.
   */
  rewrite(rewrite: (fields: StageFormDraft) => StageFormDraft): void {
    const current = this.#capture();
    if (current === undefined) return;
    const rewritten = (moment: Moment): Moment => ({
      ...moment,
      ...rewriteFields(moment, draftOf(moment), rewrite),
      document: rewrite(moment.document),
    });
    const past: Moment[] = [];
    let after = current;
    for (const moment of this.#past.map(rewritten).toReversed()) {
      if (sameContent(moment, after)) continue;
      past.unshift(moment);
      after = moment;
    }
    const future: Moment[] = [];
    let before = current;
    for (const moment of this.#future.map(rewritten)) {
      if (sameContent(before, moment)) continue;
      future.push(moment);
      before = moment;
    }
    this.#past = past;
    this.#future = future;
    this.#current = current;
    this.#open = undefined;
    this.#publish();
  }

  #capture(): Moment | undefined {
    if (this.#document === undefined) return undefined;
    const { fields, dormantValues } = this.#storeApi.getState();
    return {
      fields,
      dormantValues,
      document: this.#document.read(),
      choices: this.choices.read(),
      name: { ...stageNameOwnership(this.#storeApi) },
    };
  }

  #changed(): void {
    if (this.#restoring || this.#holds > 0) return;
    const current = this.#current;
    const next = this.#capture();
    if (current === undefined || next === undefined) return;
    if (sameContent(current, next)) {
      this.#current = next;
      return;
    }

    const gesture = this.#gesture;
    if (this.#joining > 0 || gesture === undefined) {
      this.#current = next;
      this.#dropEmptyStep(this.#joining > 0);
      return;
    }

    this.#gesture = undefined;
    const now = Date.now();
    const typing = this.#open?.typing;
    if (
      typing !== undefined &&
      typing.control === gesture.typedIn &&
      now - typing.at < TYPING_PAUSE_MS
    ) {
      typing.at = now;
      this.#current = next;
      this.#dropEmptyStep();
      return;
    }
    this.#take(
      next,
      gesture.typedIn === undefined
        ? undefined
        : { control: gesture.typedIn, at: now },
    );
  }

  #take(next: Moment, typing: OpenStep['typing']): void {
    if (this.#current === undefined) return;
    this.#past.push(this.#current);
    if (this.#past.length > STAGE_HISTORY_LIMIT) this.#past.shift();
    this.#open = { typing, displaced: this.#future };
    this.#future = [];
    this.#current = next;
    this.#gesture = undefined;
    this.#droppedIn = undefined;
    this.#publish();
  }

  /**
   * `asSaved` also drops a step that leaves behind only what a save would not
   * write. Asked of the editor's own changes alone, which is where it happens
   * (a new field taken out as its settings close), because reading the stage
   * as a save would is too much to do for each character typed.
   */
  #dropEmptyStep(asSaved = false): void {
    const before = this.#past.at(-1);
    if (
      this.#open === undefined ||
      before === undefined ||
      this.#current === undefined ||
      !(
        sameContent(before, this.#current) ||
        (asSaved && this.#savesTheSame(before, this.#current))
      )
    ) {
      return;
    }
    this.#past.pop();
    this.#future = this.#open.displaced;
    this.#open = undefined;
    this.#droppedIn = this.#press;
    this.#publish();
  }

  #savesTheSame(a: Moment, b: Moment): boolean {
    const document = this.#document;
    return (
      document !== undefined &&
      sameChoices(a.choices, b.choices) &&
      sameOutsideTheStage(a, b) &&
      isEqualDeep(document.asSaved(draftOf(a)), document.asSaved(draftOf(b)))
    );
  }

  #step(direction: 'undo' | 'redo'): boolean {
    this.#gesture = undefined;
    if (
      this.#document === undefined ||
      this.#holds > 0 ||
      this.#storeApi.getState().isSubmitting
    ) {
      return false;
    }
    const target =
      direction === 'undo' ? this.#past.at(-1) : this.#future.at(0);
    const from = this.#capture();
    if (target === undefined || from === undefined) return false;
    if (direction === 'undo') {
      this.#past.pop();
      this.#future = [from, ...this.#future];
    } else {
      this.#past.push(from);
      this.#future = this.#future.slice(1);
    }
    this.#open = undefined;
    this.#restore(target, this.#document);
    this.#current = this.#capture();
    this.#publish();
    return true;
  }

  #restore(target: Moment, document: StageHistoryDocument): void {
    this.#restoring = true;
    try {
      Object.assign(stageNameOwnership(this.#storeApi), target.name);
      this.choices.restore(target.choices);
      document.write(target.document);
      // Last, because what follows the draft reads it when the form changes.
      this.#storeApi.getState().restoreFields(target, target.document);
    } finally {
      this.#restoring = false;
    }
  }

  #publish(): void {
    const canUndo = this.#past.length > 0;
    const canRedo = this.#future.length > 0;
    if (
      this.#snapshot.canUndo === canUndo &&
      this.#snapshot.canRedo === canRedo
    ) {
      return;
    }
    this.#snapshot = Object.freeze({ canUndo, canRedo });
    for (const listener of this.#listeners) listener();
  }

  /**
   * Notes what the researcher does, before anything answers it. On the window,
   * because the stage's title, its menus and its dialogs are drawn outside the
   * form.
   */
  #listenForGestures(): () => void {
    const note = (typedIn?: Element) => {
      // Who wrote the stage's name is settled in an effect that changes no
      // field, so the history hears of it here.
      if (this.#current !== undefined) {
        this.#current = {
          ...this.#current,
          name: { ...stageNameOwnership(this.#storeApi) },
        };
      }
      this.#gesture = { typedIn };
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (MODIFIER_KEYS.has(event.key)) return;
      const entry = textEntryOf(event.target);
      // A key held down on a control that is not typed in is one act.
      if (event.repeat && entry === undefined) return;
      this.#press += 1;
      const types =
        !event.metaKey &&
        !event.ctrlKey &&
        // One character: every other key has a name of several.
        (/^.$/u.test(event.key) ||
          event.key === 'Backspace' ||
          event.key === 'Delete' ||
          event.isComposing);
      note(types ? entry : undefined);
    };
    const onInput = (event: Event) => {
      const entry = textEntryOf(event.target);
      if (entry === undefined && !(event.target instanceof HTMLSelectElement)) {
        return;
      }
      const kind = event instanceof InputEvent ? event.inputType : '';
      // Cut, paste, drop and the browser's own undo are acts of their own.
      const types =
        kind === 'insertText' ||
        kind === 'insertCompositionText' ||
        kind.startsWith('deleteContent') ||
        kind.startsWith('deleteWord');
      note(types ? entry : undefined);
    };
    const onPointerDown = () => {
      this.#press += 1;
      note();
    };
    const onClick = (event: MouseEvent) => {
      // A click that no press made: a key, or assistive technology.
      if (event.detail === 0) this.#press += 1;
      note();
    };
    const onOther = () => note();
    const capture = { capture: true };
    window.addEventListener('keydown', onKeyDown, capture);
    window.addEventListener('input', onInput, capture);
    window.addEventListener('pointerdown', onPointerDown, capture);
    window.addEventListener('click', onClick, capture);
    window.addEventListener('drop', onOther, capture);
    window.addEventListener('paste', onOther, capture);
    window.addEventListener('cut', onOther, capture);
    return () => {
      window.removeEventListener('keydown', onKeyDown, capture);
      window.removeEventListener('input', onInput, capture);
      window.removeEventListener('pointerdown', onPointerDown, capture);
      window.removeEventListener('click', onClick, capture);
      window.removeEventListener('drop', onOther, capture);
      window.removeEventListener('paste', onOther, capture);
      window.removeEventListener('cut', onOther, capture);
    };
  }
}

/** The stage as `moment` had it: its fields over its document. */
const draftOf = (moment: Moment): StageFormDraft => {
  const source = { getState: () => moment };
  return documentFromSubmission({
    currentFields: moment.document,
    submittedValues: formValuesOf(moment.fields),
    mountedPaths: mountedPathsOf(source),
    dormantFields: dormantFieldsOf(source),
  });
};

const heldBy = ({
  fields,
  dormantValues,
}: FormFieldsSnapshot): Map<string, FieldState> =>
  new Map(
    [...dormantValues, ...fields].map(([name, field]) => [
      field.path === undefined ? name : formatObjectPath(field.path),
      field,
    ]),
  );

const isBlank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

const sameValue = (a: unknown, b: unknown): boolean =>
  a === b || (isBlank(a) && isBlank(b)) || isEqual(a, b);

/**
 * Whether a field that only one of two moments holds says nothing that the
 * other does not: it holds what it started with.
 */
const isUntouched = (field: FieldState): boolean =>
  sameValue(field.value, field.initialValue);

const isOutsideTheStage = (field: FieldState, name: string): boolean => {
  const root = field.path?.[0] ?? name;
  return holdsStagedCodebook(root) || root === SHARED_WORDING_PATH;
};

/**
 * Whether two moments hold the same stage, codebook changes, shared words and
 * choices, however the form came to hold them: a field that has only been
 * mounted, parked, touched or validated since is no difference.
 *
 * Asked on every change to the form, typing included, so the usual answers
 * come from the fields' identities. The two stages are assembled and compared
 * whole only where the document moved or a field came or went holding a value.
 */
function sameContent(a: Moment, b: Moment): boolean {
  if (!sameChoices(a.choices, b.choices)) return false;
  const sameDocument = a.document === b.document;
  if (
    sameDocument &&
    a.fields === b.fields &&
    a.dormantValues === b.dormantValues
  ) {
    return true;
  }
  const inA = heldBy(a);
  const inB = heldBy(b);
  let compareStages = !sameDocument;
  for (const name of new Set([...inA.keys(), ...inB.keys()])) {
    const fieldA = inA.get(name);
    const fieldB = inB.get(name);
    if (fieldA === fieldB) continue;
    if (fieldA !== undefined && fieldB !== undefined) {
      if (sameValue(fieldA.value, fieldB.value)) continue;
      // With the document unmoved, a field's value is the stage's.
      if (sameDocument || isOutsideTheStage(fieldB, name)) return false;
      compareStages = true;
      continue;
    }
    const only = fieldA ?? fieldB;
    if (only === undefined || isUntouched(only)) continue;
    if (isOutsideTheStage(only, name)) return false;
    compareStages = true;
  }
  return (
    !compareStages ||
    isEqualDeep(
      withoutMissingValues(draftOf(a)),
      withoutMissingValues(draftOf(b)),
    )
  );
}

/** Whether two moments hold the same codebook changes and shared words. */
const sameOutsideTheStage = (a: Moment, b: Moment): boolean => {
  const inA = heldBy(a);
  const inB = heldBy(b);
  return [...new Set([...inA.keys(), ...inB.keys()])].every((name) => {
    const fieldA = inA.get(name);
    const fieldB = inB.get(name);
    const field = fieldA ?? fieldB;
    if (field === undefined || !isOutsideTheStage(field, name)) return true;
    return fieldA !== undefined && fieldB !== undefined
      ? sameValue(fieldA.value, fieldB.value)
      : isUntouched(field);
  });
};

/** A choice that only one of two moments has belongs to a section not on screen then. */
const sameChoices = (a: StageChoices, b: StageChoices): boolean => {
  if (a === b) return true;
  for (const [key, choice] of a) {
    if (b.has(key) && b.get(key) !== choice) return false;
  }
  return true;
};
