import { Redacted } from 'effect';
import { LayoutGroup } from 'motion/react';
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert } from '@codaco/fresco-ui/Alert';
import { FieldsDisabled } from '@codaco/fresco-ui/form/FieldsDisabled';
import FormErrorsList from '@codaco/fresco-ui/form/FormErrors';
import { useForm } from '@codaco/fresco-ui/form/hooks/useForm';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import FormStoreProvider, {
  FormStoreContext,
  useFormFieldScope,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  FieldValue,
  FormSubmitHandler,
} from '@codaco/fresco-ui/form/store/types';
import { focusFirstError } from '@codaco/fresco-ui/form/utils/focusFirstError';
import { getValue } from '@codaco/fresco-ui/form/utils/objectPath';
import isUnanswered from '@codaco/fresco-ui/form/validation/utils/isUnanswered';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  applyCommands,
  type Command,
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  collectLocalizedStringsFromSchema,
  collectProtocolObjectIdsFromSchema,
  dynamicValueReferencesIn,
  enclosingProtocolObjects,
  findDynamicValueProblems,
  type InterfaceTextUpdate,
  type LocalizationDeclaration,
  optionIdFromCaseKey,
  removedOptionIds,
  stageSchema,
  withoutRemovedOptionVersions,
} from '@codaco/protocol-validation';

import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import {
  useConditionsRegistration,
  withoutUnusedConditions,
} from '../localization/useDynamicValueSite.ts';
import type {
  StageEditorActions,
  StageSection,
} from '../stage-editor-contract.ts';
import {
  savedStageFields,
  SHARED_WORDING_PATH,
  stageDocument,
  stageFieldsOf,
  type StageFormDraft,
  type StageIdentity,
} from '../stageDocument.ts';
import { NOT_READY_MESSAGE, useStageEdit } from '../stageEdit.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';
import {
  NOTHING_STAGED,
  type StagedCodebook,
  useStagedCodebookStore,
} from '../state/stagedCodebook.ts';
import { useLatest } from '../state/useLatest.ts';
import {
  dormantFieldsOf,
  mountedPathsOf,
  documentFromSubmission,
} from './documentFromSubmission.ts';
import {
  SectionOutlineStore,
  type SectionValidationIssue,
} from './outlineStore.ts';
import {
  findProtocolObjectRow,
  focusProtocolObjectRow,
} from './protocolObjectRow.ts';
import { READ_ONLY_MESSAGE } from './readOnlyRefusal.ts';
import { rewriteFormStore } from './rewriteFormStore.ts';
import {
  pendingSharedWording,
  settleSharedWording,
  sharedWordingAsk,
  sharedWordingFieldName,
  sharedWordingInForm,
  sharedWordingInUse,
  sharedWordingIssues,
} from './sharedWordingDraft.ts';
import { StagedCodebookProvider } from './StagedCodebookProvider.tsx';
import {
  type OwnCommandsResult,
  StageEditorFormContext,
} from './stageEditorContext.ts';
import {
  createStageProblemsStore,
  createStageSectionsStore,
} from './stageSections.ts';

/**
 * Where the slot's own types live is `stage-editor-contract.ts`: they are part
 * of what a named editor takes, and the contract is a module of types a host
 * can read without compiling a component tree. The slot type itself is carried
 * on through here because this is the component that calls the slot; its
 * context type (`StageEditorActionContext`) is imported from the contract.
 */
export type { StageEditorActions } from '../stage-editor-contract.ts';

export type StageEditorShellProps = Readonly<{
  /** The host's action chrome. Receives the form id and whether it may write. */
  actions?: StageEditorActions;
  /**
   * The host's chrome ABOVE the form, drawn immediately before the `<form>`
   * and inside the form's own provider — which is the pair a stage title
   * needs, the name being a field of this form.
   */
  header?: StageEditorActions;
  children: ReactNode;
  className?: string;
}>;

/**
 * The one form every stage editor is built inside.
 *
 * Every named editor composes sections into this shell, and the shell owns
 * everything a stage editor does regardless of which stage it is editing: one
 * form store holding the whole document, the register of which sections are
 * mounted and how each one stands, the submit that hands the document back,
 * and a slot where the host puts its own buttons.
 *
 * The store is keyed by the stage and by how many drafts have been discarded,
 * because Fresco forms have no reinitialise: opening a different stage is a
 * different form, and so is starting again from the protocol's own version
 * after a save the host refused.
 */
