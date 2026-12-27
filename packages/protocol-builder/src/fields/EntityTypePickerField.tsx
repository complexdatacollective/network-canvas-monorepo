import { Pencil, Plus } from 'lucide-react';
import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { v4 as uuid } from 'uuid';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useDialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import Node, {
  NodeColors,
  type NodeColorSequence,
} from '@codaco/fresco-ui/Node';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
} from '@codaco/fresco-ui/Popover';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  type Codebook,
  createEntityTypeId,
  type ColorReference,
  NodeColorSequence as NodeColorReferences,
  type StageSubject,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import CodebookEntityEditorDialog, {
  createEntityLabels,
  editEntityLabels,
  type CodebookEntityEditorSession,
} from '../codebook/components/CodebookEntityEditorDialog.tsx';
import { customShapeAsset, shapeAssetIds } from '../codebook/customShapes.ts';
import type { EdgeRulesCodebook } from '../codebook/edgeTypeDraft.ts';
import NodeShapeSvgs from '../codebook/NodeShapeSvgs.tsx';
import { useCodebookSectionDocument } from '../codebook/useCodebookVariableEdits.ts';
import {
  useNodeShapeSvgs,
  usePendingNodeShapes,
} from '../codebook/useNodeShapeSvgs.ts';
import { withoutLabelPlate } from '../codebook/withoutLabelPlate.ts';
import {
  StageEditorFormContext,
  useStageEditorForm,
} from '../form/stageEditorContext.ts';
import {
  codebookLabel,
  DEFAULT_EDGE_COLOR,
  DEFAULT_NODE_COLOR,
  type RuleEntityTarget,
  type RuleEntityTypeOption,
} from '../rules/ruleCodebook.ts';
import { draftSubjectNodeTypes } from '../sections/useStageSubject.ts';
import { useEntityTypes, type EntityTypeSummary } from '../state/hooks.ts';
import {
  useProtocolContext,
  useProtocolReading,
} from '../state/protocolContext.ts';
import { useLatest } from '../state/useLatest.ts';
import {
  asEdgeColor,
  describedEdgeTraits,
  EdgeChip,
  type EdgeTraits,
  UNKNOWN_EDGE_TRAITS,
  useEdgeTraits,
} from './EdgeTypeChip.tsx';

/**
 * What the researcher is asked before a change that costs them something.
 *
 * Whole strings rather than a noun dropped into a frame, like every other word
 * a type picker uses: "the node type" and "the edge type" do not differ only in
 * the noun in every language.
 */
export type EntityTypeChangeConfirmation = Readonly<{
  title: string;
  description: string;
  confirmLabel: string;
}>;

/** What the researcher is told when a removal is refused, and why. */
type EntityTypeRemovalRefusal = Readonly<{
  title: string;
  description: string;
}>;

/**
 * The type a confirmed change would land on.
 *
 * Carried into the question rather than left with the caller, because it is
 * what the answer has to be judged against: the confirmation is awaited, and
 * the codebook the question was asked about is not necessarily the one the
 * change lands in.
 */
export type EntityTypeChangeTarget = Readonly<{
  entityType: RuleEntityTarget;
  typeId: string;
}>;

export type EntityTypePickerFieldProps = CreateFormFieldProps<
  string,
  'div',
  {
    entityType: RuleEntityTarget;
    /**
     * What to ask before a pick that costs the stage what it is carrying, or
     * `undefined` to let the pick through without asking.
     *
     * A function, because it is asked at the moment of the change: the answer
     * depends on what the stage is carrying, and a control re-rendering on
     * every keystroke to keep it current is one re-rendering for a question
     * nobody has asked yet. The same reason `useDiscardDraftGuard` takes
     * `hasDraft` as one.
     */
    confirmChange?: () => EntityTypeChangeConfirmation | undefined;
    /**
     * Why this stage's type may not be changed at all, or `undefined` while it
     * may.
     *
     * A whole sentence, because it is the only thing the researcher is given
     * to act on: what depends on this type, and what to do about it. Refusing
     * is stronger than confirming and is asked first — a change nothing can
     * undo the consequences of is not one to offer with a warning.
     */
    blockChangeReason?: string;
    /**
     * Whether the researcher may make a type here, and change the one the
     * stage holds.
     *
     * On, because that is what choosing a type from a codebook has always
     * meant in Architect (`EntitySelectField`'s own `allowCreation`, likewise
     * default on): a researcher who opens a stage editor before the codebook
     * has the type it is about would otherwise have to leave, make it, and
     * come back — and on a fresh protocol there is nothing to come back TO,
     * because every type picker is empty.
     *
     * Off for a caller that must not offer either. Architect's one such caller
     * is the rule builder, whose picker sits inside a dialog inside a dialog,
     * and where inventing a type to write a rule about is a study nobody
     * described: the rule is about what the protocol already collects.
     */
    allowCodebookEditing?: boolean;
    /**
     * Why a type of the codebook cannot be chosen here, or `undefined` while
     * it can be. A type with a reason is still shown, faded, and can be
     * reached from the keyboard; it shows the reason in a popup and gives it
     * to screen readers, and choosing it does nothing. A type made from
     * inside this control is not saved while it has a reason.
     *
     * Judged against the `codebook` it is handed rather than the protocol's
     * own, because an edge type made from inside this control is judged by
     * it too, as the editor describes it, before it is saved.
     */
    unavailableReason?: UnavailableTypeReason;
    /**
     * Whether the popup over a type that cannot be chosen offers to open that
     * type's editor. Off where editing the type cannot remove the reason.
     */
    editUnavailableTypes?: boolean;
  }
>;

type UnavailableTypeReason = (
  typeId: string,
  codebook: EdgeRulesCodebook,
) => string | undefined;

const asNodeColor = (color: ColorReference): NodeColorSequence =>
  NodeColors.find((candidate) => candidate === color) ?? 'node-color-seq-1';

/**
 * The colour a chip is drawn in, from what the type is stored with.
 *
 * Narrowed against the sequence this kind of type may use, so a reference the
 * palette does not hold draws the default rather than nothing at all — the
 * chip is how the researcher recognises the type, and a chip with no colour is
 * harder to read than one whose colour is wrong.
 */
const asEntityColor = (
  color: string | undefined,
  entityType: RuleEntityTarget,
): ColorReference =>
  entityType === 'edge'
    ? asEdgeColor(color)
    : (NodeColorReferences.find((candidate) => candidate === color) ??
      DEFAULT_NODE_COLOR);

/**
 * One chip, from the state layer's reading of one codebook type.
 *
 * The colour and shape are the type's own, defaulted where the schema allows
 * them to be absent: a chip is a drawing of the thing the researcher will see
 * in an interview, so it is drawn even for a type that has not been given a
 * look yet.
 */
const typeOption = (
  summary: EntityTypeSummary,
  entityType: RuleEntityTarget,
  shapeSvgs: Readonly<Record<string, string>>,
  pendingShapes: readonly string[],
): RuleEntityTypeOption => {
  const asset = customShapeAsset(summary.shape, summary.customShapes);
  return {
    value: summary.id,
    label: codebookLabel(summary.name, summary.id),
    color: asEntityColor(summary.color, entityType),
    ...(entityType === 'edge'
      ? {}
      : {
          shape: resolveNodeShapeReference(
            summary.shape,
            summary.customShapes,
            shapeSvgs,
          ),
        }),
    ...(asset !== undefined && pendingShapes.includes(asset)
      ? { loading: true }
      : {}),
  };
};

/** The types of `codebook`, in its order, as the state layer reads them. */
const codebookTypes = (
  codebook: Readonly<Codebook>,
  entityType: RuleEntityTarget,
): readonly EntityTypeSummary[] =>
  entityType === 'edge'
    ? Object.entries(codebook.edge ?? {}).map(([id, { name, color }]) => ({
        id,
        name,
        ...(color !== undefined && { color }),
      }))
    : Object.entries(codebook.node ?? {}).map(
        ([id, { name, color, shape, customShapes }]) => ({
          id,
          name,
          color,
          shape: shape.default,
          ...(customShapes !== undefined && { customShapes }),
        }),
      );

/**
 * One chip for each type, each drawn in its loading state until the drawing
 * of its custom shape has been read, so that it is not first drawn as a
 * circle.
 */
