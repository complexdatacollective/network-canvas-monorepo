import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import type { DialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { parseSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  EdgeColorSequence,
  NodeColorSequence,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import { StageEditorFormContext } from '../../form/stageEditorContext.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import type { RuleEntityTarget } from '../../rules/ruleCodebook.ts';
import { stageDocument } from '../../stageDocument.ts';
import type { ResourcePromotion } from '../../state/hooks.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useStagedCodebookStore } from '../../state/stagedCodebook.ts';
import {
  EDGE_TYPE_RULE_KEYS,
  type EdgeRulesCodebook,
  isDirectedDraft,
  rulesCodebookWith,
} from '../edgeTypeDraft.ts';
import {
  heldByDraft,
  pedigreeUsesEdgeType,
  stagesLeftWithUnworkableOneToManyTypes,
  stagesLeftWithoutWork,
  stagesUsingEdgeType,
  stagesWithDraft,
  type StageUsingEdgeType,
} from '../edgeTypeStages.ts';
import {
  type CodebookEntityDraft,
  documentWithEntityProperties,
  entityPropertiesAbsentFrom,
} from '../editing.ts';
import { useNewNodeLabelWording } from '../nodeLabelWording.ts';
import { useOpenedCodebookSectionDocument } from '../useCodebookVariableEdits.ts';
import {
  refusedWrite,
  useCodebookSectionWrite,
  useCreateCodebookEntity,
  useSetEdgeTypeDirection,
  type CodebookWriteOutcome,
} from '../writes.ts';
import CodebookEntityEditor, {
  type EdgeTypeEditing,
} from './CodebookEntityEditor.tsx';

/**
 * The button that opens the editor for a new type, written out per entity kind
 * because "the node type" and "the edge type" do not differ only in the noun in
 * every language. The dialog that it opens has a title of its own
 * (`dialogTitles`), because a dialog is read without the picker beside it.
 */
export const createEntityLabels = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeCreateLabel',
    defaultMessage: 'Create new',
    description:
      'Button that opens an editor for inventing a kind of network member. A node type is a kind of network member the study records, such as a person or a place.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeCreateLabel',
    defaultMessage: 'Create new edge type',
    description:
      'Button that opens an editor for inventing a kind of relationship. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * The button that opens the editor for an existing type. It never says the
 * type's name: the button is beside what shows which one it is, and a name
 * dropped into a frame is a sentence no translator saw whole. The dialog that
 * it opens has a title of its own (`dialogTitles`).
 */
export const editEntityLabels = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeEditLabel',
    defaultMessage: 'Edit',
    description:
      'Button that opens an editor for an existing kind of network member, so its name, colour, shape or icon can be changed.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeEditLabel',
    defaultMessage: 'Edit this edge type',
    description:
      'Button that opens an editor for an existing kind of relationship, so its name or colour can be changed.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/** What the editor's dialog is called, in full for each entity kind. */
const dialogTitles = defineMessages({
  createNode: {
    id: 'protocolBuilder.entityEditorDialog.nodeCreateTitle',
    defaultMessage: 'Create new node type',
    description:
      'Title of the dialog in which the researcher creates a node type. A node type is a kind of network member that the study records, such as a person or a place.',
  },
  createEdge: {
    id: 'protocolBuilder.entityEditorDialog.edgeCreateTitle',
    defaultMessage: 'Create new edge type',
    description:
      'Title of the dialog in which the researcher creates an edge type. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
  editNode: {
    id: 'protocolBuilder.entityEditorDialog.nodeEditTitle',
    defaultMessage: 'Edit this node type',
    description:
      'Title of the dialog in which the researcher edits an existing node type: its name, color, shape, icon and dynamic attributes. A node type is a kind of network member that the study records, such as a person or a place.',
  },
  editEdge: {
    id: 'protocolBuilder.entityEditorDialog.edgeEditTitle',
    defaultMessage: 'Edit this edge type',
    description:
      'Title of the dialog in which the researcher edits an existing edge type, for example its name and color. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
  editEgo: {
    id: 'protocolBuilder.entitySelect.egoEditLabel',
    defaultMessage: 'Edit the participant',
    description:
      'Title of the dialog in which the researcher edits the dynamic attributes that the codebook defines for the participant (the person being interviewed).',
  },
  editInterview: {
    id: 'protocolBuilder.entityEditorDialog.interviewEditTitle',
    defaultMessage: 'Edit the interview',
    description:
      'Title of the dialog in which the researcher edits the dynamic attributes that the codebook defines for the interview as a whole.',
  },
});

const dialogTitle = (
  entity: CodebookSubject['entity'],
  mode: 'create' | 'edit',
): MessageDescriptor => {
  if (entity === 'ego') return dialogTitles.editEgo;
  if (entity === 'interview') return dialogTitles.editInterview;
  if (entity === 'node') {
    return mode === 'create' ? dialogTitles.createNode : dialogTitles.editNode;
  }
  return mode === 'create' ? dialogTitles.createEdge : dialogTitles.editEdge;
};

/**
 * The draft a new type opens with.
 *
 * Seeded with the next colour of the palette, so a second type does not open
 * in the first one's colour, and a node with the shape and icon every
 * interface has always drawn one with, and with the starting Label, which
 * every node type has, in `labelWording` (`useNewNodeLabelWording`), with
 * the conditions and functions that it reads (`withDefaultNodeLabel`).
 */
const DEFAULT_NODE_ICON = 'add-a-person';

/** A stage named where a change to an edge type names the stages it affects. */
const nameStage = (stage: Readonly<{ label: string }>) => stage.label;

export function newEntityDraft(
  entity: RuleEntityTarget,
  existingTypes: number,
  labelWording: Readonly<Record<string, string>>,
): CodebookEntityDraft {
  if (entity === 'edge') {
    const palette = EdgeColorSequence;
    return {
      name: '',
      color: palette[existingTypes % palette.length] ?? palette[0],
    };
  }
  const palette = NodeColorSequence;
  return withDefaultNodeLabel(
    {
      name: '',
      color: palette[existingTypes % palette.length] ?? palette[0],
      shape: { default: 'circle' },
      icon: DEFAULT_NODE_ICON,
    },
    labelWording,
  );
}

/**
 * One opening of the entity editor.
 *
 * The key is what resets the editor's draft, and it is minted per opening
 * rather than per type: reopening the same type after backing out of it is a
 * new question, and an editor that kept the abandoned draft would answer the
 * old one. For a create, `typeId` is an id reserved so the editor has a
 * subject to be about; the id the type ends up with is the host's, read off
 * the write.
 */
export type CodebookEntityEditorSession = Readonly<
  (
    | {
        key: string;
        entity: RuleEntityTarget;
        typeId: string;
        mode: 'create' | 'edit';
      }
    | {
        key: string;
        /** The participant or the interview, which are only ever edited. */
        entity: 'ego' | 'interview';
        mode: 'edit';
      }
  ) & {
    /**
     * The definition to open the editor to: `'label'` for a node type's
     * Label, or the id of a dynamic attribute.
     */
    focus?: string;
  }
>;

export type CodebookEntityEditorDialogProps = Readonly<{
  session: DialogSession<CodebookEntityEditorSession>;
  /** Closes the dialog: turns the session's `open` off. */
  onClose(): void;
  /** Called once the dialog has finished animating out. */
  onExitComplete(): void;
  finalFocus?: DialogProps['finalFocus'];
  readOnly?: boolean;
  /**
   * Told the id the host gave a created type, while the dialog is still open.
   * The dialog closes once this settles.
   */
  onCreated?(typeId: string): void | Promise<void>;
  /**
   * Why the place a type is being created for cannot use it: the picker's
   * own `unavailableReason`. A created edge type with a reason is not saved,
   * and the refusal gives that reason.
   */
  unavailableReason?(
    typeId: string,
    codebook: EdgeRulesCodebook,
  ): string | undefined;
}>;

/**
 * The codebook's entity editor in its own dialog, writing through the host.
 *
 * A closed session is still rendered until `onExitComplete`: the exit
 * animation belongs to the dialog, and unmounting it on close takes the
 * animation away with it.
 */
export default function CodebookEntityEditorDialog(
  props: CodebookEntityEditorDialogProps,
) {
  return <EntityEditorDialog key={props.session.key} {...props} />;
}

function EntityEditorDialog({
  session,
  onClose,
  onExitComplete,
  finalFocus,
  readOnly = false,
  onCreated,
  unavailableReason,
}: CodebookEntityEditorDialogProps) {
  const intl = useAppIntl();
  const { codebook, orderedStages } = useProtocolContext();
  const labelWording = useNewNodeLabelWording();
  const createEntity = useCreateCodebookEntity();
  const writeSection = useCodebookSectionWrite();
  const setDirection = useSetEdgeTypeDirection();
  const partOfStageEdit = useStagedCodebookStore() !== undefined;
  const stageEdit = useContext(StageEditorFormContext);
  const { entity, mode } = session;
  const typeId = 'typeId' in session ? session.typeId : '';
  const subject: CodebookSubject = useMemo(
    () =>
      entity === 'ego' || entity === 'interview'
        ? { entity }
        : { entity, type: typeId },
    [entity, typeId],
  );

  // Undefined until the protocol has been read, so the editor never opens
  // the participant as empty and then deletes what it has on save.
  const editedDocument = useOpenedCodebookSectionDocument(
    mode === 'edit' ? subject : undefined,
  );
  // A node type may be stored without an icon, and the editor requires one:
  // the draft opens with the default so an unrelated change can be saved.
  const editedDraft = useMemo(
    () =>
      editedDocument !== undefined &&
      entity === 'node' &&
      editedDocument.icon === undefined
        ? { ...editedDocument, icon: DEFAULT_NODE_ICON }
        : editedDocument,
    [editedDocument, entity],
  );

  /*
    Every type name the protocol already carries, of BOTH kinds, minus the one
    being edited. Node and edge types share one namespace, so a type judged
    against its own kind alone could be given the other kind's name. Excluded
    by kind and id together, because nothing keeps the two maps' ids apart.
  */
  const existingEntityNames = useMemo(
    () =>
      [
        ...Object.entries(codebook.node ?? {}).map(
          ([id, definition]) => ['node', id, definition.name] as const,
        ),
        ...Object.entries(codebook.edge ?? {}).map(
          ([id, definition]) => ['edge', id, definition.name] as const,
        ),
      ].flatMap(([kind, id, name]) =>
        mode === 'edit' && kind === entity && id === typeId ? [] : [name],
      ),
    [codebook, entity, mode, typeId],
  );

  /*
    Inside a stage edit, the stage under edit is judged as the researcher has
    it now rather than as the protocol last stored it.
  */
  const stageUnderEdit = () =>
    stageEdit === null
      ? undefined
      : stageDocument(stageEdit.identity, stageEdit.liveDraft());
  const judgedStages = () => {
    const draft = stageUnderEdit();
    return stageEdit === null || draft === undefined
      ? orderedStages
      : stagesWithDraft(orderedStages, stageEdit.identity.id, draft);
  };
  const edgeType: EdgeTypeEditing | undefined = (() => {
    if (entity !== 'edge') return undefined;
    const nodeTypes = Object.entries(codebook.node ?? {}).map(
      ([id, definition]) => ({
        id,
        name: definition.name,
        appearance: definition,
      }),
    );
    const draft = stageUnderEdit();
    if (mode === 'create') {
      // A type made inside a Family Pedigree's edit is made for its
      // relationships, which only an undirected type can draw.
      return draft?.type === 'FamilyPedigree'
        ? { nodeTypes, stagesUsing: [], directionLocked: 'pedigree' }
        : { nodeTypes, stagesUsing: [] };
    }
    const stages = judgedStages();
    const stagesUsing = stagesUsingEdgeType(
      stages,
      codebook,
      typeId,
      nameStage,
    );
    const held =
      draft === undefined
        ? { pedigree: false, focalRoles: false }
        : heldByDraft(draft, typeId);
    const directionLocked =
      // Only a directed type can be refused: making it undirected is what a
      // pedigree drawing it needs.
      (pedigreeUsesEdgeType(stages, typeId) || held.pedigree) &&
      (editedDocument === undefined || !isDirectedDraft(editedDocument))
        ? 'pedigree'
        : partOfStageEdit &&
            (held.focalRoles || stageEditChangesOtherWork(stagesUsing))
          ? 'stageEdit'
          : undefined;
    return {
      nodeTypes,
      stagesUsing,
      ...(directionLocked === undefined ? {} : { directionLocked }),
    };
  })();

  /*
    A stage edit writes no other stage, so it cannot change the direction of
    a type another stage uses. Nor can it take the focal roles off the stage's
    own prompts: those are the prompts' editors' to change.
  */
  function stageEditChangesOtherWork(
    stagesUsing: readonly StageUsingEdgeType[],
  ): boolean {
    const underEdit = stageEdit?.identity.id;
    return stagesUsing.some(
      (stage) => stage.id !== underEdit || stage.losesFocalRoles,
    );
  }

  /*
    An edge type's change is judged against the stages before it is written:
    connections that leave a stage with no pair to connect are refused, naming
    the stages. A change of direction is the host's refactor, which rewrites
    the stages it changes and writes the rest of the type in the same change.
  */
  const writeEdgeType = async (
    document: SectionDoc,
    promote: ResourcePromotion | undefined,
  ): Promise<CodebookWriteOutcome> => {
    if (editedDocument !== undefined) {
      const withoutWork = stagesLeftWithoutWork(
        judgedStages(),
        codebook,
        typeId,
        { stored: editedDocument, document },
        nameStage,
      );
      if (withoutWork.length > 0) {
        return refusedWrite({
          kind: 'endpointRulesLeaveStageWithoutWork',
          stages: withoutWork,
        });
      }
      const unworkable = stagesLeftWithUnworkableOneToManyTypes(
        judgedStages(),
        codebook,
        typeId,
        { stored: editedDocument, document },
        nameStage,
      );
      if (unworkable.length > 0) {
        return refusedWrite({
          kind: 'endpointRulesLeaveOneToManyTypesUnworkable',
          stages: unworkable,
        });
      }
    }
    const directed = isDirectedDraft(document);
    if (
      editedDocument !== undefined &&
      directed !== isDirectedDraft(editedDocument) &&
      !partOfStageEdit
    ) {
      // An edge type carries no files, so there is nothing to promote.
      return setDirection({ edgeTypeId: typeId, directed, document });
    }
    return writeSection(
      subject,
      (authoritativeDocument) =>
        documentWithEntityProperties({
          subject,
          authoritativeDocument,
          draft: document,
          // A type left without the edge type's own rules, or without what
          // the save left out of its definitions, is saved without the keys.
          unsetProperties: [
            ...entityPropertiesAbsentFrom(document),
            ...EDGE_TYPE_RULE_KEYS.filter(
              (key) => !Object.hasOwn(document, key),
            ),
          ],
        }),
      promote,
    );
  };

  const dialog = {
    title: intl.formatMessage(dialogTitle(entity, mode)),
    open: session.open,
    onExitComplete,
    ...(finalFocus === undefined ? {} : { finalFocus }),
  };

  if (mode === 'create') {
    return (
      <CodebookEntityEditor
        mode="create"
        sessionKey={session.key}
        dialog={dialog}
        subject={subject}
        initialDraft={newEntityDraft(
          entity,
          Object.keys(codebook[entity] ?? {}).length,
          labelWording,
        )}
        readOnly={readOnly}
        {...(edgeType === undefined ? {} : { edgeType })}
        existingEntityNames={existingEntityNames}
        onSubmit={(document, promote) => {
          const rulesCodebook = rulesCodebookWith(codebook, typeId, document);
          const reason =
            entity === 'edge'
              ? unavailableReason?.(typeId, rulesCodebook)
              : undefined;
          if (reason !== undefined) {
            return Promise.resolve(
              refusedWrite({ kind: 'createdTypeUnavailable', reason }),
            );
          }
          return createEntity(entity, document, promote);
        }}
        onApplied={(outcome) => {
          // The id the HOST minted, read off the write: it is the host's to
          // issue, and a caller has to name the type that was created.
          const ref = parseSectionId(outcome.sectionId);
          if (
            onCreated === undefined ||
            (ref.kind !== 'codebookNode' && ref.kind !== 'codebookEdge')
          ) {
            onClose();
            return;
          }
          // Told while this dialog is still open, and it closes on either
          // answer: a question the caller raises returns focus to the save
          // it was raised from, and this dialog then returns it to its own
          // trigger.
          void Promise.resolve(onCreated(ref.typeId)).finally(onClose);
        }}
        onCancel={onClose}
      />
    );
  }

  if (editedDocument === undefined || editedDraft === undefined) return null;

  return (
    <CodebookEntityEditor
      mode="update"
      sessionKey={session.key}
      dialog={dialog}
      subject={subject}
      {...(session.focus === undefined ? {} : { focus: session.focus })}
      initialDraft={editedDraft}
      authoritativeDocument={editedDocument}
      readOnly={readOnly}
      {...(edgeType === undefined ? {} : { edgeType })}
      existingEntityNames={existingEntityNames}
      onSubmit={(document, promote) =>
        entity === 'edge'
          ? writeEdgeType(document, promote)
          : // Laid over the document the LOCK hands back, not over the one the
            // editor read: `variables` is the half of a type this form does not
            // own, and writing the form's copy of it whole would delete an
            // attribute a collaborator added while this save was taking the lock.
            writeSection(
              subject,
              (authoritativeDocument) =>
                documentWithEntityProperties({
                  subject,
                  authoritativeDocument,
                  draft: document,
                  // A type left with no custom shapes is saved without the key,
                  // which would otherwise keep the stored ones; so is what the
                  // save left out of the type's definitions.
                  unsetProperties: entityPropertiesAbsentFrom(document),
                }),
              promote,
            )
      }
      onApplied={onClose}
      onCancel={onClose}
    />
  );
}
