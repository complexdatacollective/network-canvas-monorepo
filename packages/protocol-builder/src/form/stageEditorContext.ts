import { type ContextType, createContext, useContext } from 'react';

import type { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { Command } from '@codaco/protocol-builder-core/sections/apply';
import type { InterfaceTextUpdate } from '@codaco/protocol-validation';

import type {
  StageCreation,
  StageFormDraft,
  StageIdentity,
} from '../stageDocument.ts';
import type { SectionOutlineStore } from './outlineStore.ts';
import { readOnlyRefusal } from './readOnlyRefusal.ts';

/**
 * The zustand store api behind a Fresco form (`subscribe`, `getState`).
 * fresco-ui does not publish the type on its own subpath, so it is recovered
 * from the context that carries it.
 */
export type StageFormStoreApi = NonNullable<
  ContextType<typeof FormStoreContext>
>;

/**
 * What a structural write did.
 *
 * The draft alone cannot say: a write that was refused answers with the draft
 * the form already held, which is indistinguishable from one that changed
 * nothing. A list editor committing from a click handler can live with the
 * refusal being reported in the form's error region; a row dialog cannot,
 * because closing over a draft that was declined discards it.
 */
export type OwnCommandsResult = Readonly<{
  /** The draft after the batch; unchanged when refused. */
  draft: StageFormDraft;
  /** Whether the write was declined because the editor is read-only. */
  refused: boolean;
}>;

/**
 * Everything `form/` needs from the edit, and its only route to it.
 *
 * The editor owns its section while it holds the lock, so nothing here reaches
 * a host at write time: the document is the form's, and a submit hands the
 * whole of it back. What another section holds is read by the component that
 * renders it, through the state hooks, and never from here.
 */
export type StageEditorFormContextValue = Readonly<{
  /** DOM id of the stage `<form>`, for a submit control rendered outside it. */
  formId: string;
  /**
   * The stage form's own store.
   *
   * Deliberately NOT re-provided by the nested `FormStoreProvider`s that item
   * dialogs mount, so a control inside a dialog can still read and write the
   * stage form behind it while `useFormStore` addresses the dialog's form.
   */
  storeApi: StageFormStoreApi;
  /**
   * The document the form is WORKING on: what the editor opened with, plus
   * every structural write made since. Source of every field's `initialValue`,
   * and the fallback for a section deciding whether it has anything to show
   * before its fields have registered.
   *
   * Not the stage as the protocol holds it — a structural write advances this
   * without anything being saved, and a section asking what the researcher has
   * already agreed to wants `savedFields` instead.
   */
  committedFields: StageFormDraft;
  /**
   * The stage as the protocol last stored it: what the editor opened with,
   * advanced only by a save that succeeded.
   *
   * The one document a value thrown away by a structural write can be restored
   * from. `committedFields` moves with that write, so a section reading it to
   * put a value back reads the document the value has already gone from — and
   * the researcher gets a default in place of the answer they saved. An
   * initial value the researcher saved is their value, so this moves when they
   * save it and not before.
   */
  savedFields: StageFormDraft;
  /**
   * The document right now: what the controls are holding, over what has been
   * written structurally.
   *
   * Read rather than subscribed — it is what the form's store says at the
   * moment it is called — so a caller that has to follow it subscribes to
   * `storeApi` and reads this from the listener. A host previewing the stage
   * the researcher is looking at, rather than the one they last saved, is what
   * this is for.
   */
  liveDraft(): StageFormDraft;
  /**
   * The words every stage of this kind shares that a save would write with
   * the stage, as the form holds them right now: each entry the stage uses
   * whose wording the researcher changed, and each it brings into use that
   * the protocol does not show yet (see `pendingSharedWording`).
   *
   * Read rather than subscribed, like `liveDraft`, and for the same reader: a
   * host previewing the stage the researcher is looking at shows these words
   * as well, or the preview is not what a save would store.
   */
  pendingSharedWording(): readonly InterfaceTextUpdate[];
  /**
   * Issues commands on the form's own behalf, and answers with the draft they
   * produced.
   *
   * A list editor writes structurally — insert this row, remove that one — and
   * needs the resulting document back, because it also owns a control bound to
   * that list and reading the value out of a render it was memoised on would
   * leave the control a revision behind its own edit.
   *
   * An empty batch is a READ of the document as it stands now, and is never
   * refused.
   */
  applyOwnCommands(commands: readonly Command[]): OwnCommandsResult;
  /**
   * Carries a change the HOST made to the stored stage into every copy of the
   * stage this form holds: the draft, `committedFields`, `savedFields`, and
   * each field's value and the baseline its unsaved-change check reads.
   *
   * For a host operation that rewrites the stage from outside the editor while
   * it is open — Architect removing or renaming one of the protocol's
   * languages, which rewrites the text of every stage. Applied to the draft
   * alone, the change would read as an edit the researcher has not saved; left
   * out of it, the next save would write the old text back. Applied to every
   * copy, work the researcher has not saved survives, rewritten the same way,
   * and a draft with nothing unsaved before the change has nothing unsaved
   * after it.
   *
   * `rewrite` has to be the change the host made, applicable to any copy of
   * the stage's fields, and pure: it is called on each copy, and on each
   * field's value placed in the draft around it. Allowed while the editor is
   * read-only, because it writes nothing the protocol does not already hold.
   */
  mapDocuments(rewrite: (fields: StageFormDraft) => StageFormDraft): void;
  /**
   * Puts a refused structural write in front of the researcher, in the form's
   * own error region.
   *
   * For writes that happen in a click handler, which has nowhere to return an
   * answer to. `applyOwnCommands` reports the refusal it can see for itself —
   * the editor being read-only — and a list editor reports the ones it cannot:
   * a batch it decided not to issue because the row it named is gone reaches
   * this form as nothing at all, so only the list knows there was anything to
   * say.
   */
  reportRefusedWrite(message: string): void;
  /** Section-owned; never a form field. */
  identity: StageIdentity;
  /**
   * Set while this stage is being CREATED, and `undefined` for one the
   * interview already contains. `useAutoStageName` proposes a name only for
   * one of these, and `SkipLogicSection` offers destinations from `position`
   * because a stage the stage order does not list has no place of its own.
   */
  creation: StageCreation | undefined;
  /** Someone else holds this section's lock. */
  readOnly: boolean;
  /**
   * What to say of a change that was not made because the stage is read-only,
   * with the reason: for a control that finds out for itself that it may no
   * longer write, and reports it (`reportRefusedWrite`).
   */
  writeRefusal: string;
  outline: SectionOutlineStore;
  /**
   * Asks the editor's check of the draft to run again although the form has
   * not changed: for a section whose field rule reads something that changes
   * outside the form (a file still being read, the columns of a data file),
   * called from an effect when that input settles. Without it the check would
   * keep the rule's earlier verdict, and Save and Preview would disagree with
   * the field.
   */
  recheck(): void;
}>;

export const StageEditorFormContext =
  createContext<StageEditorFormContextValue | null>(null);

export function useStageEditorForm(): StageEditorFormContextValue {
  const context = useContext(StageEditorFormContext);
  if (context === null) {
    throw new Error('useStageEditorForm must be used inside a stage editor');
  }
  return context;
}

const NOT_EDITABLE = readOnlyRefusal({ kind: 'unavailable' }, undefined);

/**
 * Why an open dialog cannot save, after its list stopped accepting changes:
 * another person can take over the protocol while the dialog is open.
 */
export function useWriteRefusal(): string {
  return useContext(StageEditorFormContext)?.writeRefusal ?? NOT_EDITABLE;
}