function useTypeOptions(
  summaries: readonly EntityTypeSummary[],
  entityType: RuleEntityTarget,
): readonly RuleEntityTypeOption[] {
  const assets = summaries.flatMap((summary) =>
    shapeAssetIds(summary.customShapes),
  );
  const shapeSvgs = useNodeShapeSvgs(assets);
  const pendingShapes = usePendingNodeShapes(assets);
  return useMemo(
    () =>
      summaries.map((summary) =>
        typeOption(summary, entityType, shapeSvgs, pendingShapes),
      ),
    [entityType, pendingShapes, shapeSvgs, summaries],
  );
}

/**
 * The chip for a type that a stage names and the codebook does not have. While
 * the protocol is still being read, the type may only not have arrived yet, so
 * the chip is drawn in its loading state rather than named by its id.
 */
const missingTypeOption = (
  typeId: string,
  entityType: RuleEntityTarget,
  stillReading: boolean,
  intl: IntlShape,
): RuleEntityTypeOption => ({
  value: typeId,
  label: stillReading
    ? ''
    : intl.formatMessage(messages.missingOptionLabel, { typeId }),
  color: entityType === 'edge' ? DEFAULT_EDGE_COLOR : DEFAULT_NODE_COLOR,
  ...(stillReading ? { loading: true } : {}),
});

/**
 * Empty-state copy, written out per entity kind.
 *
 * `entityType` is an internal token, never display copy: interpolating it
 * produced "No node types" beside "Choose an node type…" once before. Each
 * sentence is whole, so a translator moves it rather than reassembling it.
 */
const EMPTY_MESSAGES = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeEmptyState',
    defaultMessage: 'No node types currently defined',
    description:
      'Shown in place of the chips when a researcher is asked to choose a node type and the protocol’s codebook defines none. A node type is a kind of network member the study records, such as a person or a place.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeEmptyState',
    defaultMessage: 'No edge types currently defined',
    description:
      'Shown in place of the chips when a researcher is asked to choose an edge type and the protocol’s codebook defines none. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * What the group of chips is called when the surrounding field supplies no
 * label of its own — the accessible name a screen reader announces for the
 * whole choice, not a heading anybody sees.
 */
const GROUP_LABELS: Readonly<Record<RuleEntityTarget, string>> = {
  node: 'Node type options',
  edge: 'Edge type options',
};

/**
 * What a refused change is called, written out per entity kind for the reason
 * `EMPTY_MESSAGES` gives: `entityType` is an internal token, never display
 * copy.
 */
const BLOCKED_TITLES = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeChangeBlockedTitle',
    defaultMessage: 'Cannot change node type',
    description:
      'Title of the message shown when a researcher tries to change the node type of a stage something else in the protocol depends on, and the change is refused. A node type is a kind of network member the study records, such as a person or a place.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeChangeBlockedTitle',
    defaultMessage: 'Cannot change edge type',
    description:
      'Title of the message shown when a researcher tries to change the edge type of a stage something else in the protocol depends on, and the change is refused. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

const messages = defineMessages({
  /**
   * Names a type the researcher — or a collaborator — has since deleted.
   *
   * A stored id the codebook no longer describes is kept and shown rather than
   * quietly left out: a group of chips with none of them selected reads as a
   * question nobody has answered, while the rule underneath is still pointed
   * at the deleted type and saves back that way. The same treatment
   * `VariablePickerControl` gives a deleted attribute, for the same reason.
   */
  missingOptionLabel: {
    id: 'protocolBuilder.entitySelect.missingOptionLabel',
    defaultMessage: '{typeId} — this type is no longer in the codebook',
    description:
      'Name of the one chip standing for a node or edge type the protocol’s codebook no longer defines. typeId is the raw stored identifier of that type — there is no name left to show, because the definition it would have come from has been deleted. The codebook is the protocol’s definition of the node types, edge types and attributes a study records.',
  },
  missingType: {
    id: 'protocolBuilder.entitySelect.missingType',
    defaultMessage:
      'This type is no longer in the codebook. Choose another one.',
    description:
      'Shown when the node or edge type a researcher’s choice names has been deleted from the protocol’s codebook, so the choice has to be made again: under the chips when it is the stored choice, and in the message refusing a confirmed change whose target was deleted while the question was open.',
  },
});

/**
 * The title of the popup over a type that cannot be chosen. The caller
 * supplies the reason under it, because only the caller knows what limits the
 * choice; the title says only what the limit means.
 */
const UNAVAILABLE_TITLES = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeTypeUnavailableTitle',
    defaultMessage: 'This node type is not available here',
    description:
      'Title of the popup over a node type that is shown faded in a node type picker in Architect, because it cannot be chosen in this place. The reason is shown under the title. A node type is a kind of network member the study records, such as a person or a place.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeTypeUnavailableTitle',
    defaultMessage: 'This edge type is not available here',
    description:
      'Title of the popup over an edge type that is shown faded in an edge type picker in Architect, because it cannot be chosen in this place, for example because its allowed connections do not fit the node types on the stage. The reason is shown under the title. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * The button in that popup that opens the type's editor, where the researcher
 * can change what stops the type from being chosen.
 */
const UNAVAILABLE_EDIT_LABELS = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeTypeUnavailableEdit',
    defaultMessage: 'Edit node type',
    description:
      'Button in the popup over a node type that cannot be chosen in a node type picker in Architect. It opens the editor of that node type, where the researcher can change what stops it from being chosen.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeTypeUnavailableEdit',
    defaultMessage: 'Edit edge type',
    description:
      'Button in the popup over an edge type that cannot be chosen in an edge type picker in Architect. It opens the editor of that edge type, where the researcher can change its allowed connections or its direction.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * Read by screen readers after the reason, to say how the keyboard reaches the
 * button above. Tab from the faded type moves into its popup.
 */
const UNAVAILABLE_EDIT_HINTS = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeTypeUnavailableEditHint',
    defaultMessage: 'Press Tab to edit this node type.',
    description:
      'Read by screen readers on a node type that cannot be chosen in a node type picker in Architect, after the reason. Pressing the Tab key moves to a button that opens the editor of the node type. Tab is the name of the key on the keyboard.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeTypeUnavailableEditHint',
    defaultMessage: 'Press Tab to edit this edge type.',
    description:
      'Read by screen readers on an edge type that cannot be chosen in an edge type picker in Architect, after the reason. Pressing the Tab key moves to a button that opens the editor of the edge type. Tab is the name of the key on the keyboard.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * What a change onto a type that has since been deleted is called, written out
 * per entity kind for the reason `EMPTY_MESSAGES` gives: `entityType` is an
 * internal token, never display copy.
 */
const DELETED_TARGET_TITLES = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeChangeTargetDeletedTitle',
    defaultMessage: 'That node type has been deleted',
    description:
      'Title of the message shown when a researcher confirms a change of a stage’s node type and the type they chose has been deleted from the codebook in the meantime, so the change is refused. A node type is a kind of network member the study records, such as a person or a place.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeChangeTargetDeletedTitle',
    defaultMessage: 'That edge type has been deleted',
    description:
      'Title of the message shown when a researcher confirms a change of a stage’s edge type and the type they chose has been deleted from the codebook in the meantime, so the change is refused. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * Whether this stage may be written to at all, and the one place that says so
 * when it may not.
 *
 * Every way a confirmed type change is applied goes through here. A read-only
 * stage takes neither the change nor the reset it causes, and a picker showing
 * the new type over the old type's attributes is a pedigree nobody authored and
 * one no save could produce.
 *
 * It is SAID, in the form's own error region and in the shell's own words: a
 * researcher who has just answered a question is owed an answer, and this is
 * the same sentence a refused save or a refused list write gives them.
 *
 * `controlUneditable` is the caller's own reading of itself, for the one part
 * of this the form cannot see: a picker whose props have stopped accepting
 * input. Everything a control derives that from — `FieldsDisabled` closing
 * every field of a read-only editor, the control's own `readOnly` — is a
 * render away from the closure that resumes, so it is read live.
 */