export default function StageEditorShell(props: StageEditorShellProps) {
  const { identity, committedFields, access } = useStageEdit();
  const intl = useAppIntl();
  const [discarded, setDiscarded] = useState(0);
  const [lostMessage, setLostMessage] = useState<string | undefined>(undefined);

  const discardDraft = useCallback((message: string) => {
    setLostMessage(message);
    setDiscarded((count) => count + 1);
  }, []);

  // A stage the protocol will not open is the one case that has to be said
  // rather than waited out: the document is never arriving, so a form waiting
  // for it is a page that never finishes opening.
  if (access === 'unavailable') {
    return (
      <Alert variant="destructive">
        {intl.formatMessage(messages.stageUnavailable)}
      </Alert>
    );
  }

  // Nothing is drawn until the host has handed the stage over. A form built
  // from a document that has not arrived would seed every field from nothing
  // and then have to be written over.
  if (identity === undefined || committedFields === undefined) return null;

  return (
    <StageDocument
      key={`${identity.type}:${identity.id}:${discarded}`}
      committedFields={committedFields}
    >
      {(document, setDocument, saved, setSaved) => (
        <StageEditorFormBody
          {...props}
          identity={identity}
          document={document}
          setDocument={setDocument}
          saved={saved}
          setSaved={setSaved}
          lostMessage={lostMessage}
          discardDraft={discardDraft}
        />
      )}
    </StageDocument>
  );
}

/**
 * The document the form is editing, held above the form store so the store can
 * be handed it.
 *
 * A structural write — a row inserted, a capability switched off — reaches
 * paths no control is registered at, and the form has nowhere to keep those.
 * Seeded from what the lock handed over and advanced by every such write; a
 * submit replays the form's own values over it. Every field with no starting
 * value of its own is seeded from this, which is why the form store is given
 * it rather than each field being handed its own.
 *
 * Held twice on purpose. The ref is what a write reads and writes, because a
 * second write in the same turn has to see the first. The state is what
 * everything under the form reads, because a control that mounts AFTER a write
 * seeds itself from this document — a list revealed by a group being opened, a
 * field inside a capability switched back on — and a value that had not moved
 * would put back what the write threw away.
 *
 * Keyed by the caller, so opening a different stage — or starting again from
 * the protocol's own version after a save the host refused — is a different
 * document and a different form store, which Fresco has no reinitialise for.
 *
 * The SAVED document is held beside it, and is a different thing: the stage as
 * the protocol last stored it. It starts as the same document and moves only
 * when a save succeeds, where the working one also moves on every structural
 * write. A section that puts back a value the researcher already agreed to —
 * the pedigree's terminology, thrown away and restored by a round trip through
 * the other framing — has to read the saved one, because the write that threw
 * the value away moved the working document out from under it. A discard or a
 * lost lock needs nothing here: both remount this by the key above, which
 * seeds both documents again from what the protocol holds.
 */
function StageDocument({
  committedFields,
  children,
}: Readonly<{
  committedFields: StageFormDraft;
  children: (
    document: StageFormDraft,
    setDocument: Dispatch<SetStateAction<StageFormDraft>>,
    saved: StageFormDraft,
    setSaved: Dispatch<SetStateAction<StageFormDraft>>,
  ) => ReactNode;
}>) {
  const [document, setDocument] = useState<StageFormDraft>(committedFields);
  const [saved, setSaved] = useState<StageFormDraft>(committedFields);

  return (
    <FormStoreProvider initialValues={document}>
      <StagedCodebookProvider>
        {children(document, setDocument, saved, setSaved)}
      </StagedCodebookProvider>
    </FormStoreProvider>
  );
}

/**
 * The working document, as a cell a write can update and the next write read
 * in the same turn. A class rather than a ref because the editor hands
 * callbacks that read it to the context it publishes, and a ref read from
 * those callbacks would look to the React Compiler like a ref read in render.
 */
class WorkingDocument {
  #draft: StageFormDraft;

  constructor(initial: StageFormDraft) {
    this.#draft = initial;
  }

  read(): StageFormDraft {
    return this.#draft;
  }

  write(next: StageFormDraft): void {
    this.#draft = next;
  }
}

