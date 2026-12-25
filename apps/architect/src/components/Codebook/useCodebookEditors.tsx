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
import { StoredAttributeEditor } from '@codaco/protocol-builder/codebook/dynamicAttributes/StoredAttributeEditor';
import {
  createEntityTypeId,
  createVariableId,
} from '@codaco/protocol-validation';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';

import type { EntityRef, OwnerRef } from './codebookLinks';

type EntitySession = CodebookEntityEditorSession &
  Readonly<{ fromLink: boolean }>;

type DynamicAttributeSession = Readonly<{
  key: string;
  owner: OwnerRef;
  /** Absent for a new one. */
  attributeId?: string | undefined;
  fromLink: boolean;
}>;

type CodebookEditorsOptions = Readonly<{
  /** Told of a new type or attribute, so that the page can move to it. */
  onCreated: (created: OwnerRef & Readonly<{ attribute?: string }>) => void;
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
  /** Opens the editor for a new node type or edge type. */
  createEntity(entity: 'node' | 'edge'): void;
  /**
   * Opens the editor for a node type or an edge type, or for the dynamic
   * attributes of the participant or the interview; `focus` names the
   * definition to open it to (`'label'` for a node type's Label).
   */
  editEntity(
    owner: OwnerRef,
    options?: Readonly<{ focus?: string; fromLink?: boolean }>,
  ): void;
  /** Opens the editor for a new attribute of a type, or of the ego. */
  addVariable(subject: EntityRef): void;
  /**
   * Opens the editor for a dynamic attribute of a type, of the ego or of the
   * interview, or for a new one.
   */
  editDynamicAttribute(
    owner: OwnerRef,
    attributeId?: string,
    options?: Readonly<{ fromLink?: boolean }>,
  ): void;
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
  const dynamicAttributeEditor = useDialogSession<DynamicAttributeSession>();
  const openEntity = entityEditor.openSession;
  const openDynamicAttribute = dynamicAttributeEditor.openSession;
  const openVariable = variableEditor.openSession;

  const createEntity = useCallback<CodebookEditors['createEntity']>(
    (entity) =>
      openEntity({
        key: uuid(),
        entity,
        typeId: createEntityTypeId(),
        mode: 'create',
        fromLink: false,
      }),
    [openEntity],
  );

  const editEntity = useCallback<CodebookEditors['editEntity']>(
    (owner, { focus, fromLink = false } = {}) => {
      const shared = {
        key: uuid(),
        mode: 'edit',
        fromLink,
        ...(focus === undefined ? {} : { focus }),
      } as const;
      openEntity(
        owner.type === undefined
          ? { ...shared, entity: owner.entity }
          : { ...shared, entity: owner.entity, typeId: owner.type },
      );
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

  const editDynamicAttribute = useCallback<
    CodebookEditors['editDynamicAttribute']
  >(
    (owner, attributeId, { fromLink = false } = {}) =>
      openDynamicAttribute({ key: uuid(), owner, attributeId, fromLink }),
    [openDynamicAttribute],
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

  const dynamicAttributeSession = dynamicAttributeEditor.session;

  const dialogs = (
    <>
      {entitySession !== null && (
        <CodebookEntityEditorDialog
          session={entitySession}
          onClose={closeEntityEditor}
          onExitComplete={entityEditor.onSessionExited}
          onCreated={(type) => {
            // Only a node type or an edge type is created.
            if ('typeId' in entitySession) {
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
      {dynamicAttributeSession !== null && (
        <StoredAttributeEditor
          key={dynamicAttributeSession.key}
          open={dynamicAttributeSession.open}
          onClose={() => {
            dynamicAttributeEditor.closeSession();
            if (dynamicAttributeSession.fromLink) onLinkClosed();
          }}
          owner={dynamicAttributeSession.owner}
          attributeId={dynamicAttributeSession.attributeId}
          onSaved={(attribute) => {
            if (dynamicAttributeSession.attributeId === undefined) {
              onCreated({ ...dynamicAttributeSession.owner, attribute });
            }
          }}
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

  return {
    createEntity,
    editEntity,
    editDynamicAttribute,
    addVariable,
    addLayout,
    dialogs,
  };
}