function useRefuseUneditableChange(): (controlUneditable?: boolean) => boolean {
  const { readOnly, writeRefusal, reportRefusedWrite } = useStageEditorForm();
  const liveReadOnly = useLatest(readOnly);
  const liveRefusal = useLatest(writeRefusal);

  return useCallback(
    (controlUneditable = false) => {
      if (!liveReadOnly() && !controlUneditable) return false;
      reportRefusedWrite(liveRefusal());
      return true;
    },
    [liveReadOnly, liveRefusal, reportRefusedWrite],
  );
}

/**
 * Asks the question a type change raises, and answers whether the change may
 * go ahead.
 *
 * Shared, because this control is not the only way a researcher moves a
 * stage's type: creating a type from inside the stage and selecting it on it
 * moves it too, and costs the stage exactly the same prompts, form, panels and
 * filter. One definition of the question, so the two cannot ask different ones
 * — or so that one of them cannot quietly stop asking.
 *
 * `undefined` is "nothing to lose", and goes ahead without a dialog: a
 * question about nothing is one a researcher learns to dismiss without
 * reading. The dismissal is the provider's own plain "Cancel", which is what
 * this question wants — backing out of a change that has not happened yet
 * needs no words of its own.
 *
 * A "yes" is answered on the codebook as it stands WHEN IT IS GIVEN, not the
 * one the question was put against. The question is awaited, and a collaborator
 * can delete the very type the researcher chose while they are reading it —
 * the picker's latest render has already dropped that type from its chips, and
 * applying the captured choice anyway would leave the stage pointed at a type
 * the codebook no longer describes, which is a protocol the host refuses to
 * save. So it is refused here, once, for every way a confirmed type change is
 * applied.
 *
 * And on whether the stage may be written to at all, in the same place and for
 * the same reason: every way a confirmed type change is applied goes through
 * here.
 */
function useConfirmEntityTypeChange(): (
  question: EntityTypeChangeConfirmation | undefined,
  target: EntityTypeChangeTarget,
) => Promise<boolean> {
  const { confirm, openDialog } = useDialog();
  const intl = useAppIntl();
  const nodeTypes = useEntityTypes('node');
  const edgeTypes = useEntityTypes('edge');
  const refuseUneditableChange = useRefuseUneditableChange();
  /**
   * The types the answer is judged against, kept live.
   *
   * A ref rather than the render's own value, for the reason the recheck
   * exists at all: what resumes when the question is answered is a closure
   * from the render that put it. The same seam the picker's refusal is read
   * through. Both kinds, because the target's kind is not known until the
   * question is answered.
   */
  const liveTypes = useLatest({ node: nodeTypes, edge: edgeTypes });

  return useCallback(
    async (question, target) => {
      if (question === undefined) return true;
      const confirmed = await confirm({
        title: question.title,
        description: question.description,
        confirmLabel: question.confirmLabel,
        intent: 'warning',
        onConfirm: () => undefined,
      });
      if (confirmed !== true) return false;

      // Read-only first. Whether the type the change lands on is still in the
      // codebook is a question about a write that may happen at all, and this
      // one is not: a read-only stage takes nothing, so there is nothing to
      // judge a target against.
      if (refuseUneditableChange()) return false;

      const stillDefined = liveTypes()[target.entityType].some(
        (summary) => summary.id === target.typeId,
      );
      if (stillDefined) return true;

      void openDialog({
        type: 'acknowledge',
        intent: 'warning',
        title: intl.formatMessage(DELETED_TARGET_TITLES[target.entityType]),
        description: intl.formatMessage(messages.missingType),
        actions: {
          primary: {
            label: intl.formatMessage(commonMessages.continue),
            value: true,
          },
        },
      });
      return false;
    },
    [confirm, intl, liveTypes, openDialog, refuseUneditableChange],
  );
}

/** A type that cannot be chosen, why, and the way to its editor if any. */
type Unavailable = Readonly<{
  title: string;
  reason: string;
  /** Offered while the codebook may be edited here. */
  edit?: Readonly<{ label: string; hint: string; open: () => void }>;
}>;

/** How long the pointer rests on a faded type before its popup opens. */
const POPUP_OPEN_DELAY = 200;
/**
 * How long the popup stays after the pointer leaves the type or the popup, so
 * that the pointer can cross the gap between them.
 */
const POPUP_CLOSE_DELAY = 300;

/**
 * Whether the popup over a type that cannot be chosen is open, from the two
 * things that hold it open: the pointer over the type or the popup, and focus
 * on the type's radio or inside the popup. Escape closes it until the pointer
 * or focus comes back.
 */
function useUnavailablePopup() {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const hover = (next: boolean) => {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(
      () => setHovered(next),
      next ? POPUP_OPEN_DELAY : POPUP_CLOSE_DELAY,
    );
  };
  const close = () => {
    clearTimeout(hoverTimer.current);
    setHovered(false);
    setFocused(false);
  };

  return { open: hovered || focused, hover, setFocused, close };
}

