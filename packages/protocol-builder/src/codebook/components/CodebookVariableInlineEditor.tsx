import {
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';

import { useDiscardDraftGuard } from '../../form/discardDraftGuard.ts';
import {
  type CodebookSubject,
  variablesForSubject,
} from '../../protocol-context.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { documentWithRebasedVariable } from '../editing.ts';
import { useOpenedCodebookSectionDocument } from '../useCodebookVariableEdits.ts';
import { useStageManagedOptionsLock } from '../useStageManagedOptionsLock.ts';
import { useCodebookSectionWrite } from '../writes.ts';
import VariableEditor from './VariableEditor.tsx';

export type CodebookVariableInlineEditorHandle = Readonly<{
  /**
   * Closes the editor, asking first when it has unsaved changes, and then
   * calls `then`: what the researcher did that closes it, such as opening
   * another attribute. Neither happens when they keep editing.
   */
  requestClose(then?: () => void): void;
}>;

export type CodebookVariableInlineEditorProps = Readonly<{
  subject: CodebookSubject;
  variableId: string;
  /**
   * Why the attribute's type cannot be changed here. The type can be changed
   * where this is absent.
   */
  typeFixedNote?: string;
  readOnly?: boolean;
  /** Closes the editor: called once there is nothing left to lose. */
  onClose(): void;
  /** Told that the changes were saved, before `onClose`. */
  onSaved?(): void;
  /** Told when the first change is made. */
  onEdited?(): void;
  /** What the host shows of the attribute beside the fields. */
  children?: ReactNode;
  ref?: Ref<CodebookVariableInlineEditorHandle>;
}>;

/**
 * Changes an attribute in the row that a codebook surface lists it in.
 *
 * The codebook's own attribute editor, written through the same codebook
 * write as everywhere else. It is opened outside any stage, so options that a
 * stage manages are shown and cannot be changed (`useStageManagedOptionsLock`).
 * Mount it with a key for each opening.
 */
export default function CodebookVariableInlineEditor({
  subject,
  variableId,
  typeFixedNote,
  readOnly = false,
  onClose,
  onSaved,
  onEdited,
  children,
  ref,
}: CodebookVariableInlineEditorProps) {
  const protocolContext = useProtocolContext();
  const writeSection = useCodebookSectionWrite();
  const managedByStages = useStageManagedOptionsLock();
  const document = useOpenedCodebookSectionDocument(subject);
  const stored = variablesForSubject(protocolContext, subject)[variableId];
  // Kept once read: the draft stays on screen if the attribute is deleted
  // elsewhere, and the save says why it was refused.
  const [opened, setOpened] = useState(stored);
  if (opened === undefined && stored !== undefined) setOpened(stored);

  const [submitting, setSubmitting] = useState(false);
  const [footerSlot, setFooterSlot] = useState<HTMLDivElement | null>(null);
  const edited = useRef(false);
  const afterClose = useRef<(() => void) | undefined>(undefined);

  const close = () => {
    const then = afterClose.current;
    afterClose.current = undefined;
    edited.current = false;
    onClose();
    then?.();
  };
  const guardedClose = useDiscardDraftGuard({
    hasDraft: () => edited.current,
    onClose: close,
    // A reader has nothing to lose, and is not an open editor to the host.
    open: !readOnly,
    blocked: submitting,
  });
  const requestClose = (then?: () => void) => {
    // Replaced on every request, so that what was asked for before the
    // researcher chose to keep editing is never done later.
    afterClose.current = then;
    guardedClose();
  };
  useImperativeHandle(ref, () => ({ requestClose }));

  if (document === undefined || opened === undefined) return null;

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-x-10 gap-y-6 @min-[42rem]:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
        <VariableEditor
          mode="update"
          chrome="inline"
          openId={variableId}
          subject={subject}
          authoritativeDocument={document}
          variableId={variableId}
          initialDraft={{ ...opened }}
          layouts={protocolContext.codebook.layouts}
          managedByStages={managedByStages(subject, variableId) ?? null}
          readOnly={readOnly}
          {...(typeFixedNote === undefined
            ? {}
            : { typeFixed: true, typeFixedNote })}
          footerSlot={footerSlot}
          onCancel={() => requestClose()}
          onDraftChange={() => {
            if (!edited.current) onEdited?.();
            edited.current = true;
          }}
          // Laid over the section the lock hands back, not the one the editor
          // read, so an attribute a collaborator added meanwhile is kept.
          onSubmitDocument={async (
            submitted: SectionDoc,
            ownedProperties?: readonly string[],
          ) => {
            setSubmitting(true);
            try {
              return await writeSection(subject, (authoritativeDocument) =>
                documentWithRebasedVariable({
                  subject,
                  authoritativeDocument,
                  variableId,
                  submittedDocument: submitted,
                  layouts: protocolContext.codebook.layouts,
                  ...(ownedProperties === undefined ? {} : { ownedProperties }),
                }),
              );
            } finally {
              setSubmitting(false);
            }
          }}
          onComplete={() => {
            afterClose.current = undefined;
            onSaved?.();
            close();
          }}
        />
        <div className="flex min-w-0 flex-col gap-6">
          {children}
          <div
            ref={setFooterSlot}
            className="flex flex-wrap justify-end gap-3"
          />
        </div>
      </div>
    </div>
  );
}
