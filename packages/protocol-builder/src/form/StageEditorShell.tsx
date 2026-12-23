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

import {
  createMessageError,
  defineMessages,
  formatMessageError,
  messageErrorValues,
} from '@codaco/app-i18n/messages';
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
import {
  firstErrorFieldName,
  focusFirstError,
} from '@codaco/fresco-ui/form/utils/focusFirstError';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { UnorderedList } from '@codaco/fresco-ui/typography/UnorderedList';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  applyCommands,
  type Command,
  contentHash,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  collectProtocolObjectIdsFromSchema,
  type InterfaceTextUpdate,
  stageSchema,
} from '@codaco/protocol-validation';

import { EditorOwnerContext } from '../fields/dynamicText/editorEnvironment.ts';
import { useLanguageNaming } from '../localization/LanguageNaming.tsx';
import {
  useEditingLanguage,
  useGoToProblem,
} from '../localization/ProtocolLocalization.tsx';
import {
  useConditionsRegistration,
  useFunctionsRegistration,
  useStageTextOwner,
} from '../localization/useDynamicValueSite.ts';
import { useStagedResourceList } from '../resources/client.tsx';
import type {
  StageEditorActions,
  StageSection,
} from '../stage-editor-contract.ts';
import {
  SHARED_WORDING_PATH,
  stageDocument,
  stageFieldsOf,
  type StageFormDraft,
  type StageIdentity,
} from '../stageDocument.ts';
import { NOT_READY_MESSAGE, useStageEdit } from '../stageEdit.tsx';
import {
  useProtocolContext,
  useStoredProtocolReading,
} from '../state/protocolContext.ts';
import {
  NOTHING_STAGED,
  type StagedCodebook,
  useStagedCodebookStore,
} from '../state/stagedCodebook.ts';
import { useLatest } from '../state/useLatest.ts';
import { isUnansweredWording } from './defaultLanguageText.ts';
import {
  dormantFieldsOf,
  mountedPathsOf,
  documentFromSubmission,
} from './documentFromSubmission.ts';
import {
  type SectionValidationIssue,
  SectionOutlineStore,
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
} from './sharedWordingDraft.ts';
import { stageAsSaved } from './stageAsSaved.ts';
import {
  checkStageDraft,
  type StageCheckResult,
  UNCHECKED_MESSAGE,
} from './stageCheck/checkStageDraft.ts';
import {
  ElsewhereStore,
  type StageCheckSource,
  StageCheckStore,
} from './stageCheck/stageCheckStore.ts';
import { standingProblems } from './stageCheck/standingProblems.ts';
import { StagedCodebookProvider } from './StagedCodebookProvider.tsx';
import {
  type OwnCommandsResult,
  StageEditorFormContext,
} from './stageEditorContext.ts';
import {
  StageHistoryProvider,
  useStageHistory,
} from './StageHistoryProvider.tsx';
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
  const protocolStatus = useStoredProtocolReading().status;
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

  // Nor until the rest of the protocol has been read. A section drawn before
  // the codebook has arrived reads the node type or attribute that the stage
  // names as deleted, shows its id in place of its name, and changes size
  // when the name arrives a moment later. A protocol that could not be read
  // is drawn as it stands, because it is never going to finish.
  if (protocolStatus === 'reading') return null;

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
      <StageHistoryProvider>
        <StagedCodebookProvider>
          {children(document, setDocument, saved, setSaved)}
        </StagedCodebookProvider>
      </StageHistoryProvider>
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
  readonly #listeners = new Set<() => void>();

  constructor(initial: StageFormDraft) {
    this.#draft = initial;
  }

  read(): StageFormDraft {
    return this.#draft;
  }

  write(next: StageFormDraft): void {
    if (next === this.#draft) return;
    this.#draft = next;
    for (const listener of this.#listeners) listener();
  }

  /** Calls `listener` after every write that changes the document. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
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
  const { localization } = useEditingLanguage();
  const { name: languageName } = useLanguageNaming();
  const goToProblem = useGoToProblem();
  const protocol = useProtocolContext();
  // What the editor's check of the draft starts from: the protocol as the
  // host stores it, without the codebook changes the check lays over it.
  const storedReading = useStoredProtocolReading();
  const stagedResources = useStagedResourceList();
  // Read by the shared words a save writes, which a host also reads from a
  // store subscription: the protocol as it stands then, not as it was when
  // the callback was made.
  const latestProtocol = useLatest(protocol);
  const storeApi = useContext(FormStoreContext);
  const stagedCodebook = useStagedCodebookStore();
  const history = useStageHistory();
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
    | Readonly<{
        ask: string;
        wording: readonly InterfaceTextUpdate[];
        codebook: StagedCodebook;
      }>
    | undefined
  >(undefined);

  /**
   * The object the last refused save was about, for the refusal's focus to
   * reach once its message is on screen: see `onSubmitInvalid`.
   */
  const refusedObjectId = useRef<string | undefined>(undefined);

  /**
   * What the check reads that changes without the draft changing, read when a
   * check is prepared rather than when this body rendered.
   */
  const latestStored = useLatest(storedReading);
  const latestLocalization = useLatest(localization);
  const latestIdentity = useLatest(identity);
  const latestLanguageName = useLatest(languageName);
  const latestResources = useLatest(stagedResources);

  /** The problems the draft causes outside the open stage, for a host to list. */
  const [elsewhere] = useState(() => new ElsewhereStore());

  /**
   * The editor's one check of the draft (`checkStageDraft`), which the list of
   * problems, Save and a host's Preview all read: see `StageCheckStore`.
   *
   * What it says about the stage itself is put in the outline, which files each
   * problem under the section that answers for it and the rest into the
   * stage-level list `problems` publishes, and a field rule that fails on a
   * value is shown at its field. A value not given yet is listed only while
   * the stage's omissions are being listed (`reporting`); every other problem
   * is listed at once, as the problems the draft causes elsewhere are (they go
   * to `elsewhere`).
   */
  const [check] = useState(() => {
    /**
     * The fields whose error a check showed, and not the form itself, each
     * with the check's verdict that was shown.
     */
    const shownByCheck = new Map<string, string>();
    const source: StageCheckSource = {
      reading: () => latestStored().status,
      prepare: (exactly) => {
        const reading = latestStored();
        const stored = reading.status === 'read' ? reading.sections : {};
        const staged =
          exactly?.staged ?? stagedCodebook?.read() ?? NOTHING_STAGED;
        const fields =
          exactly?.fields ??
          stageAsSaved(identity, liveDraft(), {
            localization: latestLocalization(),
            staged,
          });
        const wording = exactly?.wording ?? sharedWordingToSave(fields);
        const resources = latestResources().flatMap((resource) =>
          resource.status === 'staged'
            ? [
                {
                  id: resource.id,
                  kind: resource.kind,
                  name: Redacted.value(resource.name),
                },
              ]
            : [],
        );
        const parts = {
          stored,
          identity,
          fields,
          wording,
          staged,
          creation,
          resources,
        };
        return {
          key: contentHash({
            stage: stageDocument(identity, fields),
            wording,
            staged,
            stored: readingId(stored),
            creation: creation ?? null,
            resources,
          }),
          run: async (validate) => {
            const [standing, fieldVerdicts] = await Promise.all([
              standingProblems(stored),
              storeApi?.getState().evaluateFields() ?? {},
            ]);
            return checkStageDraft(
              {
                ...parts,
                standing,
                fieldVerdicts,
                localization: latestLocalization(),
                languageName: latestLanguageName(),
              },
              validate,
            );
          },
        };
      },
      apply: (result, reporting, refused) => {
        const issues = stageIssuesOf(result);
        outline.setValidationIssues(
          reporting ? issues : issues.filter(({ absent }) => !absent),
        );
        elsewhere.set(result.elsewhere);
        if (storeApi === undefined) return;
        // Until a save is refused, a field left empty is not shown as an
        // error: its section reads as not finished, which is what an empty
        // required value is (see `SectionOutlineStore.attributeIssues`).
        // Wording with no text in the default language is empty too. Any
        // other failing rule is shown at its field, so the list of problems
        // names it. Once a save is refused, an empty field shows its error
        // too, as the list leaves it to the field to say: one drawn only
        // after the refusal (its part of the stage opened later) was not
        // there to be checked by the save.
        const state = storeApi.getState();
        const defaultLocale = latestLocalization()?.defaultLocale;
        // An error that an earlier check showed is looked at again once the
        // check says something else of its field: what caused it may have
        // changed with nothing typed (a file that was still being read has
        // now been read), and only the form's own check of the field takes
        // its error away.
        for (const [name, shown] of shownByCheck) {
          const verdict = JSON.stringify(result.fields[name]);
          if (verdict === shown) continue;
          if (verdict === undefined) shownByCheck.delete(name);
          else shownByCheck.set(name, verdict);
          if ((state.getFieldErrors(name)?.length ?? 0) > 0) {
            void state.validateField(name, { showErrors: true });
          }
        }
        for (const name of Object.keys(result.fields)) {
          if ((state.getFieldErrors(name)?.length ?? 0) > 0) continue;
          if (
            !refused &&
            isUnansweredWording(state.getFieldState(name)?.value, defaultLocale)
          ) {
            continue;
          }
          shownByCheck.set(name, JSON.stringify(result.fields[name]));
          void state.validateField(name, { showErrors: true });
        }
      },
      // As a refused save does: every field whose rule fails shows its error,
      // a field left empty too, so everything that refuses is listed; then
      // the list of problems opens, and focus goes to the first of them
      // (`onSubmitInvalid`).
      reveal: async (result) => {
        if (storeApi === undefined) return;
        const state = storeApi.getState();
        await Promise.all(
          Object.keys(result.fields).map((name) =>
            state.validateField(name, { showErrors: true }),
          ),
        );
        state.requestErrorFocus();
      },
    };
    return new StageCheckStore({ source, reporting: creation === undefined });
  });

  // Attached before anything below asks it to check, so that a remount
  // (React runs every effect twice in StrictMode) finds it working.
  useEffect(() => check.attach(), [check]);
  // The draft is checked again whenever something that a check reads changes
  // (see `prepare` above): the form, the document that structural writes go to,
  // the codebook changes made with it, the files imported with it, the
  // protocol it is checked against (a collaborator's change, a language added),
  // and the language that its problems are described in. The first check is
  // made as soon as the protocol has been read.
  useEffect(() => {
    if (storeApi === undefined) return undefined;
    return storeApi.subscribe(() => check.changed());
  }, [check, storeApi]);
  useEffect(() => working.subscribe(() => check.changed()), [check, working]);
  useEffect(
    () => stagedCodebook?.subscribe(() => check.changed()),
    [check, stagedCodebook],
  );
  useEffect(() => {
    // Each new reading is a change to what the draft is checked against.
    if (storedReading.status !== 'reading') check.readingChanged();
  }, [check, storedReading]);
  const checkedInputs = useRef({
    stagedResources,
    localization,
    languageName,
  });
  useEffect(() => {
    const previous = checkedInputs.current;
    checkedInputs.current = {
      stagedResources,
      localization,
      languageName,
    };
    if (
      previous.stagedResources !== stagedResources ||
      previous.localization !== localization ||
      previous.languageName !== languageName
    ) {
      check.changed();
    }
  }, [check, stagedResources, localization, languageName]);
  const recheck = useCallback(() => check.recheck(), [check]);

  // The undo history begins at the stage as the editor opened it, once the
  // stage can be written and the sections have settled what they write as they
  // open (their effects run before this one).
  useEffect(() => {
    if (readOnly || history === undefined) return undefined;
    return history.attach({
      read: () => working.read(),
      write: (next) => {
        working.write(next);
        setDocument(next);
      },
      subscribe: (listener) => working.subscribe(listener),
      asSaved: (draft) =>
        stageAsSaved(latestIdentity(), draft, {
          localization: latestLocalization(),
          staged: stagedCodebook?.read() ?? NOTHING_STAGED,
        }),
    });
  }, [
    history,
    latestIdentity,
    latestLocalization,
    readOnly,
    setDocument,
    stagedCodebook,
    working,
  ]);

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
      const carry = () => {
        if (storeApi !== undefined) {
          rewriteFormStore(storeApi, liveDraft(), rewrite);
        }
        working.write(rewrite(working.read()));
      };
      // The host's change, not the researcher's: no step of theirs, and
      // carried into the steps they have taken, so that Undo cannot put back
      // what the host took away.
      if (history === undefined) carry();
      else {
        history.join(carry);
        history.rewrite(rewrite);
      }
      setDocument(rewrite);
      setSaved(rewrite);
    },
    [history, liveDraft, setDocument, setSaved, storeApi, working],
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

      // As the stage will be saved (see `stageAsSaved`), so the schema
      // judges what is saved, and the draft the form goes on editing is what
      // was stored.
      const fields = stageAsSaved(
        identity,
        documentFromSubmission({
          currentFields: working.read(),
          submittedValues: values as Record<string, FieldValue>,
          mountedPaths: mountedPathsOf(storeApi),
          dormantFields: dormantFieldsOf(storeApi),
        }),
        { localization, staged: stagedCodebook?.read() ?? NOTHING_STAGED },
      );
      // Not a step for Undo: asking to save is not a change to the stage.
      if (history === undefined) working.write(fields);
      else history.join(() => working.write(fields));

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
      // The codebook changes made while the stage was open are saved with it,
      // in the same revision (see `StagedCodebookStore`).
      const codebookChanges = stagedCodebook?.read() ?? NOTHING_STAGED;
      // The editor's one check, of exactly what this save would send: the
      // same check the list of problems and a host's Preview read. A refused
      // check is put on screen by the check itself: every problem goes to the
      // outline, which files each under the section that answers for it and
      // the rest into the stage-level list `problems` publishes, and the
      // problems it causes elsewhere to `elsewhere`, both the host's to render.
      //
      // Not asked again of a save nobody answered that is asked for again
      // unchanged (the same stage, words and codebook changes): that is no
      // new write but the question of what the first one did, which the host
      // answers from its record of it, and the first was checked when it was
      // sent. Checked again, it would be judged against a protocol that may
      // already hold what it wrote, and refused for clashing with itself.
      const resending = kept?.ask === ask && kept.codebook === codebookChanges;
      if (!resending) {
        const result = await check.checkExactly({
          fields,
          wording,
          staged: codebookChanges,
        });
        if (!result.accepted) {
          return refusedSave(result, sections.getSnapshot());
        }
      }

      // Forgotten before the save, so that one which throws — a refusal there
      // is no outcome for — is an answer like any other.
      unresolvedWording.current = undefined;
      const outcome = await save(fields, wording, codebookChanges);
      if (outcome.status === 'unanswered') {
        unresolvedWording.current = { ask, wording, codebook: codebookChanges };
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
        // What was undone from here on would be the protocol's own stage.
        history?.reset();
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
      check,
      clearRefusedWrite,
      discardDraft,
      history,
      identity,
      latestProtocol,
      localization,
      readOnly,
      save,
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
      // The problems inside the stage are listed from now on, whichever
      // refused the save: a field's own rule refuses it before the check is
      // asked.
      check.saveRefused();
      // Both halves: the element, because an item dialog over the editor
      // renders the same field names; the store's identity, because the
      // stage's NAME is drawn outside this element and is still ours.
      //
      // A refusal the schema anchored at a path has no field error of its
      // own, so the first field that answers for one takes focus instead,
      // with the sentence that states it.
      const claimed = outline
        .getSnapshot()
        .flatMap((section) => section.issues)[0];
      const answering =
        Object.keys(errors.fieldErrors).length === 0 && claimed !== undefined
          ? {
              formErrors: [],
              fieldErrors: { [claimed.fieldName]: [claimed.sentence] },
            }
          : errors;
      const objectId = refusedObjectId.current;
      refusedObjectId.current = undefined;
      // The refusal of the field that takes focus. One about the wording in
      // another language is shown in that language first, as a row of the
      // list of problems is (`useGoToProblem`).
      const first = firstErrorFieldName(answering, formRef.current, fieldScope);
      const refusal =
        first === undefined ? undefined : answering.fieldErrors[first]?.[0];
      goToProblem(refusal, () => {
        focusFirstError(answering, formRef.current, fieldScope);
        // A refusal about one row of a list goes to that row. Where the row
        // is not on screen, focus stays where the refusal left it.
        const row =
          objectId === undefined
            ? undefined
            : findProtocolObjectRow(formRef.current, objectId);
        if (row !== undefined) focusProtocolObjectRow(row);
      });
    },
  });

  // A refused structural write, and the draft a refused save discarded, are
  // reported beside whatever the last submit had to say: they are the same
  // kind of news about the same form.
  const reportedExtra = useMemo(
    () =>
      [refusedWrite, lostMessage].filter(
        (message): message is string => message !== undefined,
      ),
    [lostMessage, refusedWrite],
  );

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
            recheck,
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
      recheck,
      reportRefusedWrite,
      saved,
      storeApi,
    ],
  );

  if (context === null || sections === undefined || history === undefined) {
    return null;
  }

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
              check,
              elsewhere,
              history,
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
                  <Alert variant="info">
                    {holder === undefined
                      ? intl.formatMessage(messages.heldByNobodyNamed)
                      : intl.formatMessage(messages.heldBy, {
                          holder: Redacted.value(holder.displayName),
                        })}
                  </Alert>
                )}
                <SaveRefusal
                  key="form-errors"
                  errors={formErrors}
                  extra={reportedExtra}
                />
                <TextDefinitionsRegistration />
                {/*
                  Said once by the form rather than by every control: being
                  unable to write is a property of the edit, not of any one
                  field, so no section has to remember to pass it down.
                */}
                <StageTextOwner>
                  <FieldsDisabled disabled={readOnly}>
                    {children}
                  </FieldsDisabled>
                </StageTextOwner>
              </LayoutGroup>
            </form>
            {actions?.({
              formId,
              readOnly,
              access: slotAccess,
              sections,
              problems,
              check,
              elsewhere,
              history,
            })}
          </div>
        </div>
      </div>
    </StageEditorFormContext>
  );
}

