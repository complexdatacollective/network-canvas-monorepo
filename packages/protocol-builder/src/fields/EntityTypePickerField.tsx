import { Funnel, Pencil, Plus } from 'lucide-react';
import {
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { v4 as uuid } from 'uuid';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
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
  createEntityTypeId,
  type ColorReference,
  EdgeColorSequence,
  NodeColorSequence as NodeColorReferences,
  type StageSubject,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';
import {
  getEndpointRules,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';

import CodebookEntityEditorDialog, {
  createEntityLabels,
  editEntityLabels,
  type CodebookEntityEditorSession,
} from '../codebook/components/CodebookEntityEditorDialog.tsx';
import { shapeAssetIds } from '../codebook/customShapes.ts';
import type { EdgeRulesCodebook } from '../codebook/edgeTypeDraft.ts';
import { useCodebookSectionDocument } from '../codebook/useCodebookVariableEdits.ts';
import { useNodeShapeSvgs } from '../codebook/useNodeShapeSvgs.ts';
import { READ_ONLY_MESSAGE } from '../form/readOnlyRefusal.ts';
import { useStageEditorForm } from '../form/stageEditorContext.ts';
import { protocolColor } from '../protocolColor.ts';
import {
  codebookLabel,
  DEFAULT_EDGE_COLOR,
  DEFAULT_NODE_COLOR,
  type RuleEntityTarget,
  type RuleEntityTypeOption,
} from '../rules/ruleCodebook.ts';
import { draftSubjectNodeTypes } from '../sections/useStageSubject.ts';
import { useEntityTypes, type EntityTypeSummary } from '../state/hooks.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { useLatest } from '../state/useLatest.ts';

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

type OfferType = (typeId: string, codebook: EdgeRulesCodebook) => boolean;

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
     * Whether a type of the codebook is offered here. The type the control
     * holds is shown whatever this answers, so a choice that no longer fits
     * is visible rather than silently unselected.
     *
     * Judged against the `codebook` it is handed rather than the protocol's
     * own, because an edge type made from inside this control is judged by
     * it too, as the editor describes it, before it is saved.
     */
    offerType?: OfferType;
    /**
     * Why a type of the codebook cannot be chosen here, or `undefined` while
     * it can be. A type with a reason is still shown, faded, and can be
     * reached from the keyboard; it shows the reason in a tooltip and gives
     * it to screen readers, and choosing it does nothing. A type made from
     * inside this control is not saved while it has a reason.
     *
     * Judged against the `codebook` it is handed, for the reason `offerType`
     * is.
     */
    unavailableReason?: UnavailableTypeReason;
    /** A line shown under the chip of each type that is offered. */
    describeType?: DescribeType;
    /**
     * Shows the types that `offerType` does not offer in a group of their
     * own, where they cannot be picked, each with the reason and a button that
     * opens its editor. Without it, a type that is not offered is not shown.
     */
    unofferedTypes?: UnofferedTypesWording;
  }
>;

type DescribeType = (
  typeId: string,
  codebook: EdgeRulesCodebook,
) => string | undefined;

type UnavailableTypeReason = (
  typeId: string,
  codebook: EdgeRulesCodebook,
) => string | undefined;

type UnofferedTypesWording = Readonly<{
  /** What the group of types that cannot be picked is called. */
  title: string;
  /** Why one type cannot be picked here. */
  reason: (typeId: string, codebook: EdgeRulesCodebook) => string;
  /** What the button that opens a type's editor says. */
  editLabel: string;
  /** The button's accessible name, which names the type. */
  editName: (typeLabel: string) => string;
}>;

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
    ? (EdgeColorSequence.find((candidate) => candidate === color) ??
      DEFAULT_EDGE_COLOR)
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
): RuleEntityTypeOption => ({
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
 * What screen readers read after the name of an edge type in the picker. The
 * pill shows the same facts as a drawing: a line or an arrow between two
 * endpoints, and a funnel when the type has allowed connections.
 */
const edgeTypeMessages = defineMessages({
  directedAnyPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeDirectedAnyPair',
    defaultMessage: 'Directed. Connects any two node types.',
    description:
      'Read by screen readers after the name of an edge type in an edge type picker in Architect, when the edge type is directed and has no allowed connections. Directed means that each edge goes from a source node to a target node. Read by the researcher designing the stage.',
  },
  undirectedAnyPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeUndirectedAnyPair',
    defaultMessage: 'Undirected. Connects any two node types.',
    description:
      'Read by screen readers after the name of an edge type in an edge type picker in Architect, when the edge type is undirected and has no allowed connections. Undirected means that its edges have no direction. Read by the researcher designing the stage.',
  },
  directedPairs: {
    id: 'protocolBuilder.entitySelect.edgeTypeDirectedPairs',
    defaultMessage: 'Directed. Allowed connections: {pairs}.',
    description:
      'Read by screen readers after the name of a directed edge type in an edge type picker in Architect. pairs is the list of the pairs of node types that the edge type may connect, each written as “Person to Organisation”. Allowed connections is the name of a section in the edge type editor, and must match its translation. Read by the researcher designing the stage.',
  },
  undirectedPairs: {
    id: 'protocolBuilder.entitySelect.edgeTypeUndirectedPairs',
    defaultMessage: 'Undirected. Allowed connections: {pairs}.',
    description:
      'Read by screen readers after the name of an undirected edge type in an edge type picker in Architect. pairs is the list of the pairs of node types that the edge type may connect, each written as “between Person and Organisation”. Allowed connections is the name of a section in the edge type editor, and must match its translation. Read by the researcher designing the stage.',
  },
  directedPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeDirectedPair',
    defaultMessage: '{source} to {target}',
    description:
      'One allowed connection of a directed edge type, read by screen readers in an edge type picker in Architect. source and target are node type names typed by the researcher, for example “Person to Organisation”: edges of this type go from a node of the first type to a node of the second.',
  },
  undirectedPair: {
    id: 'protocolBuilder.entitySelect.edgeTypeUndirectedPair',
    defaultMessage: 'between {first} and {second}',
    description:
      'One allowed connection of an undirected edge type, read by screen readers in an edge type picker in Architect. first and second are node type names typed by the researcher, for example “between Person and Organisation”.',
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
    defaultMessage: 'This node type cannot be chosen here',
    description:
      'Title of the popup over a node type that is shown faded in a node type picker in Architect, because it cannot be chosen in this place. The reason is shown under the title. A node type is a kind of network member the study records, such as a person or a place.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeTypeUnavailableTitle',
    defaultMessage: 'This edge type cannot be chosen here',
    description:
      'Title of the popup over an edge type that is shown faded in an edge type picker in Architect, because it cannot be chosen in this place, for example because its allowed connections do not fit the node types on the stage. The reason is shown under the title. An edge type is a kind of relationship between two network members, such as a friendship.',
  },
}) satisfies Record<RuleEntityTarget, MessageDescriptor>;

