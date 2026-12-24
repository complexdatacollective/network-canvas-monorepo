import { type ReactNode, useCallback } from 'react';
import { v4 as uuid } from 'uuid';

import { useDialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import CodebookEntityEditorDialog, {
  type CodebookEntityEditorSession,
} from '@codaco/protocol-builder/codebook/components/CodebookEntityEditorDialog';
import CreateCodebookVariableDialog, {
  type CreateCodebookVariableSession,
} from '@codaco/protocol-builder/codebook/components/CreateCodebookVariableDialog';
import CreateLayoutDialog, {
  type CreateLayoutSession,
} from '@codaco/protocol-builder/codebook/components/CreateLayoutDialog';
import type {
  Entity,
  EntityRef,
} from '@codaco/protocol-builder/display/codebookLinks';
import {
  createEntityTypeId,
  createVariableId,
} from '@codaco/protocol-validation';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';

type EntitySession = CodebookEntityEditorSession &
  Readonly<{ fromLink: boolean }>;

type CodebookEditorsOptions = Readonly<{
  /** Told of a new type or attribute, so that the page can move to it. */
  onCreated: (created: EntityRef & Readonly<{ attribute?: string }>) => void;
  /** Told of a new layout, for the same reason. */
  onLayoutCreated: (layoutId: string) => void;
  /** Told when an editor that a link opened is closed. */
  onLinkClosed: () => void;
  /**
   * Where focus goes when an editor closes and there is a better place than
   * the button that opened it: what it created, or what the link named.
   */
  focusAfterClose: () => HTMLElement | null;
}>;

type CodebookEditors = Readonly<{
  /**
   * Opens the editor for a node or edge type, or for a new one, or for the
   * participant; `focus` names the definition to open it to (a node type's
   * Label, `LABEL_DEFINITION_KEY`, or a dynamic attribute's id).
   */
  editEntity(
    entity: Entity,
    type?: string,
    options?: Readonly<{ focus?: string; fromLink?: boolean }>,
  ): void;
  /** Opens the editor for a new attribute of a type, or of the ego. */
  addVariable(subject: EntityRef): void;
  /** Opens the dialog for a new layout. */
  addLayout(): void;
  /** The open dialogs, rendered once by whoever owns the triggers. */
  dialogs: ReactNode;
}>;

/**
 * The codebook's editors that open in a dialog, which are protocol-builder's
 * own. Used inside a `ProtocolBuilder`.
 */
export function useCodebookEditors({
  onCreated,
  onLayoutCreated,
  onLinkClosed,
  focusAfterClose,
}: CodebookEditorsOptions): CodebookEditors {
  const readOnly = useProtocolReadOnly();
  const entityEditor = useDialogSession<EntitySession>();
  const variableEditor = useDialogSession<CreateCodebookVariableSession>();
  const layoutEditor = useDialogSession<CreateLayoutSession>();
  const openEntity = entityEditor.openSession;
  const openVariable = variableEditor.openSession;

  const editEntity = useCallback<CodebookEditors['editEntity']>(
    (entity, type, { focus, fromLink = false } = {}) => {
      const focused = focus === undefined ? {} : { focus };
      if (entity === 'ego') {
        // The participant is only ever edited: its dynamic attributes.
        openEntity({ key: uuid(), entity, mode: 'edit', fromLink, ...focused });
        return;
      }
      openEntity({
        key: uuid(),
        entity,
        typeId: type ?? createEntityTypeId(),
        mode: type === undefined ? 'create' : 'edit',
        fromLink,
        ...(type === undefined ? {} : focused),
      });
    },
    [openEntity],
  );

  const addVariable = useCallback(
    (subject: EntityRef) => {
      openVariable({
        key: uuid(),
        subject:
          subject.entity === 'ego'
            ? { entity: 'ego' }
            : { entity: subject.entity, type: subject.type },
        variableId: createVariableId(),
      });
    },
    [openVariable],
  );

  const openLayout = layoutEditor.openSession;
  const addLayout = useCallback(
    () => openLayout({ key: uuid() }),
    [openLayout],
  );

  const layoutSession = layoutEditor.session;
  const entitySession = entityEditor.session;
  const variableSession = variableEditor.session;
  const closeEntityEditor = () => {
    entityEditor.closeSession();
    if (entitySession?.fromLink === true) onLinkClosed();
  };

  const dialogs = (
    <>
      {entitySession !== null && (
        <CodebookEntityEditorDialog
          session={entitySession}
          onClose={closeEntityEditor}
          onExitComplete={entityEditor.onSessionExited}
          onCreated={(type) => {
            if (entitySession.entity !== 'ego') {
              onCreated({ entity: entitySession.entity, type });
            }
          }}
          readOnly={readOnly}
          finalFocus={focusAfterClose}
        />
      )}
      {variableSession !== null && (
        <CreateCodebookVariableDialog
          session={variableSession}
          onClose={variableEditor.closeSession}
          onExitComplete={variableEditor.onSessionExited}
          onCreated={(attribute) =>
            onCreated({ ...variableSession.subject, attribute })
          }
          readOnly={readOnly}
          finalFocus={focusAfterClose}
        />
      )}
      {layoutSession !== null && (
        <CreateLayoutDialog
          session={layoutSession}
          onClose={layoutEditor.closeSession}
          onExitComplete={layoutEditor.onSessionExited}
          onCreated={onLayoutCreated}
          readOnly={readOnly}
          finalFocus={focusAfterClose}
        />
      )}
    </>
  );

  return { editEntity, addVariable, addLayout, dialogs };
}