function EntityOption({
  option,
  entityType,
  groupName,
  multiple = false,
  checked,
  disabled,
  readOnly,
  edgeTraits,
  unavailable,
  takesErrorFocus = false,
  inputRef,
  onSelect,
}: Readonly<{
  option: RuleEntityTypeOption;
  entityType: RuleEntityTarget;
  /** Absent for a chip that is one of several the researcher may tick. */
  groupName?: string;
  /** A tick box among several rather than one radio of a group. */
  multiple?: boolean;
  checked: boolean;
  disabled: boolean;
  readOnly: boolean;
  /** What an edge type's pill draws, and what it reads as its description. */
  edgeTraits?: EdgeTraits & Readonly<{ description?: string }>;
  /**
   * Why this type cannot be chosen. The option stays focusable rather than
   * `disabled`, so that the keyboard reaches it and its popup. A ticked type
   * with a reason can still be unticked.
   */
  unavailable?: Unavailable;
  /** Whether focus comes here when a save is refused because of the choice. */
  takesErrorFocus?: boolean;
  /** Given the option's input, so that an editor it opened can return there. */
  inputRef?: (element: HTMLInputElement | null) => void;
  onSelect: () => void;
}>) {
  const edgeDescriptionId = useId();
  const reasonId = useId();
  const hintId = useId();
  const popup = useUnavailablePopup();
  const input = useRef<HTMLInputElement | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const popupElement = useRef<HTMLDivElement | null>(null);
  const editButton = useRef<HTMLButtonElement | null>(null);
  // Set while focus is put back on the input by the popup itself, so that it
  // does not open the popup again on its way past.
  const passingFocus = useRef(false);
  // Set when Tab asks for the popup's button before the popup is drawn.
  const focusEditWhenDrawn = useRef(false);

  const edgeDescription = edgeTraits?.description;
  const edit = unavailable?.edit;
  const describedBy =
    [
      edgeDescription === undefined ? undefined : edgeDescriptionId,
      unavailable === undefined ? undefined : reasonId,
      edit === undefined ? undefined : hintId,
    ]
      .filter((id) => id !== undefined)
      .join(' ') || undefined;
  const isUnavailable = unavailable !== undefined;
  const refusesChange = isUnavailable && !checked;
  const change = () => {
    if (disabled || readOnly || refusesChange) return;
    onSelect();
  };
  const setInput = (element: HTMLInputElement | null) => {
    input.current = element;
    inputRef?.(element);
  };
  const returnFocusToInput = () => {
    passingFocus.current = true;
    input.current?.focus();
  };

  const popupProps = isUnavailable
    ? {
        onFocus: () => {
          if (!passingFocus.current) popup.setFocused(true);
        },
        onBlur: (event: FocusEvent<HTMLInputElement>) => {
          passingFocus.current = false;
          if (popupElement.current?.contains(event.relatedTarget) === true) {
            return;
          }
          popup.setFocused(false);
        },
        onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Escape' && popup.open) {
            // The popup's, not the dialog's around it: Escape closes the
            // popup first, as it does from inside the popup.
            event.preventDefault();
            event.stopPropagation();
            passingFocus.current = true;
            popup.close();
            return;
          }
          if (
            edit === undefined ||
            event.key !== 'Tab' ||
            event.shiftKey ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey
          ) {
            return;
          }
          event.preventDefault();
          if (popup.open && editButton.current !== null) {
            editButton.current.focus();
            return;
          }
          focusEditWhenDrawn.current = true;
          passingFocus.current = false;
          popup.setFocused(true);
        },
      }
    : {};

  const editKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.shiftKey) {
      // Back to the type the popup belongs to, which keeps it open.
      event.preventDefault();
      input.current?.focus();
      return;
    }
    // On past the type: focus goes back to its input and Tab is left to run
    // from there, so it lands where Tab from the type would have.
    popup.close();
    returnFocusToInput();
  };

  const control = (
    // A native radio inside its own label. The browser then owns the group's
    // roving arrow-key behaviour, the checked state it reports, and the
    // click-the-label affordance — none of which has to be re-implemented for
    // the chip to be the visible control.
    <label
      className={cx(
        'inline-flex cursor-pointer rounded-full',
        (disabled || readOnly) && 'cursor-default',
        refusesChange && 'cursor-not-allowed',
        disabled && 'opacity-50',
        readOnly && 'opacity-70',
      )}
    >
      {multiple ? (
        <input
          ref={setInput}
          type="checkbox"
          className="peer sr-only"
          value={option.value}
          aria-label={option.label}
          aria-describedby={describedBy}
          checked={checked}
          disabled={disabled}
          aria-disabled={readOnly || refusesChange || undefined}
          onChange={change}
          {...popupProps}
        />
      ) : (
        <input
          ref={setInput}
          type="radio"
          className="peer sr-only"
          {...(takesErrorFocus && { 'data-field-focus-target': 'invalid' })}
          name={groupName}
          value={option.value}
          // The type's own name, stated on the control rather than left to be
          // computed from the chip beside it: the chip is a drawing of a node
          // or an edge, and what a screen reader recovers from its layers is
          // not something this option's name should depend on.
          aria-label={option.label}
          aria-describedby={describedBy}
          checked={checked}
          disabled={disabled}
          aria-disabled={readOnly || refusesChange || undefined}
          onChange={change}
          {...popupProps}
        />
      )}
      <span className="peer-focus-visible:outline-primary-ink rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4">
        {/* Faded inside the focus ring, so that the ring keeps its contrast. */}
        <span className={cx('flex', isUnavailable && 'opacity-50')}>
          {entityType === 'edge' ? (
            <EdgeChip
              label={option.label}
              color={option.color}
              selected={checked}
              traits={edgeTraits ?? UNKNOWN_EDGE_TRAITS}
            />
          ) : (
            <Node
              label={option.label}
              color={asNodeColor(option.color)}
              shape={option.shape}
              size="sm"
              selected={checked}
              loading={option.loading === true}
              presentational
            />
          )}
        </span>
      </span>
      {edgeDescription !== undefined && (
        <span id={edgeDescriptionId} className="sr-only">
          {edgeDescription}
        </span>
      )}
      {unavailable !== undefined && (
        <span id={reasonId} className="sr-only">
          {unavailable.reason}
        </span>
      )}
      {edit !== undefined && (
        <span id={hintId} className="sr-only">
          {edit.hint}
        </span>
      )}
    </label>
  );

  // The same elements whether or not the type can be chosen, so that a type
  // whose reason goes away keeps its radio, and the focus on it.
  return (
    <>
      <span
        ref={anchor}
        className="inline-flex rounded-full"
        {...(isUnavailable
          ? {
              onPointerEnter: () => popup.hover(true),
              onPointerLeave: () => popup.hover(false),
            }
          : {})}
      >
        {control}
      </span>
      {/*
        A popover rather than a tooltip, because it can hold the button that
        opens the type's editor. Opened and closed here rather than by a
        trigger: the type's radio stays the control, and the popup opens on
        hover and on focus as a tooltip would. Focus stays on the radio until
        Tab takes it into the popup.
      */}
      {unavailable !== undefined && (
        <Popover
          open={popup.open}
          onOpenChange={(open, event) => {
            if (open) return;
            if (event.reason === 'escape-key') {
              const focusWasInside =
                popupElement.current?.contains(document.activeElement) === true;
              popup.close();
              if (focusWasInside) returnFocusToInput();
            } else if (event.reason === 'outside-press') {
              // Arrowing onto a native radio dispatches a click on it, which
              // is a press outside the popup that has just opened.
              const { target } = event.event;
              if (
                target instanceof window.Node &&
                anchor.current?.contains(target) === true
              ) {
                return;
              }
              popup.close();
            }
          }}
        >
          <PopoverContent
            ref={popupElement}
            anchor={anchor}
            side="top"
            spacing="sm"
            className="max-w-72 text-sm"
            initialFocus={false}
            finalFocus={false}
            onPointerEnter={() => popup.hover(true)}
            onPointerLeave={() => popup.hover(false)}
            onBlur={(event) => {
              if (
                event.relatedTarget === input.current ||
                event.currentTarget.contains(event.relatedTarget)
              ) {
                return;
              }
              popup.setFocused(false);
            }}
          >
            <PopoverTitle render={<p className="m-0 font-semibold" />}>
              {unavailable.title}
            </PopoverTitle>
            <p className="m-0">{unavailable.reason}</p>
            {edit !== undefined && (
              <Button
                ref={(element: HTMLButtonElement | null) => {
                  editButton.current = element;
                  if (element !== null && focusEditWhenDrawn.current) {
                    focusEditWhenDrawn.current = false;
                    // After the popup is placed, which is when it can take
                    // focus.
                    requestAnimationFrame(() => element.focus());
                  }
                }}
                type="button"
                color="default"
                icon={<Pencil aria-hidden="true" />}
                className="mt-3"
                onKeyDown={editKeyDown}
                onClick={() => {
                  popup.close();
                  edit.open();
                }}
              >
                {edit.label}
              </Button>
            )}
          </PopoverContent>
        </Popover>
      )}
    </>
  );
}

/** One type this control can open the editor of, and what its button says. */
type EditableType = Readonly<{ typeId: string; label: string }>;

/**
 * The button that opens the editor of one type the control holds.
 *
 * Only for a type that is still there to edit. A stored id the codebook no
 * longer describes is shown as the current choice so the researcher can see
 * what they have to repair: there is nothing behind it for an editor to open.
 */
function EditEntityTypeButton({
  entityType,
  typeId,
  label,
  buttonRef,
  onOpen,
}: Readonly<{
  entityType: RuleEntityTarget;
  typeId: string;
  label: string;
  buttonRef: (element: HTMLButtonElement | null) => void;
  onOpen: () => void;
}>) {
  const document = useCodebookSectionDocument(
    useMemo(
      () => ({ entity: entityType, type: typeId }) as const,
      [entityType, typeId],
    ),
  );
  if (document === undefined) return null;
  return (
    <Button
      ref={buttonRef}
      type="button"
      color="default"
      icon={<Pencil aria-hidden="true" />}
      onClick={onOpen}
    >
      {label}
    </Button>
  );
}

/**
 * Making a node or edge type, and changing the ones this control holds.
 *
 * Inside the field rather than beside it, which is Josh's instruction and
 * Architect's own shape (`EntitySelectField` renders its create button and
 * `NewTypeDialog` within the field): a researcher looking for a type that does
 * not exist is looking at exactly this control, and three sections had grown a
 * button of their own to say so while the other five said nothing at all.
 *
 * The type is written to the codebook on its own, under that section's lock,
 * and the stage is pointed at it afterwards as an ordinary unsaved change.
 * Deliberately two acts rather than one: a host keeps the stored protocol
 * valid, and a stage just pointed at a brand-new type has no prompts, no form
 * and no panels for it — an invalid stage, which a host is right to refuse.
 * So the type lands, the stage points at it locally, and the researcher
 * configures it before saving.
 *
 * Which is why the SELECTION goes through the picker's own `select`: it moves
 * the stage exactly as pressing a chip does and costs the stage exactly the
 * same, so it is refused and confirmed by the same rules — a researcher who
 * made a type to use somewhere else, or who realises what it would cost while
 * reading the question, keeps the stage they had and the type they made.
 */