function StageEditorFormBody({
  actions,
  header,
  children,
  className,
  identity,
  document,
  setDocument,
  saved,
  setSaved,
  lostMessage,
  discardDraft,
}: StageEditorShellProps &
  Readonly<{
    identity: StageIdentity;
    document: StageFormDraft;
    setDocument: Dispatch<SetStateAction<StageFormDraft>>;
    saved: StageFormDraft;
    setSaved: Dispatch<SetStateAction<StageFormDraft>>;
    lostMessage: string | undefined;
    discardDraft: (message: string) => void;
  }>) {
  const { formId, access, holder, creation, save } = useStageEdit();
  // Everything below the shell asks one question — may this write? — and a
  // stage the host has not granted yet answers it exactly as one somebody else
  // holds does. What differs is what is SAID about it, and that is decided
  // here: only a held stage has a holder to name, and only a stage still
  // opening is worth trying again in a moment.
  const readOnly = access !== 'editing';
  // This body is only drawn for a stage the protocol opened, so `unavailable`
  // (which the shell above answers by drawing something else) cannot be the
  // access a host's slot is called with.
  const slotAccess = access === 'unavailable' ? 'pending' : access;
  const writeRefusal =
    access === 'readOnly' ? READ_ONLY_MESSAGE : NOT_READY_MESSAGE;
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const protocol = useProtocolContext();
  const { codebook } = protocol;
  // Read by the shared words a save writes, which a host also reads from a
  // store subscription: the protocol as it stands then, not as it was when
  // the callback was made.
  const latestProtocol = useLatest(protocol);
  const storeApi = useContext(FormStoreContext);
  const stagedCodebook = useStagedCodebookStore();
  // The document as the controls last left it, and what a structural write
  // reads and writes. Held in the body that does both, and seeded from the
  // document it mounts with; the caller's key remounts the two together.
  const [working] = useState(() => new WorkingDocument(document));
  const formRef = useRef<HTMLFormElement>(null);
  const fieldScope = useFormFieldScope();
  const outline = useMemo(() => new SectionOutlineStore(), []);
  // Beside the registry rather than derived from it on every render: a host
  // reads this with `useSyncExternalStore`, which re-subscribes whenever the
  // store's identity moves, and a new store per render would tear its list
  // down and build it again on every keystroke.
  const sections = useMemo(
    () =>
      storeApi === undefined
        ? undefined
        : createStageSectionsStore(outline, storeApi),
    [outline, storeApi],
  );
  const problems = useMemo(() => createStageProblemsStore(outline), [outline]);

  const [refusedWrite, setRefusedWrite] = useState<string | undefined>(
    undefined,
  );
  const clearRefusedWrite = useCallback(() => {
    setRefusedWrite(undefined);
  }, []);
  // A refusal reported while the stage cannot be written goes the moment the
  // stage can be, and only then: a list editor also reports refusals on a
  // writable stage (a batch it chose not to issue), and those stand until the
  // next write. Adjusted during the render that sees the access change rather
  // than in an effect, which would draw one frame of a writable stage still
  // carrying a refusal banner.
  const [wasReadOnly, setWasReadOnly] = useState(readOnly);
  if (wasReadOnly !== readOnly) {
    setWasReadOnly(readOnly);
    if (!readOnly) setRefusedWrite(undefined);
  }

  /**
   * The one way a refused structural write is said out loud, wherever the
   * refusal was decided.
   *
   * `applyOwnCommands` names the refusal it can see for itself — the editor
   * being read-only — and a list editor names the ones it cannot: a batch the
   * list decided not to issue, because the row it named is gone or cannot be
   * told from the rows beside it, reaches this form as nothing at all.
   */
  const reportRefusedWrite = useCallback((message: string) => {
    setRefusedWrite(message);
  }, []);

  /**
   * The document right now: what the controls hold, over what has been written.
   *
   * The values come from the form's own `getFormValues`, which is what a
   * submit is handed — and it has to be, because `documentFromSubmission`
   * reads them by field PATH. Assembled here by field NAME instead, every
   * control registered beneath a top-level key (`form.title`, `form.fields`)
   * looked to that read like a field the submission never carried, and was
   * skipped: this answered with the committed document wherever a section
   * writes into a nested part of the stage, so a host reading it saw a
   * researcher's unsaved form as no change at all.
   */
  const liveDraft = useCallback((): StageFormDraft => {
    if (storeApi === undefined) return working.read();
    return documentFromSubmission({
      currentFields: working.read(),
      submittedValues: storeApi.getState().getFormValues(),
      mountedPaths: mountedPathsOf(storeApi),
      dormantFields: dormantFieldsOf(storeApi),
    });
  }, [storeApi, working]);

  // A problem the last save found inside a prompt, a field or another object
  // of the stage stays with that object when the list holding it is reordered
  // before the next save.
  useEffect(() => {
    // The stage's own id, at `['id']`, names nothing inside the stage.
    outline.setObjectLocator((id) =>
      collectProtocolObjectIdsFromSchema(
        stageSchema,
        stageDocument(identity, liveDraft()),
      )
        .find((object) => object.id === id && object.path.length > 1)
        ?.path.slice(0, -1),
    );
    return () => outline.setObjectLocator(undefined);
  }, [identity, liveDraft, outline]);

  /**
   * The shared words a save would write with the stage as the form holds it
   * now (see `pendingSharedWording`): the researcher's changes to them, and
   * those the stage is the first to use. Read, like `liveDraft`, rather than
   * subscribed.
   */
  const sharedWordingToSave = useCallback(
    (fields: StageFormDraft) =>
      storeApi === undefined
        ? []
        : pendingSharedWording(
            latestProtocol(),
            identity,
            fields,
            (group, key) => sharedWordingInForm(storeApi, group, key),
          ),
    [identity, latestProtocol, storeApi],
  );
  const pendingWording = useCallback(
    () => sharedWordingToSave(liveDraft()),
    [liveDraft, sharedWordingToSave],
  );

  /**
   * The shared words of the last save nobody answered, kept with what the
   * researcher had asked for then: see `handleSubmit`. Any answer clears them.
   */
  const unresolvedWording = useRef<
    | Readonly<{ ask: string; wording: readonly InterfaceTextUpdate[] }>
    | undefined
  >(undefined);

  /**
   * The object the last refused save was about, for the refusal's focus to
   * reach once its message is on screen: see `onSubmitInvalid`.
   */
  const refusedObjectId = useRef<string | undefined>(undefined);

  /**
   * How this form writes structurally, as a list editor commits one row
   * operation rather than as a researcher types into a control.
   *
   * There is no host in it: the editor owns the section while it holds the
   * lock, so the batch is applied to the document the form is holding and the
   * result handed straight back. An empty batch is how a caller READS that
   * document, so it writes nothing and can never be refused.
   */
  const applyOwnCommands = useCallback(
    (commands: readonly Command[]): OwnCommandsResult => {
      const before = liveDraft();
      if (commands.length === 0) return { draft: before, refused: false };
      if (readOnly) {
        reportRefusedWrite(writeRefusal);
        return { draft: before, refused: true };
      }
      const next = applyCommands(before, [...commands]);
      working.write(next);
      setDocument(next);
      clearRefusedWrite();
      return { draft: next, refused: false };
    },
    [
      clearRefusedWrite,
      liveDraft,
      readOnly,
      reportRefusedWrite,
      setDocument,
      working,
      writeRefusal,
    ],
  );

  /**
   * Carries a change the host made to the stored stage into every copy of it
   * the editor holds. Not refused while read-only: it writes nothing the
   * protocol does not already hold.
   */
  const mapDocuments = useCallback(
    (rewrite: (fields: StageFormDraft) => StageFormDraft) => {
      if (storeApi !== undefined) {
        rewriteFormStore(storeApi, liveDraft(), rewrite);
      }
      working.write(rewrite(working.read()));
      setDocument(rewrite);
      setSaved(rewrite);
    },
    [liveDraft, setDocument, setSaved, storeApi, working],
  );

  const handleSubmit = useCallback<FormSubmitHandler>(
    async (values) => {
      // The store and the sections resolved against it stand or fall together
      // — the second is made from the first — and neither outliving the form
      // it belongs to is the same news: there are no values left to save.
      if (storeApi === undefined || sections === undefined) {
        return { success: false, formErrors: [UNAVAILABLE_MESSAGE] };
      }
      if (readOnly) {
        return { success: false, formErrors: [writeRefusal] };
      }

      // As the stage will be saved: holding exactly the wording settings that
      // apply to it (see `stageDocument`), so the schema judges what is
      // saved, and the draft the form goes on editing is what was stored.
      // Without the conditions no text names any more (see
      // `withoutUnusedConditions`), however their last use went, and without
      // the wording written for options that the stage's codebook changes
      // leave out (see `withoutVersionsForStagedRemovals`).
      const fields = withoutVersionsForStagedRemovals(
        identity,
        withoutUnusedConditions(
          savedStageFields(
            identity,
            documentFromSubmission({
              currentFields: working.read(),
              submittedValues: values as Record<string, FieldValue>,
              mountedPaths: mountedPathsOf(storeApi),
              dormantFields: dormantFieldsOf(storeApi),
            }),
            localization,
          ),
          saved,
        ),
        stagedCodebook?.read() ?? NOTHING_STAGED,
      );
      working.write(fields);

      // The schema's reading of the stage. Anchored problems go to the
      // outline, which files each under the section that answers for it and
      // the rest into the stage-level list `problems` publishes — both the
      // host's to render.
      //
      // What this form says for itself is the account of the REFUSAL: each
      // section's problems named by that section, then the rules about the
      // stage as a whole. The unattributed ones are deliberately not here;
      // they are what a host's own issue surfacing is for.
      const { sections: stageIssues, whole } = stageProblems(
        identity,
        fields,
        localization,
        codebook,
      );
      // The shared words changed in the stage editor, and those the stage is
      // the first to use, are saved with it, so a word that cannot be saved
      // refuses the stage, as a setting of its own would, and is answered for
      // by the field that holds it.
      //
      // Worked out from the protocol as well as the draft, and a save that
      // lands changes what the protocol holds: a save whose answer was lost
      // would otherwise send different words when it is asked again, under a
      // different request id, and a stage being added would be added twice.
      // So while the researcher asks for the same thing (the same stage and
      // the same words of their own) after a save nobody answered, the same
      // words go. After an answer they are worked out again: a refused save
      // wrote nothing, and a collaborator may have saved words for the same
      // entries since.
      const ask = contentHash({
        stage: stageFieldsOf(fields),
        wording: sharedWordingAsk(storeApi),
      });
      const kept = unresolvedWording.current;
      const wording =
        kept?.ask === ask ? kept.wording : sharedWordingToSave(fields);
      const wordingIssues =
        localization === undefined
          ? []
          : sharedWordingIssues(wording, localization.defaultLocale, intl);
      const anchored = [...stageIssues, ...wordingIssues];
      outline.setValidationIssues(anchored);
      if (anchored.length > 0 || whole.length > 0) {
        const said = [...sectionProblems(sections.getSnapshot()), ...whole];
        // The generic refusal only where the editor has nothing more precise
        // to say — every anchored problem claimed by a field that is already
        // stating it beside itself, which is two accounts of one fault.
        return {
          success: false,
          formErrors: said.length > 0 ? said : [INVALID_STAGE_MESSAGE],
          // A shared word answers for itself beside its field, which takes
          // focus as a refused field does, once its part has opened over it.
          fieldErrors: Object.fromEntries(
            wordingIssues.map(({ path: [, group, key], message }) => [
              sharedWordingFieldName(String(group), String(key)),
              [message],
            ]),
          ),
        };
      }

      // Forgotten before the save, so that one which throws — a refusal there
      // is no outcome for — is an answer like any other.
      unresolvedWording.current = undefined;
      // The codebook changes made while the stage was open are saved with it,
      // in the same revision (see `StagedCodebookStore`).
      const codebookChanges = stagedCodebook?.read() ?? NOTHING_STAGED;
      const outcome = await save(fields, wording, codebookChanges);
      if (outcome.status === 'unanswered') {
        unresolvedWording.current = { ask, wording };
      }
      if (outcome.status === 'saved') {
        // A save is the only thing that may move the baselines the form's
        // dirty flag is measured against, and a host's discard prompt reads
        // that flag. A structural write and a refused save both advance the
        // working document out of values nobody has stored, so a baseline
        // taking those would let a researcher leave without being asked,
        // losing work the editor was still showing them. (A field remounting
        // after one seeds itself from the working document, as ever.)
        setDocument(fields);
        // And the only thing that moves what the protocol has STORED, which
        // is the other question a section can ask about the stage: what the
        // researcher agreed to, as against what the form is holding now.
        setSaved(fields);
        // The codebook changes it wrote are the protocol's now. Cleared only
        // where they are the ones that were saved: a change made while the
        // save was in flight is a change the protocol does not hold yet.
        if (
          stagedCodebook !== undefined &&
          stagedCodebook.read() === codebookChanges
        ) {
          stagedCodebook.restore(NOTHING_STAGED);
        }
        // The shared words it wrote are the protocol's now, those it left out
        // of an entry the stage uses are what the protocol shows, and those of
        // an entry the stage stopped using are gone with the draft.
        storeApi.getState().rebaseToDocument({
          ...fields,
          [SHARED_WORDING_PATH]: settleSharedWording(
            storeApi,
            wording,
            latestProtocol(),
            sharedWordingInUse(latestProtocol(), identity, fields),
          ),
        });
        clearRefusedWrite();
        return { success: true };
      }
      if (outcome.status === 'lost') {
        // Nothing is retried and nothing is re-acquired: the section belongs to
        // somebody else now, so what is on screen is a draft of a document this
        // editor may no longer write. It goes, and the form starts again from
        // what the protocol holds.
        discardDraft(outcome.message);
        return { success: false, formErrors: [outcome.message] };
      }
      refusedObjectId.current =
        outcome.status === 'refused' ? outcome.objectId : undefined;
      return { success: false, formErrors: [outcome.message] };
    },
    [
      clearRefusedWrite,
      codebook,
      discardDraft,
      identity,
      intl,
      latestProtocol,
      localization,
      outline,
      readOnly,
      save,
      saved,
      sections,
      setDocument,
      setSaved,
      sharedWordingToSave,
      stagedCodebook,
      storeApi,
      working,
      writeRefusal,
    ],
  );

  /**
   * Whether a save is in flight, worn by the FORM.
   *
   * The package's own `SubmitButton` already says this about itself, but a
   * host need not use it: `formId` is the whole contract for a submit control
   * rendered outside the form, and a plain `<button form={formId}>` is a
   * conforming host. So the fact that the form is busy has to be readable from
   * the form itself.
   */
  const isSubmitting = useFormStore((state) => state.isSubmitting);

  const { formProps, formErrors } = useForm({
    onSubmit: handleSubmit,
    onSubmitInvalid: (errors) => {
      // Both halves: the element, because an item dialog over the editor
      // renders the same field names; the store's identity, because the
      // stage's NAME is drawn outside this element and is still ours.
      //
      // A refusal the schema anchored at a path has no field error of its
      // own, so the first field that answers for one takes focus instead.
      const fieldName = outline
        .getSnapshot()
        .flatMap((section) => section.issues)[0]?.fieldName;
      const answering =
        Object.keys(errors.fieldErrors).length === 0 && fieldName !== undefined
          ? { formErrors: [], fieldErrors: { [fieldName]: [] } }
          : errors;
      focusFirstError(answering, formRef.current, fieldScope);
      // A refusal about one row of a list goes to that row. Where the row is
      // not on screen, focus stays where the refusal left it.
      const objectId = refusedObjectId.current;
      refusedObjectId.current = undefined;
      const row =
        objectId === undefined
          ? undefined
          : findProtocolObjectRow(formRef.current, objectId);
      if (row !== undefined) focusProtocolObjectRow(row);
    },
  });

  // A refused structural write, and the draft a refused save discarded, are
  // reported beside whatever the last submit had to say: they are the same
  // kind of news about the same form. `undefined` rather than an empty list —
  // the region is not rendered at all when there is nothing to report.
  const reportedErrors = useMemo(() => {
    const extra = [refusedWrite, lostMessage].filter(
      (message): message is string => message !== undefined,
    );
    if (extra.length === 0) return formErrors;
    return [...(formErrors ?? []), ...extra];
  }, [formErrors, lostMessage, refusedWrite]);

  // The outline reads the sections and their fields off the page, and nothing
  // tells it when either changes: a component reordering its sections, or
  // revealing a field, re-renders itself and not the outline beside it.
  // Watching the form's own subtree is what closes that gap — text included,
  // because a field's label is what the outline calls it in a problem, and
  // `aria-invalid`, because a control that decides its own validity against
  // the rest of the protocol can flip it without anything else on the page
  // moving.
  useEffect(() => {
    const form = formRef.current;
    if (form === null) return undefined;
    const observer = new MutationObserver(() => outline.revalidate());
    observer.observe(form, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-invalid'],
    });
    return () => observer.disconnect();
  }, [outline]);

  const layoutGroupId = useId();
  const context = useMemo(
    () =>
      storeApi === undefined
        ? null
        : {
            formId,
            storeApi,
            committedFields: document,
            savedFields: saved,
            liveDraft,
            pendingSharedWording: pendingWording,
            applyOwnCommands,
            mapDocuments,
            reportRefusedWrite,
            identity,
            creation,
            readOnly,
            outline,
          },
    [
      applyOwnCommands,
      creation,
      document,
      formId,
      identity,
      liveDraft,
      mapDocuments,
      outline,
      pendingWording,
      readOnly,
      reportRefusedWrite,
      saved,
      storeApi,
    ],
  );

  if (context === null || sections === undefined) return null;

  return (
    <StageEditorFormContext value={context}>
      <div className={cx('@container flex w-full flex-col', className)}>
        {/*
          One column, at the width and with the gutters Architect's stage
          editor has always had. A host that wants a list of the sections
          beside the form renders it in its own chrome, out of `sections` on
          the action slot; this package draws no list of its own.

          `@container` stays on the element above rather than here, so a
          section asking about the space it has is answered about the room the
          host gave the editor and not about this column's own cap.

          Two elements, exactly as Architect had them (`StageEditor.tsx:733`):
          the gutters on this wrapper and the cap on the column inside it.
          `max-width` is a border-box cap, so both on one element spent the
          gutters out of the 896px rather than outside it and drew every
          section 848px wide.
        */}
        <div className="phone-landscape:px-6 px-4">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
            {header?.({
              formId,
              readOnly,
              access: slotAccess,
              sections,
              problems,
            })}
            <form
              id={formId}
              ref={formRef}
              noValidate // The form reports its own problems; the browser's differ.
              aria-busy={isSubmitting}
              onSubmit={formProps.onSubmit}
              className="flex min-w-0 flex-col"
            >
              {/*
                No heading level is stated here, and that is the whole of this
                editor's part in the document outline: the stage's own title is
                the HOST's, drawn in the header slot above, so the host is also
                the only thing that knows what heading these sections sit
                under. It says so with
                `EnclosingHeadingLevel`, and each section counts one below it.
                A host that states nothing gets fresco's own page convention,
                where a top-level `Section` is an `h3`.
              */}
              <LayoutGroup id={layoutGroupId}>
                {access === 'readOnly' && (
                  <Alert variant="info" density="compact">
                    {holder === undefined
                      ? intl.formatMessage(messages.heldByNobodyNamed)
                      : intl.formatMessage(messages.heldBy, {
                          holder: Redacted.value(holder.displayName),
                        })}
                  </Alert>
                )}
                {reportedErrors && (
                  <FormErrorsList key="form-errors" errors={reportedErrors} />
                )}
                {/*
                  Said once by the form rather than by every control: being
                  unable to write is a property of the edit, not of any one
                  field, so no section has to remember to pass it down.
                */}
                <ConditionsRegistration />
                <FieldsDisabled disabled={readOnly}>{children}</FieldsDisabled>
              </LayoutGroup>
            </form>
            {actions?.({
              formId,
              readOnly,
              access: slotAccess,
              sections,
              problems,
            })}
          </div>
        </div>
      </div>
    </StageEditorFormContext>
  );
}