/**
 * The button in that popup that opens the type's editor, where the researcher
 * can change what stops the type from being chosen. It names the type, because
 * it is read away from the pill it belongs to.
 */
const UNAVAILABLE_EDIT_LABELS = defineMessages({
  node: {
    id: 'protocolBuilder.entitySelect.nodeTypeUnavailableEdit',
    defaultMessage: 'Edit the node type {nodeType}',
    description:
      'Button in the popup over a node type that cannot be chosen in a node type picker in Architect. It opens the editor of that node type, where the researcher can change what stops it from being chosen. nodeType is the name of the node type, typed by the researcher. Styled as a link.',
  },
  edge: {
    id: 'protocolBuilder.entitySelect.edgeTypeUnavailableEdit',
    defaultMessage: 'Edit the edge type {edgeType}',
    description:
      'Button in the popup over an edge type that cannot be chosen in an edge type picker in Architect. It opens the editor of that edge type, where the researcher can change its allowed connections or its direction. edgeType is the name of the edge type, typed by the researcher. Styled as a link.',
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
  const { readOnly, reportRefusedWrite } = useStageEditorForm();
  const liveReadOnly = useLatest(readOnly);

  return useCallback(
    (controlUneditable = false) => {
      if (!liveReadOnly() && !controlUneditable) return false;
      reportRefusedWrite(READ_ONLY_MESSAGE);
      return true;
    },
    [liveReadOnly, reportRefusedWrite],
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

/** Custom properties the edge chip tints itself through. */
type EdgeChipStyle = CSSProperties & { '--edge-color'?: string };

/**
 * An edge drawn between two endpoints: a line in the type's colour, or an
 * arrow for a directed type. The arrow points along the reading order, so it
 * turns round in a right-to-left layout.
 */
function EdgeGlyph({ hasDirection }: Readonly<{ hasDirection: boolean }>) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 44 20"
      className={cx(
        'me-3 h-5 w-11 shrink-0 overflow-visible',
        hasDirection && 'rtl:-scale-x-100',
      )}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g className="stroke-(--edge-color)" strokeWidth={2.5}>
        <line x1={9} y1={10} x2={hasDirection ? 33 : 35} y2={10} />
        {hasDirection && <polyline points="28,5 33,10 28,15" />}
      </g>
      <circle cx={4.5} cy={10} r={4.5} fill="currentColor" />
      <circle cx={39.5} cy={10} r={4.5} fill="currentColor" />
    </svg>
  );
}

/**
 * What an edge type's pill shows about the type, besides its name and colour.
 */
type EdgeTraits = Readonly<{
  hasDirection: boolean;
  /** Whether allowed connections limit the node types that it connects. */
  allowedConnections: boolean;
}>;

function EdgeChip({
  label,
  color,
  selected,
  traits,
}: Readonly<{
  label: string;
  color: ColorReference;
  selected: boolean;
  traits: EdgeTraits;
}>) {
  const chipStyle: EdgeChipStyle = { '--edge-color': protocolColor(color) };

  return (
    <span
      className={cx(
        'bg-surface-2 text-surface-2-contrast relative flex flex-row items-center rounded-full border-4 py-2.5 ps-5',
        traits.allowedConnections ? 'pe-4' : 'pe-5',
        selected ? 'border-(--edge-color)' : 'border-transparent',
      )}
      style={chipStyle}
    >
      <EdgeGlyph hasDirection={traits.hasDirection} />
      {/* The researcher's name for the type reads in its own direction. */}
      <span dir="auto" className="text-match-parent">
        {label}
      </span>
      {traits.allowedConnections && (
        <span
          aria-hidden
          className="ms-3 flex size-5 shrink-0 items-center justify-center rounded-full bg-(--edge-color)"
        >
          <Funnel
            className="text-surface-2 size-3"
            fill="currentColor"
            strokeWidth={3}
          />
        </span>
      )}
    </span>
  );
}

/** An edge type's traits, and the sentence that states them for screen readers. */
type DescribedEdgeTraits = EdgeTraits & Readonly<{ description: string }>;

/** A type the codebook no longer has, drawn with a plain line and no funnel. */
const UNKNOWN_EDGE_TRAITS: EdgeTraits = {
  hasDirection: false,
  allowedConnections: false,
};

/**
 * Reads an edge type's direction and allowed connections from the protocol's
 * codebook, as the pill draws them and as screen readers read them.
 */
function useEdgeTraits(): (typeId: string) => DescribedEdgeTraits {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  return useCallback(
    (typeId: string) => {
      const hasDirection = isDirectedEdgeType(codebook, typeId);
      const rules = getEndpointRules(codebook, typeId);
      const nodeTypeName = (type: string) =>
        codebookLabel(
          codebook.node !== undefined && Object.hasOwn(codebook.node, type)
            ? codebook.node[type]?.name
            : undefined,
          type,
        );
      if (rules === undefined) {
        return {
          hasDirection,
          allowedConnections: false,
          description: intl.formatMessage(
            hasDirection
              ? edgeTypeMessages.directedAnyPair
              : edgeTypeMessages.undirectedAnyPair,
          ),
        };
      }
      const pairs = intl.formatList(
        rules.map(({ sourceType, targetType }) =>
          hasDirection
            ? intl.formatMessage(edgeTypeMessages.directedPair, {
                source: nodeTypeName(sourceType),
                target: nodeTypeName(targetType),
              })
            : intl.formatMessage(edgeTypeMessages.undirectedPair, {
                first: nodeTypeName(sourceType),
                second: nodeTypeName(targetType),
              }),
        ),
        { type: 'unit' },
      );
      return {
        hasDirection,
        allowedConnections: true,
        description: intl.formatMessage(
          hasDirection
            ? edgeTypeMessages.directedPairs
            : edgeTypeMessages.undirectedPairs,
          { pairs },
        ),
      };
    },
    [codebook, intl],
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
  description,
  edgeTraits,
  unavailable,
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
  /** Shown under the chip, and read as the option's description. */
  description?: string;
  /**
   * What an edge type's pill draws. Its `description` is read only when the
   * option has no visible `description` of its own, which says the same.
   */
  edgeTraits?: EdgeTraits & Readonly<{ description?: string }>;
  /**
   * Why this type cannot be chosen. The option stays focusable rather than
   * `disabled`, so that the keyboard reaches it and its popup.
   */
  unavailable?: Unavailable;
  /** Given the option's input, so that an editor it opened can return there. */
  inputRef?: (element: HTMLInputElement | null) => void;
  onSelect: () => void;
}>) {
  const descriptionId = useId();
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

  const edgeDescription =
    description === undefined ? edgeTraits?.description : undefined;
  const edit = unavailable?.edit;
  const describedBy =
    [
      description === undefined ? undefined : descriptionId,
      edgeDescription === undefined ? undefined : edgeDescriptionId,
      unavailable === undefined ? undefined : reasonId,
      edit === undefined ? undefined : hintId,
    ]
      .filter((id) => id !== undefined)
      .join(' ') || undefined;
  const isUnavailable = unavailable !== undefined;
  const change = () => {
    if (disabled || readOnly || isUnavailable) return;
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
        'inline-flex cursor-pointer',
        description === undefined
          ? 'rounded-full'
          : cx(
              'max-w-72 flex-col gap-2 rounded',
              entityType === 'node'
                ? 'items-center text-center'
                : 'items-start',
            ),
        (disabled || readOnly) && 'cursor-default',
        isUnavailable && 'cursor-not-allowed',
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
          aria-disabled={readOnly || isUnavailable || undefined}
          onChange={change}
          {...popupProps}
        />
      ) : (
        <input
          ref={setInput}
          type="radio"
          className="peer sr-only"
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
          aria-disabled={readOnly || isUnavailable || undefined}
          onChange={change}
          {...popupProps}
        />
      )}
      <span className="peer-focus-visible:outline-primary rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4">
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
              presentational
            />
          )}
        </span>
      </span>
      {description !== undefined && (
        <span id={descriptionId} className="px-2 text-sm text-current/70">
          {description}
        </span>
      )}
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
                variant="link"
                className="mt-2"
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
  offerType,
}: Readonly<{
  entityType: RuleEntityTarget;
  /** The types the control holds, each with an edit button of its own. */
  editableTypes: readonly EditableType[];
  /** Whether a new type can be made here. */
  allowCreate?: boolean;
  disabled: boolean;
  readOnly: boolean;
  /** See `EntityTypePickerFieldProps`; a type made here is judged by it. */
  offerType?: OfferType;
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
              : (editTriggers.current.get(session.typeId) ?? null)
          }
          readOnly={readOnly}
          // The selection goes through the picker's own `select`, so it is
          // refused and confirmed by the same rules as pressing a chip. A
          // success arriving after a dismissal would otherwise select a type
          // the researcher never saw arrive, which is why the editor refuses
          // every way out while its save is in flight.
          onCreated={select}
          {...(offerType === undefined ? {} : { offerType })}
        />
      )}
    </>
  );
}