function EntityTypeCodebookControls({
  entityType,
  editableTypes,
  allowCreate = true,
  disabled,
  readOnly,
  select,
  unavailableReason,
}: Readonly<{
  entityType: RuleEntityTarget;
  /** The types the control holds, each with an edit button of its own. */
  editableTypes: readonly EditableType[];
  /** Whether a new type can be made here. */
  allowCreate?: boolean;
  disabled: boolean;
  readOnly: boolean;
  /** See `EntityTypePickerFieldProps`; a type made here is judged by it. */
  unavailableReason?: UnavailableTypeReason;
  /** The picker's own pick, with everything it asks before it lets one through. */
  select: (typeId: string) => Promise<void>;
}>) {
  const intl = useAppIntl();
  const { session, openSession, closeSession, onSessionExited } =
    useDialogSession<CodebookEntityEditorSession>();
  const createTrigger = useRef<HTMLButtonElement>(null);
  const editTriggers = useRef(new Map<string, HTMLButtonElement>());

  /*
    The triggers go when editing does, because an act nobody may start is not
    on offer. An editor already OPEN stays: the name the researcher is typing
    exists nowhere else, and unmounting it with the trigger would throw that
    away without a word — to report something `CodebookEntityEditor` says for
    itself once its save is refused. It takes `readOnly` for exactly this, and
    it is the rule the row dialogs already follow.
  */
  const offerTriggers =
    !readOnly && !disabled && (allowCreate || editableTypes.length > 0);

  return (
    <>
      {offerTriggers && (
        <div className="flex flex-row flex-wrap items-start gap-3">
          {allowCreate && (
            <Button
              ref={createTrigger}
              type="button"
              color="primary"
              icon={<Plus aria-hidden="true" />}
              onClick={() =>
                openSession({
                  key: uuid(),
                  entity: entityType,
                  typeId: createEntityTypeId(),
                  mode: 'create',
                })
              }
            >
              {intl.formatMessage(createEntityLabels[entityType])}
            </Button>
          )}
          {editableTypes.map(({ typeId, label }) => (
            <EditEntityTypeButton
              key={typeId}
              entityType={entityType}
              typeId={typeId}
              label={label}
              buttonRef={(element) => {
                if (element === null) editTriggers.current.delete(typeId);
                else editTriggers.current.set(typeId, element);
              }}
              onOpen={() =>
                openSession({
                  key: uuid(),
                  entity: entityType,
                  typeId,
                  mode: 'edit',
                })
              }
            />
          ))}
        </div>
      )}
      {session !== null && (
        <CodebookEntityEditorDialog
          session={session}
          onClose={closeSession}
          onExitComplete={onSessionExited}
          finalFocus={() =>
            session.mode === 'create'
              ? createTrigger.current
              : 'typeId' in session
                ? (editTriggers.current.get(session.typeId) ?? null)
                : null
          }
          readOnly={readOnly}
          // The selection goes through the picker's own `select`, so it is
          // refused and confirmed by the same rules as pressing a chip. A
          // success arriving after a dismissal would otherwise select a type
          // the researcher never saw arrive, which is why the editor refuses
          // every way out while its save is in flight.
          onCreated={select}
          {...(unavailableReason === undefined ? {} : { unavailableReason })}
        />
      )}
    </>
  );
}

/** Whether `value` is one of the types that are listed. */
const isDefined = (
  options: readonly RuleEntityTypeOption[],
  value: string | undefined,
): boolean => options.some((option) => option.value === value);

type EntityTypeChoicesProps = Pick<
  EntityTypePickerFieldProps,
  | 'id'
  | 'name'
  | 'entityType'
  | 'value'
  | 'onBlur'
  | 'onFocus'
  | 'className'
  | 'aria-describedby'
  | 'aria-invalid'
  | 'aria-labelledby'
  | 'aria-required'
> &
  Readonly<{
    /** The types of the codebook, in its order. */
    options: readonly RuleEntityTypeOption[];
    /** Whether a type that is not listed may only not have arrived yet. */
    stillReading: boolean;
    /** What each edge type's pill draws. */
    edgeTraits: (typeId: string) => EdgeTraits;
    /** Why a type cannot be chosen, or `undefined` while it can be. */
    unavailableReason?: ((typeId: string) => string | undefined) | undefined;
    /** Opens the editor of a type that cannot be chosen. */
    onEdit?: (typeId: string) => void;
    disabled: boolean;
    readOnly: boolean;
    /** Told the input of each type, so that focus can return to it. */
    optionInputs?: RefObject<Map<string, HTMLInputElement>>;
    onSelect: (typeId: string) => void;
    /** Drawn under the types. */
    children?: ReactNode;
    /**
     * Whether this is one of several controls of a field. When it has a problem,
     * it then asks for the focus of a refused save, which would otherwise go to
     * the field's first control.
     */
    isPartOfField?: boolean;
  }>;

/**
 * The choice of one type among those listed, as every type picker draws it.
 * Where the types come from, and what choosing one does, are the picker's.
 */
function EntityTypeChoices({
  id,
  name,
  entityType,
  value,
  'options': definedOptions,
  stillReading,
  edgeTraits,
  unavailableReason,
  onEdit,
  disabled,
  readOnly,
  optionInputs,
  onSelect,
  onBlur,
  onFocus,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-labelledby': ariaLabelledBy,
  'aria-required': ariaRequired,
  isPartOfField = false,
  children,
}: EntityTypeChoicesProps) {
  const intl = useAppIntl();
  const generatedGroupName = useId();
  const groupName = name ?? generatedGroupName;
  const isMissing =
    value !== undefined && value !== '' && !isDefined(definedOptions, value);
  const options =
    isMissing && value !== undefined
      ? [
          ...definedOptions,
          missingTypeOption(value, entityType, stillReading, intl),
        ]
      : definedOptions;

  const unavailableOf = (typeId: string): { unavailable?: Unavailable } => {
    if (isMissing && typeId === value) return {};
    const reason = unavailableReason?.(typeId);
    if (reason === undefined) return {};
    const title = intl.formatMessage(UNAVAILABLE_TITLES[entityType]);
    if (onEdit === undefined) return { unavailable: { title, reason } };
    return {
      unavailable: {
        title,
        reason,
        edit: {
          label: intl.formatMessage(UNAVAILABLE_EDIT_LABELS[entityType]),
          hint: intl.formatMessage(UNAVAILABLE_EDIT_HINTS[entityType]),
          open: () => onEdit(typeId),
        },
      },
    };
  };
  const edgeTraitsOf = (typeId: string): { edgeTraits?: EdgeTraits } =>
    entityType !== 'edge' || (isMissing && typeId === value)
      ? {}
      : { edgeTraits: edgeTraits(typeId) };
  const canTakeFocus = ({ value: typeId }: RuleEntityTypeOption) =>
    !disabled && !(isMissing && typeId === value);
  const errorFocus =
    isPartOfField && ariaInvalid === true
      ? (options.find(
          (option) => option.value === value && canTakeFocus(option),
        ) ?? options.find(canTakeFocus))
      : undefined;

  return (
    <div
      data-name={name}
      onBlur={onBlur}
      onFocus={onFocus}
      className={cx('flex w-full flex-col items-start gap-4', className)}
    >
      <fieldset
        id={id}
        role="radiogroup"
        aria-label={
          ariaLabelledBy === undefined ? GROUP_LABELS[entityType] : undefined
        }
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-required={ariaRequired}
        aria-readonly={readOnly || undefined}
        disabled={disabled}
        className={cx(
          'bg-input text-input-contrast flex w-full min-w-0 flex-col items-start rounded border-2 p-4',
          ariaInvalid === true && 'border-destructive',
          disabled && 'opacity-50',
        )}
      >
        {options.length === 0 ? (
          <p className="w-full py-6 text-center text-sm text-current/70 italic">
            {intl.formatMessage(EMPTY_MESSAGES[entityType])}
          </p>
        ) : (
          <div className="flex flex-row flex-wrap justify-start gap-3">
            {options.map((option) => (
              <EntityOption
                key={option.value}
                option={option}
                entityType={entityType}
                groupName={groupName}
                checked={value === option.value}
                // The dangling reference is shown as the current choice, not
                // offered as one: it names nothing the interview could match,
                // so it cannot be chosen again once it has been replaced.
                disabled={disabled || (isMissing && value === option.value)}
                readOnly={readOnly}
                {...edgeTraitsOf(option.value)}
                {...unavailableOf(option.value)}
                takesErrorFocus={option === errorFocus}
                inputRef={(element) => {
                  if (element === null) {
                    optionInputs?.current.delete(option.value);
                  } else optionInputs?.current.set(option.value, element);
                }}
                onSelect={() => onSelect(option.value)}
              />
            ))}
          </div>
        )}
      </fieldset>
      {isMissing && (
        <p className="text-destructive-ink text-sm">
          {intl.formatMessage(messages.missingType)}
        </p>
      )}
      {children}
    </div>
  );
}

