import { useQueryClient } from '@tanstack/react-query';
import { Redacted } from 'effect';
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { formMessages } from '@codaco/fresco-ui/form/hooks/useForm';
import type {
  Presence,
  ReadOnlyReason,
} from '@codaco/protocol-builder-core/contract/schemas';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  isCodebookSectionId,
  sectionId as toSectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import type {
  InterfaceTextUpdate,
  StageType,
} from '@codaco/protocol-validation';

import { codebookRefusalMessage } from './codebook/compoundFailureCopy.ts';
import { blockedHolders } from './codebook/writes.ts';
import { readOnlyRefusal } from './form/readOnlyRefusal.ts';
import type { EditorAccess } from './host/editorHost.ts';
import { newStageFields } from './interfaces/templates.ts';
import { useProtocolLocalization } from './localization/ProtocolLocalization.tsx';
import {
  useResourceClient,
  useStagedResources,
  type ResourceClient,
  type StagedResources,
} from './resources/client.tsx';
import {
  createStageIdentity,
  stageDocument,
  stageDraftFromDocument,
  stageFieldsForEditing,
  type StageCreation,
  type StageFormDraft,
  type StageIdentity,
} from './stageDocument.ts';
import { attempt, type Refusal } from './state/attempt.ts';
import { useProtocolBuilderContext } from './state/context.ts';
import {
  nonEmpty,
  useSectionMutation,
  type ResourcePromotion,
  type SectionAccess,
  type SubmitResult,
} from './state/hooks.ts';
import { useKeptRequestId } from './state/requestKey.ts';
import { NOTHING_STAGED, type StagedCodebook } from './state/stagedCodebook.ts';
import {
  readSavedCodebook,
  codebookPayload,
  retirePayload,
  savedResourceReferences,
  stageAskHash,
  withStagedCodebook,
  type CodebookSave,
} from './state/stagedCodebookSave.ts';

/**
 * Which stage an editor is open on: one the protocol already holds — named by
 * its section, or by the stage's own id — or one it does not hold yet.
 */
export type StageEditTarget =
  | ExistingStageTarget
  | Readonly<{
      stageType: StageType;
      /** Where the stage lands in the stage order, counting from zero. */
      position: number;
      /** Fields on top of the interface's own template. */
      fields?: StageFormDraft;
    }>;

const EDITING: EditorAccess = { state: 'editing' };

const reasonOf = (access: EditorAccess) =>
  access.state === 'readOnly' ? access.reason : undefined;

type ExistingStageTarget =
  | Readonly<{ sectionId: ProtocolSectionId }>
  | Readonly<{ stageId: string }>;

/** The section an existing stage's target names, however the host named it. */
export const existingStageSectionId = (
  target: ExistingStageTarget,
): ProtocolSectionId =>
  'sectionId' in target
    ? target.sectionId
    : toSectionId({ kind: 'stage', stageId: target.stageId });

export type StageSaveOutcome =
  | Readonly<{ status: 'saved'; sectionId: ProtocolSectionId }>
  /** The stage is somebody else's now; this draft is gone and cannot be retried. */
  | Readonly<{ status: 'lost'; message: string }>
  /**
   * The host answered, and wrote nothing; the draft stays to be saved again.
   * `objectId` names the object in the stage the refusal is about, where the
   * host could say.
   */
  | Readonly<{ status: 'refused'; message: string; objectId?: string }>
  /**
   * No answer came, so the stage may or may not have been saved. Saving the
   * same draft again is how to find out: the host answers that request with
   * what the first one wrote, if it wrote anything (see `attempt`'s
   * `answered`).
   */
  | Readonly<{ status: 'unanswered'; message: string }>;