/**
 * The anchored refusals as sentences for the form's own error list, each named
 * by the section that answers for it.
 *
 * Read from the published sections rather than from the issues themselves, so
 * there is one resolution of what is wrong and who answers for it: what this
 * says and what a host's section list says cannot come apart, and a problem a
 * control is already stating beside itself is left to that control in both.
 *
 * Encoded rather than formatted, like every other refusal the form carries:
 * these are handed to `useForm` as `formErrors` and rendered by `FormErrors`,
 * which decodes them where they are read, so a refusal already on screen
 * follows a change of language. The sentence inside is encoded too — or is a
 * plain one the protocol schema wrote about a named thing, which the same
 * route passes through untouched.
 */
/**
 * Puts the conditions the stage's text tests among what a save writes,
 * whichever sections the stage has: a text field anywhere in it may add one.
 */
function ConditionsRegistration() {
  const conditions = useConditionsRegistration();
  return <div hidden {...conditions} />;
}

function sectionProblems(sections: readonly StageSection[]): string[] {
  return sections.flatMap((section) =>
    section.problems.map((problem) =>
      createMessageError(messages.sectionProblem, {
        sectionTitle: section.title,
        problem: { messageError: problem },
      }),
    ),
  );
}

/**
 * `fields` without the versions that the stage's text writes for options that
 * a variable in the stage's changed codebook sections does not have (see
 * `withoutRemovedOptionVersions`). An option can be deleted from inside a
 * stage editor (the Family Pedigree manages its gender identity options
 * there), and the stage's own text may have a version for it. That version
 * names an option that no longer exists, so the stage's check would refuse
 * the save until the researcher found and removed it.
 *
 * The text is compared with the options each changed variable has as the
 * edit leaves it (`edited`), not with what the protocol held before (`base`):
 * an option created and removed in the same edit, or on a variable or section
 * the edit created, was never in the protocol, and its version must go too.
 * Text about a variable that no changed section has is left as it is.
 */