/**
 * Picks one node or edge type from the protocol's codebook.
 *
 * The types are subscribed to here, in the control that reads them, so a
 * section mounting this never carries a codebook prop, a selector, or a stage
 * path — and a type a collaborator adds or deletes while the editor is open
 * appears or disappears here without the section doing anything.
 *
 * Making a type, and changing the one the stage holds, are offered here too —
 * see `EntityTypeCodebookControls`. `allowCodebookEditing` withdraws both for
 * a caller that must not offer them.
 *
 * Whether a change may happen, and what it costs, are the SECTION's to decide:
 * it passes `blockChangeReason` and `confirmChange`. What this control owns is
 * when the question is put — before the value moves, so nothing has to be put
 * back — and that the answer is re-judged against the protocol as it stands
 * when it arrives.
 *
 * Labelling belongs to the surrounding field; pass `label`/`hint` to the
 * `Field` that renders this.
 */
export default function EntityTypePickerField({
  name,
  entityType,
  value,
  onChange,
  confirmChange,
  blockChangeReason,
  allowCodebookEditing = true,
  unavailableReason,
  editUnavailableTypes = true,
  disabled = false,
  readOnly: readOnlyProp = false,
  ...props
}: EntityTypePickerFieldProps) {
  const { readOnly: sessionReadOnly } = useStageEditorForm();
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const confirmEntityTypeChange = useConfirmEntityTypeChange();
  const refuseUneditableChange = useRefuseUneditableChange();
  const readOnly = readOnlyProp || sessionReadOnly;

  /**
   * A pick, held back until the researcher has agreed to what it costs.
   *
   * Asked HERE, before the value moves, rather than by whatever watches it
   * afterwards: a watcher would have to put the picker back, and would be
   * asking about a change the researcher can already see on screen. The shape
   * Architect has always used (`NodeType`'s `promptBeforeChange`).
   *
   * Asked whatever the picker is currently showing. "The stage has no type
   * yet" is not the same as "the stage has nothing to lose": a filter written
   * before the type was picked is thrown away by the first choice exactly as
   * it is by a later change, and a guard keyed on the value would let that one
   * through in silence. `confirmChange` is where the loss is judged, and it
   * already returns nothing to ask when there is nothing to lose.
   */
  /**
   * What a refusal is judged against, kept live.
   *
   * Asked once before the question is put and again after it is answered, and
   * the second reading has to be the CURRENT one: a confirmation is awaited,
   * so the handler that resumes is a closure from the render that put the
   * question. Read from that closure, a dependency a collaborator created
   * while the researcher was reading the question — a narrative pedigree
   * pointed at this stage, say — would be invisible, and the confirmed change
   * would go through against a refusal the latest render is already showing.
   * The same seam the pedigree's own slot gate reads its live inputs through.
   *
   * Whether this control accepts input at all is read the same way and for the
   * same reason. A field of a read-only editor arrives `disabled`
   * (`FieldsDisabled` decides that for every field, so no section has to), and a
   * section can withdraw its own list while the question stands: the chips the
   * researcher is answering about are already out of reach behind the dialog,
   * and the closure resuming under them must not write what they can no longer
   * choose.
   */
  const judgeAgainst = useLatest({
    blockChangeReason,
    value,
    readOnly,
    disabled,
  });

  const refuseBlockedChange = (nextType: string): boolean => {
    const { blockChangeReason: reason, value: current } = judgeAgainst();
    if (
      reason === undefined ||
      current === undefined ||
      current === '' ||
      nextType === current
    ) {
      return false;
    }
    void openDialog({
      type: 'acknowledge',
      intent: 'warning',
      title: intl.formatMessage(BLOCKED_TITLES[entityType]),
      description: reason,
      actions: {
        primary: {
          label: intl.formatMessage(commonMessages.continue),
          value: true,
        },
      },
    });
    return true;
  };

  /**
   * One pick, wherever it came from.
   *
   * A promise rather than a fire-and-forget, because a type created from
   * inside this control is selected through here too, and the dialog it was
   * created in has to stay open until the question this raises is answered.
   */
  const select = async (nextType: string): Promise<void> => {
    // Refused before it is confirmed: a change that may not happen at all is
    // not one to ask about, and asking first would offer the researcher a
    // choice the next dialog takes back.
    if (refuseBlockedChange(nextType)) return;
    const question = confirmChange?.();
    if (question === undefined) {
      onChange?.(nextType);
      return;
    }
    // The target is handed over with the question, so the shared confirm
    // refuses a "yes" whose type a collaborator has deleted in the meantime
    // — and refuses it wherever a confirmed type change is applied, not only
    // here.
    if (
      !(await confirmEntityTypeChange(question, {
        entityType,
        typeId: nextType,
      }))
    )
      return;
    // And on this control as it stands now. The stage's own read-only is
    // answered inside the confirm above, for every caller of it; what is
    // left here is this picker's reading of itself, which a section can
    // withdraw on its own.
    const live = judgeAgainst();
    if (refuseUneditableChange(live.readOnly || live.disabled)) return;
    // Asked AGAIN, on the protocol as it stands now. The researcher has
    // agreed to what this change costs their stage, which is a different
    // question from whether it may happen at all — and the answer to the
    // second one can have changed while they were reading the first.
    if (refuseBlockedChange(nextType)) return;
    onChange?.(nextType);
  };

  // The types themselves rather than the whole protocol: this control needs
  // each type's name and look and nothing else, so an edit inside a stage is
  // not a reason to redraw the chips.
  const summaries = useEntityTypes(entityType);
  const definedOptions = useTypeOptions(summaries, entityType);
  const stillReading = useProtocolReading().status === 'reading';
  const { codebook } = useProtocolContext();

  const edgeTraits = useEdgeTraits();
  const typeEditor = useDialogSession<CodebookEntityEditorSession>();
  const optionInputs = useRef(new Map<string, HTMLInputElement>());
  const editUnavailable =
    allowCodebookEditing && editUnavailableTypes && !disabled && !readOnly;
  const holdsDefinedType = isDefined(definedOptions, value);

  return (
    <EntityTypeChoices
      {...props}
      name={name}
      entityType={entityType}
      value={value}
      options={definedOptions}
      stillReading={stillReading}
      edgeTraits={edgeTraits}
      unavailableReason={(typeId) => unavailableReason?.(typeId, codebook)}
      {...(editUnavailable && {
        onEdit: (typeId) =>
          typeEditor.openSession({
            key: uuid(),
            entity: entityType,
            typeId,
            mode: 'edit',
          }),
      })}
      disabled={disabled}
      readOnly={readOnly}
      optionInputs={optionInputs}
      onSelect={(typeId) => void select(typeId)}
    >
      {typeEditor.session !== null && (
        <CodebookEntityEditorDialog
          session={typeEditor.session}
          onClose={typeEditor.closeSession}
          onExitComplete={typeEditor.onSessionExited}
          finalFocus={() =>
            typeEditor.session !== null && 'typeId' in typeEditor.session
              ? (optionInputs.current.get(typeEditor.session.typeId) ?? null)
              : null
          }
          readOnly={readOnly}
        />
      )}
      {allowCodebookEditing && (
        <EntityTypeCodebookControls
          entityType={entityType}
          editableTypes={
            holdsDefinedType && value !== undefined
              ? [
                  {
                    typeId: value,
                    label: intl.formatMessage(editEntityLabels[entityType]),
                  },
                ]
              : []
          }
          disabled={disabled}
          readOnly={readOnly}
          select={select}
          {...(unavailableReason === undefined ? {} : { unavailableReason })}
        />
      )}
    </EntityTypeChoices>
  );
}