/** The `description` of an option, when `describe` gives it one. */
const describedOption = (
  describe: DescribeType | undefined,
  typeId: string,
  codebook: EdgeRulesCodebook,
): { description?: string } => {
  const description = describe?.(typeId, codebook);
  return description === undefined ? {} : { description };
};

/**
 * The types of the codebook that a picker does not offer, with the reason for
 * each and a button that opens its editor, so that the researcher can see
 * what would make one of them usable and change it. A type that the change
 * makes usable moves into the picker, because the picker reads the codebook
 * as it is.
 */
function UnofferedEntityTypes({
  entityType,
  options,
  wording,
  codebook,
  editable,
  readOnly,
}: Readonly<{
  entityType: RuleEntityTarget;
  options: readonly RuleEntityTypeOption[];
  wording: UnofferedTypesWording;
  codebook: EdgeRulesCodebook;
  editable: boolean;
  readOnly: boolean;
}>) {
  const titleId = useId();
  const { session, openSession, closeSession, onSessionExited } =
    useDialogSession<CodebookEntityEditorSession>();
  const editTriggers = useRef(new Map<string, HTMLButtonElement>());
  const edgeTraits = useEdgeTraits();

  return (
    <div className="flex w-full flex-col gap-3">
      <p id={titleId} className="m-0 text-sm font-semibold">
        {wording.title}
      </p>
      <ul
        aria-labelledby={titleId}
        className="m-0 flex list-none flex-col gap-3 p-0"
      >
        {options.map((option) => (
          <li
            key={option.value}
            className="flex flex-row flex-wrap items-center gap-x-4 gap-y-2"
          >
            <span className="opacity-60">
              {entityType === 'edge' ? (
                <EdgeChip
                  label={option.label}
                  color={option.color}
                  selected={false}
                  traits={edgeTraits(option.value)}
                />
              ) : (
                <Node
                  label={option.label}
                  color={asNodeColor(option.color)}
                  shape={option.shape}
                  size="sm"
                  presentational
                />
              )}
            </span>
            <span className="min-w-0 grow basis-48 text-sm">
              {wording.reason(option.value, codebook)}
            </span>
            {editable && (
              <Button
                ref={(element) => {
                  if (element === null) {
                    editTriggers.current.delete(option.value);
                  } else editTriggers.current.set(option.value, element);
                }}
                type="button"
                size="sm"
                color="default"
                icon={<Pencil aria-hidden="true" />}
                aria-label={wording.editName(option.label)}
                onClick={() =>
                  openSession({
                    key: uuid(),
                    entity: entityType,
                    typeId: option.value,
                    mode: 'edit',
                  })
                }
              >
                {wording.editLabel}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {session !== null && (
        <CodebookEntityEditorDialog
          session={session}
          onClose={closeSession}
          onExitComplete={onSessionExited}
          finalFocus={() => editTriggers.current.get(session.typeId) ?? null}
          readOnly={readOnly}
        />
      )}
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
  id,
  name,
  entityType,
  value,
  onChange,
  onBlur,
  onFocus,
  confirmChange,
  blockChangeReason,
  allowCodebookEditing = true,
  offerType,
  unavailableReason,
  describeType,
  unofferedTypes,
  disabled = false,
  'readOnly': readOnlyProp = false,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-labelledby': ariaLabelledBy,
  'aria-required': ariaRequired,
}: EntityTypePickerFieldProps) {
  const { readOnly: sessionReadOnly } = useStageEditorForm();
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const confirmEntityTypeChange = useConfirmEntityTypeChange();
  const refuseUneditableChange = useRefuseUneditableChange();
  const readOnly = readOnlyProp || sessionReadOnly;
  const generatedGroupName = useId();
  const groupName = name ?? generatedGroupName;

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
  const shapeSvgs = useNodeShapeSvgs(
    summaries.flatMap((summary) => shapeAssetIds(summary.customShapes)),
  );
  const definedOptions = useMemo(
    () =>
      summaries.map((summary) => typeOption(summary, entityType, shapeSvgs)),
    [entityType, shapeSvgs, summaries],
  );
  const { codebook } = useProtocolContext();
  const codebookOptions = useMemo(
    () =>
      offerType === undefined
        ? definedOptions
        : definedOptions.filter(
            (option) =>
              option.value === value || offerType(option.value, codebook),
          ),
    [codebook, definedOptions, offerType, value],
  );

  const unofferedOptions = useMemo(
    () =>
      offerType === undefined || unofferedTypes === undefined
        ? []
        : definedOptions.filter(
            (option) =>
              option.value !== value && !offerType(option.value, codebook),
          ),
    [codebook, definedOptions, offerType, unofferedTypes, value],
  );

  const isMissing =
    value !== undefined &&
    value !== '' &&
    !definedOptions.some((option) => option.value === value);

  const edgeTraits = useEdgeTraits();
  const typeEditor = useDialogSession<CodebookEntityEditorSession>();
  const optionInputs = useRef(new Map<string, HTMLInputElement>());
  const editUnavailable = allowCodebookEditing && !disabled && !readOnly;
  const unavailableOf = (
    option: RuleEntityTypeOption,
  ): { unavailable?: Unavailable } => {
    if (isMissing && option.value === value) return {};
    const reason = unavailableReason?.(option.value, codebook);
    if (reason === undefined) return {};
    const title = intl.formatMessage(UNAVAILABLE_TITLES[entityType]);
    if (!editUnavailable) return { unavailable: { title, reason } };
    return {
      unavailable: {
        title,
        reason,
        edit: {
          label:
            entityType === 'edge'
              ? intl.formatMessage(UNAVAILABLE_EDIT_LABELS.edge, {
                  edgeType: option.label,
                })
              : intl.formatMessage(UNAVAILABLE_EDIT_LABELS.node, {
                  nodeType: option.label,
                }),
          hint: intl.formatMessage(UNAVAILABLE_EDIT_HINTS[entityType]),
          open: () =>
            typeEditor.openSession({
              key: uuid(),
              entity: entityType,
              typeId: option.value,
              mode: 'edit',
            }),
        },
      },
    };
  };
  const edgeTraitsOf = (typeId: string): { edgeTraits?: EdgeTraits } =>
    entityType !== 'edge' || (isMissing && typeId === value)
      ? {}
      : { edgeTraits: edgeTraits(typeId) };

  // A type made here is judged as one chosen here would be. A picker that
  // lists the types it does not offer does not refuse a new type that it
  // would not offer: the new type is selected, so it stays among the options
  // rather than moving to that list, and the field that uses the picker
  // explains why the type cannot be used.
  const offerCreated =
    offerType === undefined || unofferedTypes !== undefined
      ? undefined
      : offerType;
  const offerCreatedType =
    unavailableReason === undefined
      ? offerCreated
      : (typeId: string, rulesCodebook: EdgeRulesCodebook) =>
          (offerCreated?.(typeId, rulesCodebook) ?? true) &&
          unavailableReason(typeId, rulesCodebook) === undefined;

  const options = useMemo(
    () =>
      isMissing && value !== undefined
        ? [
            ...codebookOptions,
            {
              value,
              label: intl.formatMessage(messages.missingOptionLabel, {
                typeId: value,
              }),
              color:
                entityType === 'edge' ? DEFAULT_EDGE_COLOR : DEFAULT_NODE_COLOR,
            },
          ]
        : codebookOptions,
    [codebookOptions, entityType, intl, isMissing, value],
  );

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
                {...describedOption(describeType, option.value, codebook)}
                {...edgeTraitsOf(option.value)}
                {...unavailableOf(option)}
                inputRef={(element) => {
                  if (element === null) {
                    optionInputs.current.delete(option.value);
                  } else optionInputs.current.set(option.value, element);
                }}
                onSelect={() => void select(option.value)}
              />
            ))}
          </div>
        )}
      </fieldset>
      {typeEditor.session !== null && (
        <CodebookEntityEditorDialog
          session={typeEditor.session}
          onClose={typeEditor.closeSession}
          onExitComplete={typeEditor.onSessionExited}
          finalFocus={() =>
            typeEditor.session === null
              ? null
              : (optionInputs.current.get(typeEditor.session.typeId) ?? null)
          }
          readOnly={readOnly}
        />
      )}
      {isMissing && (
        <p className="text-destructive-ink text-sm">
          {intl.formatMessage(messages.missingType)}
        </p>
      )}
      {unofferedTypes !== undefined && unofferedOptions.length > 0 && (
        <UnofferedEntityTypes
          entityType={entityType}
          options={unofferedOptions}
          wording={unofferedTypes}
          codebook={codebook}
          editable={allowCodebookEditing && !disabled && !readOnly}
          readOnly={readOnly}
        />
      )}
      {allowCodebookEditing && (
        <EntityTypeCodebookControls
          entityType={entityType}
          editableTypes={
            value === undefined || value === '' || isMissing
              ? []
              : [
                  {
                    typeId: value,
                    label: intl.formatMessage(editEntityLabels[entityType]),
                  },
                ]
          }
          disabled={disabled}
          readOnly={readOnly}
          select={select}
          {...(offerCreatedType === undefined
            ? {}
            : { offerType: offerCreatedType })}
        />
      )}
    </div>
  );
}