function withoutVersionsForStagedRemovals(
  identity: StageIdentity,
  fields: StageFormDraft,
  staged: StagedCodebook,
): StageFormDraft {
  const sections = Object.values(staged).map(({ edited }) => edited);
  if (sections.length === 0) return fields;
  const removed = removedOptionIds(
    [optionsTheTextChooses(identity, fields)],
    sections,
  );
  if (removed.size === 0) return fields;
  let protocol: Readonly<{ stages: readonly SectionDoc[] }> = {
    stages: [{ ...fields, id: identity.id, type: identity.type }],
  };
  for (const [variableId, optionIds] of removed) {
    protocol = withoutRemovedOptionVersions(protocol, variableId, optionIds);
  }
  const [stage] = protocol.stages;
  if (stage === undefined) return fields;
  const { id: _id, type: _type, ...pruned } = stage;
  return pruned;
}

/**
 * The options that the stage's text gives a version for, in any translation,
 * by the variable whose select chooses them. They are returned in the shape
 * of a codebook record that holds variables, so that `removedOptionIds` can
 * compare them with the options the changed sections have.
 */
function optionsTheTextChooses(
  identity: StageIdentity,
  fields: StageFormDraft,
): Readonly<{
  variables: Record<string, { options: { id: string }[] }>;
}> {
  const byVariable = new Map<string, Set<string>>();
  const document = stageDocument(identity, fields);
  for (const { value } of collectLocalizedStringsFromSchema(
    stageSchema,
    document,
  )) {
    for (const message of Object.values(value)) {
      for (const { parsed, caseKeys } of dynamicValueReferencesIn(message)) {
        if (parsed?.kind !== 'attribute') continue;
        const options = byVariable.get(parsed.variableId) ?? new Set();
        for (const key of caseKeys) {
          const optionId = optionIdFromCaseKey(key);
          if (optionId !== undefined) options.add(optionId);
        }
        byVariable.set(parsed.variableId, options);
      }
    }
  }
  return {
    variables: Object.fromEntries(
      [...byVariable].map(([variableId, options]) => [
        variableId,
        { options: [...options].map((id) => ({ id })) },
      ]),
    ),
  };
}