export type StageEdit = Readonly<{
  formId: string;
  /** Section-owned identity; absent until the host has handed the stage over. */
  identity: StageIdentity | undefined;
  creation: StageCreation | undefined;
  committedFields: StageFormDraft | undefined;
  /**
   * Whether this editor may write yet.
   *
   * Four states rather than two, because "not editable" covers a stage
   * somebody else holds, one whose acquire has not been answered, and one the
   * protocol would not open at all: they read differently — only the first has
   * a holder to name, and only the last is worth saying rather than waiting
   * out — and a form that let the researcher type before the host had granted
   * the lock would be a draft the first save loses.
   */
  access: SectionAccess;
  /** Who is editing this stage, when it is somebody else. */
  holder: Presence | undefined;
  /** Why the host opened this stage read-only, when it said. */
  readOnlyReason: ReadOnlyReason | undefined;
  /**
   * The host lets nothing in the protocol be changed, so the reason says
   * nothing about who has this stage open.
   */
  isProtocolReadOnly: boolean;
  /** See `StageEditProps`. */
  hostSaysReadOnly: boolean;
  /** The stage was open, and the protocol no longer contains it. */
  isRemoved: boolean;
  /**
   * Saves the stage, with the shared words it brings into use (see
   * `pendingSharedWording`) and the codebook changes made while it was open
   * (see `StagedCodebookStore`) written in the same change.
   */
  save(
    fields: StageFormDraft,
    interfaceText?: readonly InterfaceTextUpdate[],
    codebook?: StagedCodebook,
  ): Promise<StageSaveOutcome>;
}>;

const StageEditContext = createContext<StageEdit | null>(null);

export function useStageEdit(): StageEdit {
  const edit = useContext(StageEditContext);
  if (edit === null) {
    throw new Error('a stage editor was rendered outside an open stage edit');
  }
  return edit;
}

export type StageEditProps = Readonly<{
  target: StageEditTarget;
  /** The DOM id of the stage form, when the host wants to name it. */
  formId?: string;
  onSaved?: (sectionId: ProtocolSectionId) => void;
  /**
   * The host itself says beside the editor why the stage can only be read, so
   * the editor does not say it too.
   */
  hostSaysReadOnly?: boolean;
  children: ReactNode;
}>;

/**
 * Opens one stage for editing, and holds it open for whatever is inside.
 *
 * Editing an existing stage takes its lock and keeps it until this unmounts,
 * which is also when whatever the edit staged is discarded; creating one takes
 * no lock at all, because the host mints the section and serialises the call.
 * Two components rather than one branch inside a hook, so that changing which
 * of the two a host asked for remounts the edit rather than reordering its
 * hooks.
 */
export function StageEditSession({
  target,
  formId,
  onSaved,
  hostSaysReadOnly = false,
  children,
}: StageEditProps) {
  return 'stageType' in target ? (
    <CreatingStage
      target={target}
      formId={formId}
      onSaved={onSaved}
      hostSaysReadOnly={hostSaysReadOnly}
    >
      {children}
    </CreatingStage>
  ) : (
    <EditingStage
      sectionId={existingStageSectionId(target)}
      formId={formId}
      onSaved={onSaved}
      hostSaysReadOnly={hostSaysReadOnly}
    >
      {children}
    </EditingStage>
  );
}

function useFormId(requested: string | undefined): string {
  const generated = useId();
  return requested ?? `protocol-builder-${generated}`;
}

/**
 * A stage the protocol already holds.
 *
 * The lock is what makes the form the document's only copy: nobody else can
 * change the section while it is held, so nothing in the editor re-reads it at
 * write time and the submit hands the whole thing back.
 */
