import { isEqual } from 'es-toolkit';
import { isEqual as isEqualDeep } from 'es-toolkit/compat';
import { useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type { InterfaceTextUpdate } from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../localization/localizedText.ts';
import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import { useStandingStageNameProposal } from '../naming/useStandingStageNameProposal.ts';
import {
  stageDocument,
  type StageFormDraft,
  type StageIdentity,
} from '../stageDocument.ts';
import { useStageEdit } from '../stageEdit.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';
import {
  NOTHING_STAGED,
  useStagedCodebookStore,
  type StagedCodebook,
} from '../state/stagedCodebook.ts';
import { withoutMissingValues } from './absentValues.ts';
import { standingSharedWord } from './sharedWordingDraft.ts';
import { stageAsSaved } from './stageAsSaved.ts';
import { useStageEditorForm } from './stageEditorContext.ts';

/** The open stage editor's work, as a save would write it. */
export type StageDraft = Readonly<{
  /**
   * The stage as a save would write it (`stageAsSaved`), whole — identity
   * included — so a preview or a rescue download builds the protocol that
   * saving would store. Read through the same function as a save, so what
   * the form keeps only for Undo (a form field whose block has left every
   * document, for one) neither refuses a preview nor reaches the protocol.
   * Not checked against the schema: mid-edit it may not satisfy it, so a
   * reader validates the protocol it builds from this.
   */
  stage: SectionDoc;
  /**
   * The shared words a save would write with the stage
   * (`pendingSharedWording`): the researcher's changes to them, and those the
   * stage is the first to use.
   */
  interfaceText: readonly InterfaceTextUpdate[];
  /**
   * The codebook changes made in the editor, which a save writes with the
   * stage (see `StagedCodebookStore`).
   */
  codebook: StagedCodebook;
  /**
   * Whether it holds anything the protocol does not: work the researcher would
   * lose by leaving.
   *
   * A deep comparison of the stage as a save would write it with the
   * document the editor opened on, read the same way, so undoing an edit by
   * hand reads as nothing to lose again, and so does an edit that only left
   * something a save leaves out (a new form field dismissed before it was
   * given an attribute). Left out of it:
   * - a name the editor proposed that nobody has touched, which nobody chose;
   * - Network Canvas's wording for a shared entry the stage is the first to
   *   use, which the protocol gains anyway.
   * The codebook changes count while there are any, and so does a shared word
   * that differs from what the protocol shows for it.
   */
  unsaved: boolean;
  /**
   * Whether the editor may write: the host granted it the stage. An editor
   * that was never granted it holds nothing the protocol does not.
   */
  editing: boolean;
}>;

/**
 * A stage that has no unsaved changes, read as `StageDraft.stage` is, so that
 * the two differ only in what the researcher changed.
 */
export const stageAsOpened = (
  identity: StageIdentity,
  fields: StageFormDraft,
  localization: ProtocolLocalization | undefined,
): StageFormDraft =>
  withoutMissingValues(
    stageAsSaved(identity, fields, { localization, staged: NOTHING_STAGED }),
  );

/**
 * The open stage editor's draft, as an external store a host follows.
 *
 * A store rather than a value, for the reason the sections are one: the form
 * changes on every keystroke, and a host that publishes the draft to readers
 * outside React would otherwise re-render its chrome on every one to do it.
 * The snapshot is worked out when it is read, and kept until the form changes,
 * so reading it twice between changes gives the same object.
 */
export type StageDraftStore = Readonly<{
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => StageDraft;
}>;

/**
 * The draft of the stage editor this is called inside, or nothing while the
 * stage has not been read yet.
 *
 * For a host's chrome, rendered in the editor's action slot: everything a
 * host needs to know about the work on screen, with the package's own answer
 * to whether any of it would be lost.
 */
export function useStageDraftStore(): StageDraftStore | undefined {
  const { liveDraft, pendingSharedWording, storeApi, identity } =
    useStageEditorForm();
  const { committedFields, access } = useStageEdit();
  const stagedCodebook = useStagedCodebookStore();
  const localization = useProtocolLocalization();
  const { interfaceText } = useProtocolContext();
  const { withoutProposal } = useStandingStageNameProposal();
  const editing = access === 'editing';

  return useMemo(() => {
    if (committedFields === undefined) return undefined;

    // The opened document read as a save would write it, as the draft is, so
    // that a save's own changes to it are not counted as the researcher's.
    const committed = stageAsOpened(identity, committedFields, localization);

    const read = (): StageDraft => {
      const words = pendingSharedWording();
      const codebook = stagedCodebook?.read() ?? NOTHING_STAGED;
      const draft = stageAsSaved(identity, liveDraft(), {
        localization,
        staged: codebook,
      });
      // A shared word a save would write is the researcher's to lose where it
      // differs from what the protocol shows for it: their change to a word
      // it holds, or their own wording for one the stage is the first to use.
      const reworded =
        localization !== undefined &&
        words.some(
          ({ group, key, value }) =>
            !isEqual(
              value,
              standingSharedWord({ interfaceText, localization }, group, key),
            ),
        );
      return {
        stage: stageDocument(identity, draft),
        interfaceText: words,
        codebook,
        unsaved:
          reworded ||
          Object.keys(codebook).length > 0 ||
          !isEqualDeep(
            withoutMissingValues(withoutProposal(draft, committed)),
            committed,
          ),
        editing,
      };
    };

    // Kept for the form state it was read from: the form's store hands out a
    // new state object on every change and the same one otherwise.
    let readFrom: unknown;
    let snapshot: StageDraft | undefined;
    return {
      subscribe: (listener) => storeApi.subscribe(listener),
      getSnapshot: () => {
        const state = storeApi.getState();
        if (snapshot === undefined || state !== readFrom) {
          snapshot = read();
          readFrom = state;
        }
        return snapshot;
      },
    };
  }, [
    committedFields,
    editing,
    identity,
    interfaceText,
    liveDraft,
    localization,
    pendingSharedWording,
    stagedCodebook,
    storeApi,
    withoutProposal,
  ]);
}