/**
 * Whether an error is the sentence that introduces the problems a save would
 * cause elsewhere (`refusedSave`), rather than a problem itself.
 */
function isElsewhereLead(error: string): boolean {
  const count = messageErrorValues(error)?.count;
  return (
    typeof count === 'number' &&
    error === createMessageError(messages.elsewhereLead, { count })
  );
}

/**
 * What the last submit had to say, above the fields: the form's own errors,
 * then a refused structural write and a discarded draft.
 *
 * Each item in a list is a problem. The sentence that introduces the problems
 * elsewhere is not one, so it is drawn as a sentence above the list of those
 * problems rather than as an item of it. The problems inside the stage, which
 * come before it, keep a list of their own.
 */
function SaveRefusal({
  errors,
  extra,
}: Readonly<{
  errors: readonly string[] | null | undefined;
  extra: readonly string[];
}>) {
  const intl = useAppIntl();
  const said = errors ?? [];
  const leadAt = said.findIndex(isElsewhereLead);
  if (leadAt === -1) {
    const all = [...said, ...extra];
    return all.length === 0 ? null : <FormErrorsList errors={all} />;
  }
  const read = (error: string) => formatMessageError(error, intl) ?? error;
  const inside = [...said.slice(0, leadAt), ...extra].map(read);
  const lead = said[leadAt];
  const elsewhere = said.slice(leadAt + 1).map(read);
  return (
    <Alert variant="destructive">
      {inside.length === 1 && <Paragraph>{inside[0]}</Paragraph>}
      {inside.length > 1 && (
        <UnorderedList>
          {inside.map((error, index) => (
            <li key={index}>{error}</li>
          ))}
        </UnorderedList>
      )}
      {lead !== undefined && <Paragraph>{read(lead)}</Paragraph>}
      <UnorderedList>
        {elsewhere.map((error, index) => (
          <li key={index}>{error}</li>
        ))}
      </UnorderedList>
    </Alert>
  );
}