function EditingStage({
  sectionId,
  formId: requestedFormId,
  onSaved,
  hostSaysReadOnly,
  children,
}: Readonly<{
  sectionId: ProtocolSectionId;
  formId?: string;
  onSaved?: (sectionId: ProtocolSectionId) => void;
  hostSaysReadOnly: boolean;
  children: ReactNode;
}>) {
  const formId = useFormId(requestedFormId);
  const {
    adapter,
    protocolId,
    access: hostAccess = EDITING,
  } = useProtocolBuilderContext();
  const section = useSectionMutation(sectionId);
  const staged = useStagedResources();
  const resourceClient = useResourceClient();
  const localization = useProtocolLocalization();
  const { submit } = section;

  // Another person can remove a stage that is open. The form can then contain
  // work that is nowhere else, so a stage that was once open stays on screen,
  // as it was last read, and can only be read.
  const [lastOpen, setLastOpen] = useState<SectionDoc | undefined>(undefined);
  const isOpen = section.access === 'editing' || section.access === 'readOnly';
  if (
    isOpen &&
    section.document !== undefined &&
    section.document !== lastOpen
  ) {
    setLastOpen(section.document);
  }
  const shown = section.document ?? lastOpen;
  const isLost =
    lastOpen !== undefined &&
    (section.document === undefined || section.access === 'unavailable');
  const heldAccess =
    section.access === 'editing' ? hostAccess.state : section.access;
  const access = isLost ? 'readOnly' : heldAccess;
  const holder = isLost ? undefined : section.holder;
  const readOnlyReason = isLost
    ? undefined
    : (reasonOf(hostAccess) ?? section.reason);
  const isProtocolReadOnly = hostAccess.state === 'readOnly';
  const opened = useMemo(
    () => (shown === undefined ? undefined : stageDraftFromDocument(shown)),
    [shown],
  );
  const identity = opened?.identity;
  // The form opens on these once and keeps them. It holds Network Canvas's
  // wording for the settings the stage does not word itself, which is written
  // in the protocol's languages, so it waits for the settings that declare
  // them, as a new stage does.
  const committedFields = useMemo(
    () =>
      opened === undefined || localization === undefined
        ? undefined
        : Object.freeze(
            stageFieldsForEditing(
              opened.identity.type,
              opened.fields,
              localization,
            ),
          ),
    [localization, opened],
  );

  const save = useCallback(
    async (
      fields: StageFormDraft,
      interfaceText?: readonly InterfaceTextUpdate[],
      codebook?: StagedCodebook,
    ): Promise<StageSaveOutcome> => {
      if (identity === undefined) {
        return { status: 'refused', message: NOT_READY_MESSAGE };
      }
      const outcome = await withStagedCodebook(
        adapter,
        protocolId,
        codebook ?? NOTHING_STAGED,
        async (changes): Promise<StageSaveOutcome> => {
          const document = stageDocument(identity, fields);
          // Carried by the submit rather than committed before it: the
          // section and the bytes it names are one revision, so a refused
          // save leaves the files staged for the next attempt instead of
          // committing them for a stage nobody saved.
          const promotion = staged.promotion(
            savedResourceReferences(document, changes),
          );
          const result = await submit(
            document,
            promotion,
            interfaceText,
            changes,
          );
          if (result.status === 'written') {
            await settleStagedResources(staged, resourceClient, promotion);
            onSaved?.(sectionId);
            return { status: 'saved', sectionId };
          }
          return refusalFromHost(result);
        },
      );
      return 'refusal' in outcome
        ? {
            status: 'refused',
            message: codebookRefusalMessage(outcome.refusal),
          }
        : outcome;
    },
    [
      adapter,
      identity,
      onSaved,
      protocolId,
      resourceClient,
      sectionId,
      staged,
      submit,
    ],
  );

  const edit = useMemo<StageEdit>(
    () => ({
      formId,
      identity,
      creation: undefined,
      committedFields,
      access,
      holder,
      readOnlyReason,
      isProtocolReadOnly,
      hostSaysReadOnly,
      isRemoved: isLost,
      save,
    }),
    [
      access,
      committedFields,
      formId,
      holder,
      hostSaysReadOnly,
      identity,
      isLost,
      isProtocolReadOnly,
      readOnlyReason,
      save,
    ],
  );

  return <StageEditContext value={edit}>{children}</StageEditContext>;
}

/**
 * A stage the protocol does not hold yet.
 *
 * No lock: `create` is atomic in the host, which mints the section id and
 * registers the stage's place in the stage order in the same revision.
 */