export type CodebookTypePickerFieldProps = CreateFormFieldProps<
  string,
  'div',
  {
    entityType: RuleEntityTarget;
    /** Whose types are listed. */
    codebook: Readonly<Codebook>;
    /** See `EntityTypePickerFieldProps`. */
    unavailableReason?: (typeId: string) => string | undefined;
    /**
     * Whether the codebook is still being read, so that a type that it does
     * not have may only not have arrived yet.
     */
    stillReading?: boolean;
    /**
     * Whether this is one of several controls of a field. When it has a problem,
     * it then asks for the focus of a refused save, which would otherwise go to
     * the field's first control.
     */
    isPartOfField?: boolean;
  }
>;

/**
 * `EntityTypePickerField` for a control that is given a codebook, with or
 * without a `ProtocolBuilder` above it: the same choice of types, none of which
 * can be made or changed here.
 */
export function CodebookTypePickerField({
  entityType,
  codebook,
  stillReading = false,
  onChange,
  disabled = false,
  readOnly = false,
  ...props
}: CodebookTypePickerFieldProps) {
  const intl = useAppIntl();
  const stageForm = useContext(StageEditorFormContext);
  const summaries = codebookTypes(codebook, entityType);
  return (
    <NodeShapeSvgs
      assets={summaries.flatMap(({ customShapes }) =>
        shapeAssetIds(customShapes),
      )}
    >
      {(shapeSvgs, pendingShapes) => (
        <EntityTypeChoices
          {...props}
          entityType={entityType}
          options={summaries.map((summary) =>
            typeOption(summary, entityType, shapeSvgs, pendingShapes),
          )}
          stillReading={stillReading}
          edgeTraits={(typeId) => describedEdgeTraits(codebook, typeId, intl)}
          disabled={disabled}
          readOnly={readOnly || stageForm?.readOnly === true}
          onSelect={(typeId) => onChange?.(typeId)}
        />
      )}
    </NodeShapeSvgs>
  );
}

/**
 * One node type drawn as its chip, for a place that shows a type without
 * offering it as a choice. Nothing for a type that the codebook does not have.
 *
 * `glyph` draws the type's shape and colour alone, with no label, for a place
 * that writes the type's name beside it.
 */
export function NodeTypeChip({
  typeId,
  size = 'sm',
  glyph = false,
}: Readonly<{
  typeId: string;
  size?: 'xxs' | 'xs' | 'sm';
  glyph?: boolean;
}>) {
  const summaries = useEntityTypes('node');
  const summary = summaries.find((candidate) => candidate.id === typeId);
  const assets = shapeAssetIds(summary?.customShapes);
  const shapeSvgs = useNodeShapeSvgs(assets);
  const pendingShapes = usePendingNodeShapes(assets);
  const option = useMemo(() => {
    if (summary === undefined) return undefined;
    const drawn = typeOption(summary, 'node', shapeSvgs, pendingShapes);
    return glyph && typeof drawn.shape === 'object'
      ? { ...drawn, shape: { svg: withoutLabelPlate(drawn.shape.svg) } }
      : drawn;
  }, [glyph, pendingShapes, shapeSvgs, summary]);
  if (option === undefined) return null;
  return (
    <Node
      label={glyph ? '' : option.label}
      color={asNodeColor(option.color)}
      shape={option.shape}
      size={size}
      loading={option.loading === true}
      presentational
    />
  );
}

/**
 * The node and edge members of the subject union.
 *
 * An ego subject carries no type, so it has nothing for this control to pick;
 * a stage whose subject is ego says so by having no subject section at all.
 */
export type EntitySubject = Exclude<StageSubject, { entity: 'ego' }>;

/**
 * The subject a picked type stands for, or nothing at all.
 *
 * Written out per entity rather than assembled from `entityType`: the subject
 * union discriminates on `entity`, and a computed discriminant would only be a
 * subject after a cast.
 *
 * A picker that hands back nothing leaves the stage with NO subject, never
 * with a subject whose type is empty. The schema has one spelling for absent —
 * the key is not there — and `{entity: 'node', types: ['']}` is a configured
 * subject pointing at a type that does not exist, which every section reading
 * the subject would believe in.
 */
export function entitySubject(
  entityType: EntitySubject['entity'],
  typeId: string | undefined,
): EntitySubject | undefined {
  if (typeId === undefined || typeId === '') return undefined;
  return entityType === 'node'
    ? { entity: 'node', types: [typeId] }
    : { entity: 'edge', type: typeId };
}

/**
 * The one type a subject names, for a picker of `entityType` that offers one.
 * A node subject listing several types names none, and neither does a
 * subject of the other entity.
 */
function pickedSubjectType(
  entityType: EntitySubject['entity'],
  subject: EntitySubject | undefined,
): string | undefined {
  if (entityType === 'edge') {
    return subject?.entity === 'edge' ? subject.type : undefined;
  }
  // The value is the stage draft's, which a draft saved before it was
  // checked can hold in any shape.
  const types = draftSubjectNodeTypes(subject);
  return types?.length === 1 ? types[0] : undefined;
}

/**
 * The node types a stage that may show several is about, in the order they
 * were ticked.
 *
 * A tick box per type rather than a radio: adding a type keeps everything
 * the stage already says about the others, so it asks nothing, and removing
 * one asks first only when the stage describes that type (`confirmRemoval`).
 * The first type of a stage that has none is the change a single-type picker
 * makes, and asks what it asks (`confirmChange`). Removing the last type
 * costs what that change costs, but asks in words of its own
 * (`confirmLastRemoval`), since no other type is being chosen.
 */
