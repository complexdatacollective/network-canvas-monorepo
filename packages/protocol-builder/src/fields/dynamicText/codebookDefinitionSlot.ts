import { type ComponentType, createContext, useContext } from 'react';

import type { CodebookSubject } from '../../protocol-context.ts';

/**
 * What the editor of a value that a pill in text stands for is given: the
 * value, whether the editor is open, the pill it opens from, and how to take
 * the pill out of the text. The props of `FunctionPopover`, and of the slot's
 * `LabelEditor` and `DynamicAttributeEditor`, each a popover on the pill or a
 * dialog.
 */
export type ValueEditorProps = Readonly<{
  /**
   * The pill that the editor opens from. A popover is placed beside it; a
   * dialog gives its text the keyboard back as it closes.
   */
  anchor: Element | null;
  /**
   * An editor is mounted open. Closed, it stays mounted while it leaves the
   * screen; opened again, it is mounted afresh.
   */
  open: boolean;
  /**
   * Told as the editor opens or closes. A popover closed by Base UI (a press
   * outside it, Escape) gives its `reason` and `event`, which say when what
   * the close takes out of the text can be (`takeOutOnClose`); a close by the
   * editor's own controls gives neither.
   */
  onOpenChange: (
    open: boolean,
    closing?: Readonly<{ reason: string; event: Event | undefined }>,
  ) => void;
  /** The name that the text uses for the value (`function_<id>`…). */
  valueName: string;
  /** Takes the pill out of the text. Absent where the text cannot change. */
  onRemove?: () => void;
}>;

/**
 * What the editors of the codebook's definitions give the editor of text,
 * which cannot import them (the node type editor contains text editors, so
 * the import would go round in a circle):
 * - `createDynamicAttribute` creates a dynamic attribute of `owner` (a node
 *   type, an edge type, the participant or the interview), and calls
 *   `onCreated` with its id once it exists, so that it is put in the text. The
 *   Insert attribute menu offers "Create dynamic attribute" only where it is
 *   given;
 * - `LabelEditor` and `DynamicAttributeEditor` are what a node's Label pill
 *   and a dynamic attribute's pill open: one of an entity's type or one of the
 *   interview, as `valueName` says.
 *
 * Empty by default: where the slot has no editor for a pill, the pill opens
 * nothing.
 */
export type CodebookDefinitionSlot = Readonly<{
  createDynamicAttribute?: (
    owner: CodebookSubject,
    onCreated: (id: string) => void,
  ) => void;
  LabelEditor?: ComponentType<ValueEditorProps>;
  DynamicAttributeEditor?: ComponentType<ValueEditorProps>;
}>;

/** A slot without editors: nothing can be created, and no pill opens one. */
export const EMPTY_SLOT: CodebookDefinitionSlot = Object.freeze({});

export const CodebookDefinitionSlotContext =
  createContext<CodebookDefinitionSlot>(EMPTY_SLOT);

export function useCodebookDefinitionSlot(): CodebookDefinitionSlot {
  return useContext(CodebookDefinitionSlotContext);
}