function CreatingStage({
  target,
  formId: requestedFormId,
  onSaved,
  hostSaysReadOnly,
  children,
}: Readonly<{
  target: Readonly<{
    stageType: StageType;
    position: number;
    fields?: StageFormDraft;
  }>;
  formId?: string;
  onSaved?: (sectionId: ProtocolSectionId) => void;
  hostSaysReadOnly: boolean;
  children: ReactNode;
}>) {
  const formId = useFormId(requestedFormId);
  const {
    adapter,
    protocolId,
    access: hostAccess = EDITING,
  } = useProtocolBuilderContext();
  const staged = useStagedResources();
  const resourceClient = useResourceClient();
  const queryClient = useQueryClient();
  const addKey = useKeptRequestId();
  const { stageType, position } = target;
  const extraFields = target.fields;

  // Settled once, so a create edits one stage under one id from its first
  // keystroke even though the host mints the id it finally lands under.
  const identity = useMemo(() => createStageIdentity(stageType), [stageType]);
  // The form opens on these once and keeps them, and the wording a new stage
  // starts with is written in the protocol's languages, so it waits for the
  // settings that declare them, as an existing stage waits for its section.
  const localization = useProtocolLocalization();
  const committedFields = useMemo(
    () =>
      localization === undefined
        ? undefined
        : Object.freeze({
            ...newStageFields(stageType, localization),
            ...extraFields,
          }),
    [extraFields, localization, stageType],
  );
  const creation = useMemo(() => ({ position }), [position]);

  const addStage = useCallback(
    async (
      fields: StageFormDraft,
      interfaceText: readonly InterfaceTextUpdate[] | undefined,
      codebook: CodebookSave,
    ): Promise<StageSaveOutcome> => {
      // Carried by the create for the reason a submit cannot cover: a stage
      // being added can hold a file the researcher imported while composing
      // it, and there is no earlier revision of that stage to have promoted it
      // with. The section, its place in the stage order and the manifest
      // entries are one revision.
      const document = stageDocument(identity, fields);
      const promotion = staged.promotion(
        savedResourceReferences(document, codebook),
      );
      // One id for this attempt to add the stage, so a transport that
      // re-sends the request after a lost answer — or a researcher pressing
      // Save again because they were told the add failed — is told which
      // section the first attempt made rather than adding a second copy of
      // the stage the client would never learn about. Asked for by the
      // document, so an add the host REFUSED, which the researcher fixes and
      // asks for again, is a different intent and gets an id of its own.
      //
      // The shared words the stage brings in and the codebook changes made
      // with it are part of the ask, as they are written in the same revision.
      const words =
        interfaceText === undefined || interfaceText.length === 0
          ? undefined
          : nonEmpty(interfaceText);
      const changes = codebookPayload(codebook);
      const retire = retirePayload(codebook);
      const requestId = addKey.forAsk(
        stageAskHash(document, words, codebook?.staged),
      );
      const created = await attempt(adapter, 'Create', {
        protocolId,
        requestId,
        kind: 'stage',
        document: Redacted.make(document),
        position,
        ...(promotion === undefined ? {} : { promote: promotion }),
        ...(words === undefined ? {} : { interfaceText: words }),
        ...(changes === undefined ? {} : { codebook: changes }),
        ...(retire === undefined ? {} : { retire }),
      });
      if (created.answered) addKey.settled(requestId);
      if (!created.isSuccess) {
        return created.answered
          ? refusedAdd(created.refusal)
          : { status: 'unanswered', message: ADD_FAILED_MESSAGE };
      }
      const { data } = created;
      await readSavedCodebook(queryClient, adapter, protocolId, codebook);
      await settleStagedResources(staged, resourceClient, promotion);
      onSaved?.(data.sectionId);
      return { status: 'saved', sectionId: data.sectionId };
    },
    [
      addKey,
      adapter,
      identity,
      onSaved,
      position,
      protocolId,
      queryClient,
      resourceClient,
      staged,
    ],
  );

  const save = useCallback(
    async (
      fields: StageFormDraft,
      interfaceText?: readonly InterfaceTextUpdate[],
      codebook?: StagedCodebook,
    ): Promise<StageSaveOutcome> => {
      const outcome = await withStagedCodebook(
        adapter,
        protocolId,
        codebook ?? NOTHING_STAGED,
        (changes) => addStage(fields, interfaceText, changes),
      );
      return 'refusal' in outcome
        ? {
            status: 'refused',
            message: codebookRefusalMessage(outcome.refusal),
          }
        : outcome;
    },
    [addStage, adapter, protocolId],
  );

  const edit = useMemo<StageEdit>(
    () => ({
      formId,
      identity,
      creation,
      committedFields,
      // No lock to wait for: the host mints the section and serialises the
      // call, so a stage being added is editable from its first keystroke
      // unless the host says otherwise.
      access: hostAccess.state,
      holder: undefined,
      readOnlyReason: reasonOf(hostAccess),
      isProtocolReadOnly: hostAccess.state === 'readOnly',
      hostSaysReadOnly,
      isRemoved: false,
      save,
    }),
    [
      committedFields,
      creation,
      formId,
      hostAccess,
      hostSaysReadOnly,
      identity,
      save,
    ],
  );

  return <StageEditContext value={edit}>{children}</StageEditContext>;
}