function NodeTypesPicker({
  id,
  name,
  types,
  onChange,
  onBlur,
  onFocus,
  confirmChange,
  confirmRemoval,
  confirmLastRemoval,
  refuseRemoval,
  blockChangeReason,
  unavailableReason,
  allowCreate = true,
  disabled,
  readOnly: readOnlyProp,
  className,
  ariaDescribedBy,
  ariaInvalid,
  ariaLabelledBy,
}: Readonly<{
  id?: string;
  name?: string;
  types: readonly string[];
  /** See `NodeTypeListPickerFieldProps`. */
  unavailableReason?: (typeId: string) => string | undefined;
  /** Whether a new node type can be made here. */
  allowCreate?: boolean;
  onChange: (types: readonly string[]) => void;
  onBlur?: EntitySubjectPickerFieldProps['onBlur'];
  onFocus?: EntitySubjectPickerFieldProps['onFocus'];
  confirmChange?: () => EntityTypeChangeConfirmation | undefined;
  confirmRemoval?: (typeId: string) => EntityTypeChangeConfirmation | undefined;
  confirmLastRemoval?: () => EntityTypeChangeConfirmation | undefined;
  refuseRemoval?: (
    typeId: string,
    remaining: readonly string[],
  ) => EntityTypeRemovalRefusal | undefined;
  blockChangeReason?: string;
  disabled: boolean;
  readOnly: boolean;
  className?: string;
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  ariaLabelledBy?: string;
}>) {
  const { readOnly: sessionReadOnly } = useStageEditorForm();
  const intl = useAppIntl();
  const { confirm, openDialog } = useDialog();
  const refuseUneditableChange = useRefuseUneditableChange();
  const readOnly = readOnlyProp || sessionReadOnly;
  const live = useLatest({ types, readOnly, disabled, blockChangeReason });

  const summaries = useEntityTypes('node');
  const definedOptions = useTypeOptions(summaries, 'node');
  const stillReading = useProtocolReading().status === 'reading';
  const missing = types.filter(
    (type) => !definedOptions.some((option) => option.value === type),
  );
  const options = [
    ...definedOptions,
    ...missing.map((type) =>
      missingTypeOption(type, 'node', stillReading, intl),
    ),
  ];

  const refuseBlockedChange = (): boolean => {
    const { blockChangeReason: reason, types: current } = live();
    if (reason === undefined || current.length === 0) return false;
    void openDialog({
      type: 'acknowledge',
      intent: 'warning',
      title: intl.formatMessage(BLOCKED_TITLES.node),
      description: reason,
      actions: {
        primary: {
          label: intl.formatMessage(commonMessages.continue),
          value: true,
        },
      },
    });
    return true;
  };

  // Asked, and the answer judged, against the stage as it stands when the
  // question is answered.
  const askFirst = async (
    question: EntityTypeChangeConfirmation | undefined,
  ): Promise<boolean> => {
    if (question === undefined) return true;
    const confirmed = await confirm({
      title: question.title,
      description: question.description,
      confirmLabel: question.confirmLabel,
      intent: 'warning',
      onConfirm: () => undefined,
    });
    if (confirmed !== true) return false;
    const latest = live();
    return !refuseUneditableChange(latest.readOnly || latest.disabled);
  };

  const add = async (typeId: string): Promise<void> => {
    if (refuseBlockedChange()) return;
    if (live().types.length === 0 && !(await askFirst(confirmChange?.()))) {
      return;
    }
    const current = live().types;
    if (!current.includes(typeId)) onChange([...current, typeId]);
  };

  const refuseNeededType = (typeId: string): boolean => {
    const current = live().types;
    if (current.length <= 1) return false;
    const refusal = refuseRemoval?.(
      typeId,
      current.filter((type) => type !== typeId),
    );
    if (refusal === undefined) return false;
    void openDialog({
      type: 'acknowledge',
      intent: 'warning',
      title: refusal.title,
      description: refusal.description,
      actions: {
        primary: {
          label: intl.formatMessage(commonMessages.continue),
          value: true,
        },
      },
    });
    return true;
  };

  const remove = async (typeId: string): Promise<void> => {
    if (refuseBlockedChange()) return;
    if (refuseNeededType(typeId)) return;
    const question =
      live().types.length === 1
        ? confirmLastRemoval?.()
        : confirmRemoval?.(typeId);
    if (!(await askFirst(question))) return;
    onChange(live().types.filter((type) => type !== typeId));
  };

  return (
    <div
      data-name={name}
      onBlur={onBlur}
      onFocus={onFocus}
      className={cx('flex w-full flex-col items-start gap-4', className)}
    >
      {/*
        A `<fieldset>` is `role="group"`, which allows neither `aria-readonly`
        nor `aria-required`: each tick box carries the read-only state, and
        the field's required marker and description say the answer is needed.
      */}
      <fieldset
        id={id}
        aria-label={
          ariaLabelledBy === undefined ? GROUP_LABELS.node : undefined
        }
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        disabled={disabled}
        className={cx(
          'bg-input text-input-contrast flex w-full min-w-0 flex-col items-start rounded border-2 p-4',
          ariaInvalid === true && 'border-destructive',
          disabled && 'opacity-50',
        )}
      >
        {options.length === 0 ? (
          <p className="w-full py-6 text-center text-sm text-current/70 italic">
            {intl.formatMessage(EMPTY_MESSAGES.node)}
          </p>
        ) : (
          <div className="flex flex-row flex-wrap justify-start gap-3">
            {options.map((option) => {
              const checked = types.includes(option.value);
              const reason = unavailableReason?.(option.value);
              return (
                <EntityOption
                  key={option.value}
                  option={option}
                  entityType="node"
                  multiple
                  checked={checked}
                  disabled={disabled}
                  readOnly={readOnly}
                  {...(reason === undefined
                    ? {}
                    : {
                        unavailable: {
                          title: intl.formatMessage(UNAVAILABLE_TITLES.node),
                          reason,
                        },
                      })}
                  onSelect={() =>
                    void (checked ? remove(option.value) : add(option.value))
                  }
                />
              );
            })}
          </div>
        )}
      </fieldset>
      {missing.length > 0 && (
        <p className="text-destructive-ink text-sm">
          {intl.formatMessage(messages.missingType)}
        </p>
      )}
      <EntityTypeCodebookControls
        entityType="node"
        editableTypes={[]}
        allowCreate={allowCreate}
        disabled={disabled}
        readOnly={readOnly}
        select={add}
      />
    </div>
  );
}

export type EntitySubjectPickerFieldProps = CreateFormFieldProps<
  EntitySubject,
  'div',
  {
    entityType: EntitySubject['entity'];
    /** See `EntityTypePickerFieldProps`. */
    confirmChange?: () => EntityTypeChangeConfirmation | undefined;
    /** See `EntityTypePickerFieldProps`. */
    blockChangeReason?: string;
    /** See `EntityTypePickerFieldProps`. Not asked of several ticked types. */
    unavailableReason?: UnavailableTypeReason;
    /** See `EntityTypePickerFieldProps`. Not asked of several ticked types. */
    editUnavailableTypes?: boolean;
    /**
     * Several node types may be ticked, for a stage that can show more than
     * one. Only a node subject lists several.
     */
    multiple?: boolean;
    /**
     * What to ask before one of several ticked types is removed, or
     * `undefined` to remove it without asking.
     */
    confirmRemoval?: (
      typeId: string,
    ) => EntityTypeChangeConfirmation | undefined;
    /**
     * What to ask before the last ticked type is removed, which resets the
     * stage, or `undefined` to remove it without asking.
     */
    confirmLastRemoval?: () => EntityTypeChangeConfirmation | undefined;
    /**
     * Why one of several ticked types may not be removed, given the types
     * that would be left, or `undefined` while it may. Asked before
     * `confirmRemoval`.
     */
    refuseRemoval?: (
      typeId: string,
      remaining: readonly string[],
    ) => EntityTypeRemovalRefusal | undefined;
  }
>;

/**
 * A stage's `subject`, picked from the protocol's own codebook.
 *
 * The schema stores a node subject as `{entity, types}` and an edge subject
 * as `{entity, type}`, while the picker speaks
 * bare type ids, and the Fresco form store has no `format`/`parse` seam of its
 * own — so this is where the two are bridged, once, rather than in every
 * section that owns a subject.
 */
export function EntitySubjectPickerField({
  value,
  onChange,
  entityType,
  multiple = false,
  confirmRemoval,
  confirmLastRemoval,
  refuseRemoval,
  ...props
}: EntitySubjectPickerFieldProps) {
  if (multiple && entityType === 'node') {
    return (
      <NodeTypesPicker
        {...(props.id === undefined ? {} : { id: props.id })}
        {...(props.name === undefined ? {} : { name: props.name })}
        types={draftSubjectNodeTypes(value) ?? []}
        onChange={(types) =>
          onChange?.(
            types.length === 0
              ? undefined
              : { entity: 'node', types: [...types] },
          )
        }
        onBlur={props.onBlur}
        onFocus={props.onFocus}
        confirmChange={props.confirmChange}
        confirmRemoval={confirmRemoval}
        confirmLastRemoval={confirmLastRemoval}
        refuseRemoval={refuseRemoval}
        blockChangeReason={props.blockChangeReason}
        disabled={props.disabled ?? false}
        readOnly={props.readOnly ?? false}
        className={props.className}
        ariaDescribedBy={props['aria-describedby']}
        ariaInvalid={props['aria-invalid'] === true}
        ariaLabelledBy={props['aria-labelledby']}
      />
    );
  }
  return (
    <EntityTypePickerField
      {...props}
      entityType={entityType}
      value={pickedSubjectType(entityType, value)}
      onChange={(nextType) => onChange?.(entitySubject(entityType, nextType))}
    />
  );
}

export type NodeTypeListPickerFieldProps = CreateFormFieldProps<
  string[],
  'div',
  {
    /**
     * Why a type cannot be ticked, shown in the popup over it, or `undefined`
     * while it can be. A ticked type with a reason can still be unticked.
     */
    unavailableReason?: (typeId: string) => string | undefined;
  }
>;

/**
 * Several node types, ticked from the codebook's, for a setting that names
 * some of a stage's node types rather than the stage's subject. No type can be
 * made or edited here.
 */
export function NodeTypeListPickerField({
  value,
  onChange,
  unavailableReason,
  ...props
}: NodeTypeListPickerFieldProps) {
  return (
    <NodeTypesPicker
      {...(props.id === undefined ? {} : { id: props.id })}
      {...(props.name === undefined ? {} : { name: props.name })}
      types={value ?? []}
      onChange={(types) => onChange?.([...types])}
      onBlur={props.onBlur}
      onFocus={props.onFocus}
      {...(unavailableReason === undefined ? {} : { unavailableReason })}
      allowCreate={false}
      disabled={props.disabled ?? false}
      readOnly={props.readOnly ?? false}
      className={props.className}
      ariaDescribedBy={props['aria-describedby']}
      ariaInvalid={props['aria-invalid'] === true}
      ariaLabelledBy={props['aria-labelledby']}
    />
  );
}