/**
 * Makes the stage the owner of every text editor in it: the conditions and
 * the uses of functions that a text declares are kept on the stage.
 */
function StageTextOwner({ children }: Readonly<{ children: ReactNode }>) {
  const owner = useStageTextOwner();
  return <EditorOwnerContext value={owner}>{children}</EditorOwnerContext>;
}

/**
 * Puts the conditions that the stage's text tests, and the uses of functions
 * that it shows or that its conditions compare, among what a save writes,
 * whichever sections the stage has: a text field anywhere in it may add one.
 */
function TextDefinitionsRegistration() {
  const conditions = useConditionsRegistration();
  const functions = useFunctionsRegistration();
  return (
    <>
      <div hidden {...conditions} />
      <div hidden {...functions} />
    </>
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
 * these are handed to `useForm` as `formErrors` and rendered by `SaveRefusal`,
 * which decodes them where they are read, so a refusal already on screen
 * follows a change of language. The sentence inside is encoded too — or is a
 * plain one the protocol schema wrote about a named thing, which the same
 * route passes through untouched.
 */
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
 * What a save that reached nothing is called on screen, and what a read-only
 * editor says about who has the stage.
 *
 * The refusals are encoded rather than formatted, because neither is rendered
 * where it is decided: they are handed to the form as `formErrors`, held there
 * until something replaces them, and rendered by `SaveRefusal`, which decodes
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
      'Shown above a stage editor’s fields, once for each thing the protocol refused about the stage, when the save was not attempted. sectionTitle is the name of the section of the stage editor that contains the setting with the problem; problem is a whole sentence saying what is wrong with it, already in the reader’s language. Both are given, so this is only the punctuation that joins them.',
  },
  elsewhereLead: {
    id: 'protocolBuilder.shell.elsewhereLead',
    defaultMessage:
      '{count, plural, one {Your changes to this stage would cause the following problem in another part of the protocol, so the stage was not saved.} other {Your changes to this stage would cause the following problems in other parts of the protocol, so the stage was not saved.}}',
    description:
      'Shown above a stage editor’s fields when the save was not attempted because the unsaved changes to the stage would cause problems outside it. It comes just before those problems, which are listed one per item, each after the name of the part of the protocol that it is in. count is how many there are. A stage is one step of an interview.',
  },
  elsewhereProblem: {
    id: 'protocolBuilder.shell.elsewhereProblem',
    defaultMessage: '{place} — {problem}',
    description:
      'Shown above a stage editor’s fields, once for each problem that the unsaved changes to the stage would cause outside it, after the sentence that introduces them. place names where the problem is, already in the reader’s language, and is written to start a line: for example “Stage 12: Categorical Bin”, “Family member in the codebook” or “The order of the stages”. problem is a whole sentence saying what is wrong there, already in the reader’s language. Both are given, so this is only the punctuation that joins them. A dash is used rather than a colon because place can contain a colon.',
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

/**
 * What the outline is given of a result: every problem inside the stage, each
 * anchored where the check found it. A problem about the stage as a whole is
 * anchored at nothing, so no section claims it and it is listed beside the
 * sections (`getUnattributedSnapshot`).
 */
function stageIssuesOf(result: StageCheckResult): SectionValidationIssue[] {
  return [
    ...result.stage,
    ...result.whole.map((message) => ({
      path: [],
      code: 'custom',
      message,
      absent: false,
    })),
  ];
}

/**
 * The form's own account of a save the check refused: each section's problems
 * named by that section, the rules about the stage as a whole, and the
 * problems the save would cause elsewhere, named by where they are. The
 * unattributed ones are deliberately not here; they are what a host's own
 * issue surfacing is for. The generic refusal only where the editor has
 * nothing more precise to say — every anchored problem claimed by a field
 * that is already stating it beside itself, which is two accounts of one
 * fault.
 *
 * A shared word, and a field whose own rule failed, answer for themselves
 * beside their field, which takes focus as a refused field does.
 */
function refusedSave(
  result: StageCheckResult,
  sections: readonly StageSection[],
): Readonly<{
  success: false;
  formErrors: string[];
  fieldErrors: Record<string, string[]>;
}> {
  if (result.status === 'unchecked') {
    return {
      success: false,
      formErrors: [result.uncheckedReason ?? UNCHECKED_MESSAGE],
      fieldErrors: {},
    };
  }
  const said = [
    ...sectionProblems(sections),
    ...result.whole,
    // The place names are written to start a line, so they are not put in
    // the middle of the sentence that says the changes cause these problems.
    ...(result.elsewhere.length === 0
      ? []
      : [
          createMessageError(messages.elsewhereLead, {
            count: result.elsewhere.length,
          }),
        ]),
    ...result.elsewhere.map(({ placeName, problem }) =>
      createMessageError(messages.elsewhereProblem, {
        place: { messageError: placeName },
        problem: { messageError: problem },
      }),
    ),
  ];
  const fieldErrors: Record<string, string[]> = Object.fromEntries(
    Object.entries(result.fields).map(([name, problems]) => [
      name,
      [...problems],
    ]),
  );
  for (const { path, message } of result.stage) {
    const [root, group, key] = path;
    if (root !== SHARED_WORDING_PATH || path.length !== 3) continue;
    const name = sharedWordingFieldName(String(group), String(key));
    fieldErrors[name] = [...(fieldErrors[name] ?? []), message];
  }
  return {
    success: false,
    formErrors: said.length > 0 ? said : [INVALID_STAGE_MESSAGE],
    fieldErrors,
  };
}

/**
 * Tells one stored reading of the protocol from another, for the key of a
 * check: every reading is a new object, kept for as long as it is current.
 */
const READING_IDS = new WeakMap<object, number>();
let nextReadingId = 0;
function readingId(sections: object): number {
  const known = READING_IDS.get(sections);
  if (known !== undefined) return known;
  nextReadingId += 1;
  READING_IDS.set(sections, nextReadingId);
  return nextReadingId;
}