/**
 * Settles what the edit staged once a save carrying `promotion` was written.
 *
 * A staged resource the promotion left out is one nothing the save wrote
 * names, such as the image of a custom shape that was deleted again, so it is
 * discarded rather than kept for a later save to commit. This runs only once
 * the save is written: a refused save leaves the edit as it was, so the same
 * draft can be saved again. A discard that fails leaves the resource staged,
 * and the edit discards it when it closes.
 */
async function settleStagedResources(
  staged: StagedResources,
  client: ResourceClient,
  promotion: ResourcePromotion | undefined,
): Promise<void> {
  staged.promoted(promotion);
  const promoted = new Set(promotion?.resourceIds);
  await Promise.all(
    staged.staged
      .filter(({ id }) => !promoted.has(id))
      .map(({ id }) => client.discardStaged(id)),
  );
}

/**
 * What a refused submit does to the draft on screen.
 *
 * A lost lock and a document the section cannot hold are both the end of this
 * draft: the editor may not write, or what it wrote is not a stage. A refused
 * promotion and a section somebody else is holding are not — the submit wrote
 * nothing at all, and saving again once they are finished is a thing that can
 * work — so the draft stays where the researcher left it. So does a codebook
 * section the stage carried that the protocol could not hold: the stage's own
 * changes laid over a collaborator's (two attributes of one name), which the
 * researcher can put right in the draft. A submit nobody answered leaves it
 * too, to be saved again as it was.
 */
function refusalFromHost(
  result: Exclude<SubmitResult, Readonly<{ status: 'written' }>>,
): StageSaveOutcome {
  switch (result.status) {
    case 'promotionFailed':
      return { status: 'refused', message: PROMOTION_FAILED_MESSAGE };
    case 'sectionsLocked':
      return {
        status: 'refused',
        message: blockedMessage(blockedHolders(result.blocked)),
      };
    case 'notLockHolder':
      return { status: 'lost', message: LOCK_LOST_MESSAGE };
    case 'invalidShape':
      return isCodebookSectionId(result.sectionId)
        ? { status: 'refused', message: CODEBOOK_CLASH_MESSAGE }
        : { status: 'lost', message: INVALID_SHAPE_MESSAGE };
    case 'unanswered':
      return { status: 'unanswered', message: SAVE_UNANSWERED_MESSAGE };
  }
  // Every result is placed above: a new one does not type-check here.
  return result satisfies never;
}

/**
 * What an add the host answered with a refusal does to the draft: nothing.
 * Every one of these left the protocol exactly as it was, so the draft stays,
 * and adding it again once the reason has passed is what the researcher will
 * do next. `undefined` is a caller the host's session check turned away.
 */