/**
 * What the schema says is wrong with the stage, split by whether a section can
 * answer for it.
 *
 * A problem anchored at a path belongs to whichever section owns that path, so
 * it can be named by that section — above the form, and in a host's own list
 * of the sections. A problem anchored at NOTHING is about the stage as a whole
 * — a rule relating two of its keys — and no section can be pointed at for it,
 * so it is read out in the schema's own words. Dropping either was the same as
 * accepting it: the save would have gone ahead with nothing on screen to say
 * why it should not have.
 *
 * Each anchored issue is also asked the question the validator's own answer
 * cannot settle: is this a value that is wrong, or a value that is not there?
 * Zod finalises an issue without keeping what it was given, and the code is the
 * same either way — a missing key and a number where a string belongs are both
 * `invalid_type` — so the document it judged is what says which. Read with the
 * same predicate a required field is judged by, so "empty" means one thing in
 * this editor.
 */
function stageProblems(
  identity: StageIdentity,
  fields: StageFormDraft,
  localization: LocalizationDeclaration | undefined,
  codebook: unknown,
): Readonly<{ sections: SectionValidationIssue[]; whole: string[] }> {
  const document = stageDocument(identity, fields);
  const result = stageSchema.safeParse(document);
  const sections: SectionValidationIssue[] = [];
  const whole: string[] = [];

  // What the protocol's own check asks of the values a stage's text shows,
  // and which the stage's schema cannot: that each is bound and can be shown
  // there. A stage saved without asking would leave the protocol invalid
  // until it is next checked whole.
  const seen = new Set<string>();
  for (const problem of findDynamicValueProblems(
    { codebook, stages: [document] },
    collectLocalizedStringsFromSchema(stageSchema, document).map((hit) => ({
      ...hit,
      path: ['stages', 0, ...hit.path],
    })),
  )) {
    const path = problem.path.slice(2);
    const key = JSON.stringify([path, problem.message]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (path.length === 0) {
      whole.push(problem.message);
      continue;
    }
    sections.push({
      path,
      code: 'custom',
      message: problem.message,
      absent: false,
    });
  }

  if (result.success) {
    return { sections: withEnclosingObjects(document, sections), whole };
  }
  for (const issue of result.error.issues) {
    const path = issue.path.map((part) =>
      typeof part === 'symbol' ? String(part) : part,
    );
    if (path.length === 0) {
      // A key the schema does not name is the HOST's to refuse — it answers
      // `INVALID_SHAPE` for a document that is not shaped like its section, and
      // an editor with a second, stricter opinion would refuse a save the
      // protocol would have taken. Everything else anchored at nothing is a
      // rule about the stage's own keys, which the researcher can act on.
      if (issue.code !== 'unrecognized_keys') whole.push(issue.message);
      continue;
    }
    sections.push({
      path,
      code: issue.code,
      message: issue.message,
      absent: isUnanswered(getValue(fields, path)),
    });
  }
  return { sections: withEnclosingObjects(document, sections), whole };
}

/**
 * Each issue with the innermost protocol object inside the stage that holds
 * it. The stage itself is left out: every problem is inside it, so it says
 * nothing about where one belongs.
 */
function withEnclosingObjects(
  document: SectionDoc,
  issues: readonly SectionValidationIssue[],
): SectionValidationIssue[] {
  const objects = enclosingProtocolObjects(
    stageSchema,
    document,
    issues.map((issue) => issue.path),
  );
  return issues.map((issue, index) => {
    const object = objects[index];
    return object === undefined || object.path.length === 0
      ? issue
      : { ...issue, object };
  });
}

/**
 * What a save that reached nothing is called on screen, and what a read-only
 * editor says about who has the stage.
 *
 * The refusals are encoded rather than formatted, because neither is rendered
 * where it is decided: they are handed to the form as `formErrors`, held there
 * until something replaces them, and rendered by `FormErrors`, which decodes
 * them — so a refusal already on screen follows a change of language.
 *
 * The read-only sentence a WRITE is refused with is not among them: a control
 * can decide for itself that a write may no longer happen, so it lives in
 * `readOnlyRefusal.ts`, where both this shell and those controls read the one
 * declaration of it.
 */
const messages = defineMessages({
  formUnavailable: {
    id: 'protocolBuilder.shell.formUnavailableRefusal',
    defaultMessage:
      'This stage could not be saved because its form is no longer available. Reopen the stage and try again.',
    description:
      'Shown above a stage editor’s fields when a save arrives after the editor’s own form has been taken down, so there are no values left to save.',
  },
  invalidStage: {
    id: 'protocolBuilder.shell.invalidStageRefusal',
    defaultMessage: 'This stage is not finished, so it was not saved.',
    description:
      'Shown above a stage editor’s fields when the stage does not yet satisfy the protocol’s own rules for this interface, so the save was not attempted, and every fault is already stated beside the control that holds it. A stage is one step of an interview.',
  },
  sectionProblem: {
    id: 'protocolBuilder.shell.sectionProblem',
    defaultMessage: '{sectionTitle}: {problem}',
    description:
      'Shown above a stage editor’s fields, once for each thing the protocol refused about the stage, when the save was not attempted. sectionTitle is the name of the section of the editor that holds the value; problem is a whole sentence saying what is wrong with it, already in the reader’s language. Both are given, so this is only the punctuation that joins them.',
  },
  heldBy: {
    id: 'protocolBuilder.shell.heldBy',
    defaultMessage:
      '{holder} is editing this stage, so you can read it but not change it.',
    description:
      'Shown at the top of a stage editor opened while a collaborator holds it. holder is that person’s display name, which the host supplies. A stage is one step of an interview.',
  },
  stageUnavailable: {
    id: 'protocolBuilder.shell.stageUnavailable',
    defaultMessage:
      'This stage could not be opened. It may have been deleted while you were away. Go back to the interview and choose another one.',
    description:
      'Shown in place of a stage editor when the protocol would not open the stage at all — it has been deleted, or the application could not be reached. A stage is one step of an interview.',
  },
  heldByNobodyNamed: {
    id: 'protocolBuilder.shell.heldByNobodyNamed',
    defaultMessage:
      'Somebody else is editing this stage, so you can read it but not change it.',
    description:
      'Shown at the top of a stage editor opened while somebody the host would not name holds it. A stage is one step of an interview.',
  },
});

const UNAVAILABLE_MESSAGE = createMessageError(messages.formUnavailable);
const INVALID_STAGE_MESSAGE = createMessageError(messages.invalidStage);