/**
 * One node type drawn as its chip, for a place that shows a type without
 * offering it as a choice. Nothing for a type that the codebook does not have.
 */
export function NodeTypeChip({
  typeId,
  size = 'sm',
}: Readonly<{ typeId: string; size?: 'xs' | 'sm' }>) {
  const summaries = useEntityTypes('node');
  const summary = summaries.find((candidate) => candidate.id === typeId);
  const shapeSvgs = useNodeShapeSvgs(shapeAssetIds(summary?.customShapes));
  if (summary === undefined) return null;
  const option = typeOption(summary, 'node', shapeSvgs);
  return (
    <Node
      label={option.label}
      color={asNodeColor(option.color)}
      shape={option.shape}
      size={size}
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
  offerType,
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
  /** See `EntityTypePickerFieldProps`. A ticked type is shown whatever it answers. */
  offerType?: OfferType;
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
  const shapeSvgs = useNodeShapeSvgs(
    summaries.flatMap((summary) => shapeAssetIds(summary.customShapes)),
  );
  const { codebook } = useProtocolContext();
  const definedOptions = useMemo(
    () =>
      summaries
        .map((summary) => typeOption(summary, 'node', shapeSvgs))
        .filter(
          (option) =>
            offerType === undefined ||
            types.includes(option.value) ||
            offerType(option.value, codebook),
        ),
    [codebook, offerType, shapeSvgs, summaries, types],
  );
  const missing = types.filter(
    (type) => !definedOptions.some((option) => option.value === type),
  );
  const options = [
    ...definedOptions,
    ...missing.map((type) => ({
      value: type,
      label: intl.formatMessage(messages.missingOptionLabel, { typeId: type }),
      color: DEFAULT_NODE_COLOR,
    })),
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
                  // A ticked type stays free to untick, whatever its reason.
                  disabled={disabled || (reason !== undefined && !checked)}
                  readOnly={readOnly}
                  {...(reason === undefined ? {} : { description: reason })}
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
        {...(offerType === undefined ? {} : { offerType })}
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
    offerType?: OfferType;
    /** See `EntityTypePickerFieldProps`. Not asked of several ticked types. */
    unavailableReason?: UnavailableTypeReason;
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
    /** See `EntityTypePickerFieldProps`. A ticked type is shown whatever it answers. */
    offerType?: OfferType;
    /**
     * Why a type that is offered cannot be ticked, shown under it, or
     * `undefined` while it can be.
     */
    unavailableReason?: (typeId: string) => string | undefined;
  }
>;

/**
 * Several node types, ticked from among those that `offerType` offers, for a
 * setting that names some of a stage's node types rather than the stage's
 * subject. No type can be made or edited here, because the types on offer
 * are the stage's own.
 */
export function NodeTypeListPickerField({
  value,
  onChange,
  offerType,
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
      {...(offerType === undefined ? {} : { offerType })}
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