function refusedAdd(refusal: Refusal<'Create'> | undefined): StageSaveOutcome {
  if (refusal === undefined) {
    return { status: 'refused', message: ADD_FAILED_MESSAGE };
  }
  switch (refusal._tag) {
    case 'PromotionFailed':
      return { status: 'refused', message: PROMOTION_FAILED_MESSAGE };
    case 'SectionsLocked':
      return {
        status: 'refused',
        message: blockedMessage(blockedHolders(refusal.blocked)),
      };
    case 'InvalidShape': {
      if (isCodebookSectionId(refusal.sectionId)) {
        return { status: 'refused', message: CODEBOOK_CLASH_MESSAGE };
      }
      const objectId = refusal.issues.find(
        (issue) => issue.objectId !== undefined,
      )?.objectId;
      return {
        status: 'refused',
        message: ADD_INVALID_SHAPE_MESSAGE,
        ...(objectId === undefined ? {} : { objectId }),
      };
    }
    case 'ProtocolNotFound':
    case 'SectionNotFound':
    case 'SectionExists':
      return { status: 'refused', message: ADD_FAILED_MESSAGE };
  }
  // Every refusal is placed above: a new one does not type-check here.
  return refusal satisfies never;
}

/**
 * A save the protocol would not take because somebody else is holding a
 * section it writes: not this stage — the editor holds that — but the stage
 * order a new stage is registered in, or the list of files a promotion adds
 * to.
 *
 * The holders are named the way a refused codebook change names them, because
 * it is the same fact about the same protocol; what differs is that nothing
 * here is lost, so the sentence says the draft is still on screen.
 */
function blockedMessage(holders: readonly string[]): string {
  const [holder, ...rest] = holders;
  if (holder === undefined) {
    return createMessageError(messages.blockedBySomeoneUnnamed);
  }
  return rest.length === 0
    ? createMessageError(messages.blockedBy, { holder })
    : createMessageError(messages.blockedBySeveral, {
        holders: { list: [holder, ...rest] },
      });
}

