import { type ComponentType, createContext, useContext } from 'react';

import type { DynamicValueRole } from '@codaco/protocol-validation';

/**
 * The entity type in the codebook that a dynamic attribute is created on,
 * and the role by which the text being edited names that entity.
 */
export type DynamicAttributeOwner = Readonly<{
  /** How the text names the entity (`node`, `dyadSource`, `ego`…). */
  role: DynamicValueRole;
  entity: 'node' | 'edge' | 'ego';
  /** The node or edge type; absent for the participant. */
  type?: string;
}>;

/**
 * What a popover opened from a pill in text is given: the pill it opens
 * from, the value it stands for, and how to take the pill out of the text.
 * The props of `FunctionPopover`, and of the slot's `LabelPopover` and
 * `DynamicAttributePopover`.
 */
export type ValuePopoverProps = Readonly<{
  /** The pill that the popover opens from. */
  anchor: Element | null;
  open: boolean;
  /**
   * Told as the popover opens or closes. A close by Base UI (a press outside
   * it, Escape) gives its `reason` and `event`, which say when what the close
   * takes out of the text can be (`takeOutOnClose`); a close by the
   * popover's own controls gives neither.
   */
  onOpenChange: (
    open: boolean,
    closing?: Readonly<{ reason: string; event: Event | undefined }>,
  ) => void;
  /** The name that the text uses for the value (`function_<id>`, `now`…). */
  valueName: string;
  /** Takes the pill out of the text. Absent where the text cannot change. */
  onRemove?: () => void;
}>;

/**
 * What the editors of the codebook's definitions give the editor of text,
 * which cannot import them (the node type editor contains text editors, so
 * the import would go round in a circle):
 * - `createDynamicAttribute` creates a dynamic attribute on the entity type
 *   of `owner`, and calls `onCreated` with the name that the text uses for
 *   it (`<role>_dynamic_<id>`) once it exists, so that it is put in the text.
 *   The Insert attribute menu offers "Create dynamic attribute" only where it
 *   is given;
 * - `LabelPopover` and `DynamicAttributePopover` are what a node's Label pill
 *   and a dynamic attribute's pill open.
 *
 * Empty by default: until the codebook's editors provide it, no row creates a
 * dynamic attribute and the pills of Labels and dynamic attributes open
 * nothing.
 */
export type CodebookDefinitionSlot = Readonly<{
  createDynamicAttribute?: (
    owner: DynamicAttributeOwner,
    onCreated: (valueName: string) => void,
  ) => void;
  LabelPopover?: ComponentType<ValuePopoverProps>;
  DynamicAttributePopover?: ComponentType<ValuePopoverProps>;
}>;

const EMPTY_SLOT: CodebookDefinitionSlot = Object.freeze({});

export const CodebookDefinitionSlotContext =
  createContext<CodebookDefinitionSlot>(EMPTY_SLOT);

export function useCodebookDefinitionSlot(): CodebookDefinitionSlot {
  return useContext(CodebookDefinitionSlotContext);
}