const messages = defineMessages({
  notReady: {
    id: 'protocolBuilder.stageEdit.notReady',
    defaultMessage:
      'This stage is still opening, so there was nothing to save. Wait a moment and try again.',
    description:
      'Refusal shown when a save is asked for before the stage has finished opening. A stage is one step of an interview.',
  },
  removed: {
    id: 'protocolBuilder.stageEdit.removed',
    defaultMessage:
      'This stage is read-only, so your change was not made. The protocol no longer contains this stage.',
    description:
      'Shown when something the researcher did would have changed a stage that another person has removed from the protocol while it was open. A stage is one step of an interview.',
  },
  lockLost: {
    id: 'protocolBuilder.stageEdit.lockLost',
    defaultMessage:
      'Somebody else is editing this stage now, so nothing was saved and your unsaved changes have been discarded. Reopen the stage to see their version.',
    description:
      'Shown above a stage editor’s fields when the researcher no longer holds the right to edit this stage and their save was refused because of it. Their unsaved work is gone. A stage is one step of an interview.',
  },
  invalidShape: {
    id: 'protocolBuilder.stageEdit.invalidShape',
    defaultMessage:
      'This stage is not something the protocol can hold, so nothing was saved and your unsaved changes have been discarded.',
    description:
      'Shown above a stage editor’s fields when the host refused to save changes to an existing stage because the stage was the wrong shape. The editor then reloads the stage as the protocol holds it, so the researcher’s unsaved work is gone. A stage is one step of an interview.',
  },
  addInvalidShape: {
    id: 'protocolBuilder.stageEdit.addInvalidShape',
    defaultMessage:
      'This stage could not be added because part of it is not valid. Your changes are still here. Correct the problem, then try adding the stage again.',
    description:
      'Shown above the editor of a new stage when the host refused to add it because part of the stage was the wrong shape. Nothing was added, and the researcher’s unsaved work is still on screen. Where the host named the list item at fault, focus moves to it. A stage is one step of an interview.',
  },
  codebookClash: {
    id: 'protocolBuilder.stageEdit.codebookClash',
    defaultMessage:
      'A change you made to the codebook while editing this stage no longer fits the protocol, so nothing was saved. Somebody else may have changed the same type while you were working. Your changes are still here: check the types and attributes you changed, then save again.',
    description:
      'Shown above a stage editor’s fields when the save was refused because a codebook change made in this stage editor (a node, edge or ego type, or one of its attributes) clashes with the protocol as it now stands, for example two attributes of one type with the same name. Nothing was lost. A stage is one step of an interview; the codebook lists the types and attributes an interview collects.',
  },
  promotionFailed: {
    id: 'protocolBuilder.stageEdit.promotionFailed',
    defaultMessage:
      'The files you imported could not be saved with this stage, so nothing was saved and your changes are still here. Try saving again.',
    description:
      'Shown above a stage editor’s fields when the host would not take the files imported during this edit, so neither they nor the stage were saved. The researcher’s unsaved work is still on screen. A stage is one step of an interview.',
  },
  blockedBySomeoneUnnamed: {
    id: 'protocolBuilder.stageEdit.blockedBySomeoneUnnamed',
    defaultMessage:
      'Another part of the protocol that this save needs is being edited, so nothing was saved and your changes are still here. Try saving again in a moment.',
    description:
      'Shown above a stage editor’s fields when the save was refused because somebody the host would not name is editing another part of the protocol the save has to write. The researcher’s unsaved work is still on screen. A stage is one step of an interview.',
  },
  blockedBy: {
    id: 'protocolBuilder.stageEdit.blockedBy',
    defaultMessage:
      '{holder} is editing another part of the protocol that this save needs, so nothing was saved and your changes are still here. Try saving again in a moment.',
    description:
      'Shown above a stage editor’s fields when the save was refused because a named collaborator is editing another part of the protocol the save has to write. holder is that person’s display name, which the host supplies. The researcher’s unsaved work is still on screen. A stage is one step of an interview.',
  },
  blockedBySeveral: {
    id: 'protocolBuilder.stageEdit.blockedBySeveral',
    defaultMessage:
      '{holders} are editing other parts of the protocol that this save needs, so nothing was saved and your changes are still here. Try saving again in a moment.',
    description:
      'Shown above a stage editor’s fields when the save was refused because several named collaborators are between them editing the other parts of the protocol the save has to write. holders is their display names, which the host supplies, joined as a list. The researcher’s unsaved work is still on screen. A stage is one step of an interview.',
  },
  addFailed: {
    id: 'protocolBuilder.stageEdit.addFailed',
    defaultMessage:
      'This stage could not be added. Wait a moment and try again.',
    description:
      'Shown above a stage editor’s fields when adding a new stage failed for a reason that carried no explanation of its own. A stage is one step of an interview.',
  },
});

const NOT_READY_MESSAGE = createMessageError(messages.notReady);
const REMOVED_MESSAGE = createMessageError(messages.removed);

/**
 * What to say of a change to a stage that this editor may not write: that it is
 * still opening, or why it is read-only.
 */
export const writeRefusalOf = ({
  access,
  holder,
  readOnlyReason,
  isProtocolReadOnly,
  isRemoved,
}: Pick<
  StageEdit,
  'access' | 'holder' | 'readOnlyReason' | 'isProtocolReadOnly' | 'isRemoved'
>): string => {
  if (isRemoved) return REMOVED_MESSAGE;
  return access === 'pending' || access === 'unavailable'
    ? NOT_READY_MESSAGE
    : readOnlyRefusal(readOnlyReason, holder, isProtocolReadOnly);
};

const LOCK_LOST_MESSAGE = createMessageError(messages.lockLost);
const INVALID_SHAPE_MESSAGE = createMessageError(messages.invalidShape);
const ADD_INVALID_SHAPE_MESSAGE = createMessageError(messages.addInvalidShape);
const CODEBOOK_CLASH_MESSAGE = createMessageError(messages.codebookClash);

const ADD_FAILED_MESSAGE = createMessageError(messages.addFailed);
const PROMOTION_FAILED_MESSAGE = createMessageError(messages.promotionFailed);
// What the form says of a submit that threw, which is what this was before an
// unanswered save was told apart from a refused one.
const SAVE_UNANSWERED_MESSAGE = createMessageError(formMessages.submitFailed);
