import { Pencil, Trash2 } from 'lucide-react';
import { createContext, useContext, useId, useMemo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import ArrayField, {
  ArrayFieldDragHandle,
  stripManagedProperties,
  type ArrayFieldDensity,
  type ArrayFieldEditorProps,
  type ArrayFieldItemProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import type { Codebook } from '@codaco/protocol-validation';

import { shapeAssetIds } from '../codebook/customShapes.ts';
import NodeShapeSvgs from '../codebook/NodeShapeSvgs.tsx';
import { rowTemplate } from '../form/rowDialog.tsx';
import { useEditingLanguage } from '../localization/ProtocolLocalization.tsx';
import { unmappedRuleProblem } from './dataFileRuleAttributes.ts';
import type { RuleDraft } from './rule.ts';
import type { RuleTargetType } from './ruleCodebook.ts';
import {
  useDataFileRowAttributes,
  functionRuleReadingOf,
  useFunctionRules,
} from './ruleCodebookSource.ts';
import { describeRule, duplicateRuleIds } from './ruleDescription.ts';
import RuleEditorDialog, { type RuleTypeOption } from './RuleEditorDialog.tsx';
import RulePreview from './RulePreview.tsx';

const messages = defineMessages({
  emptyState: {
    id: 'protocolBuilder.ruleList.emptyState',
    defaultMessage: 'No rules have been created yet.',
    description:
      'Shown in place of the list when a researcher has added no rules to a rule set yet.',
  },
});

/**
 * The rule a row holds, without the list's own bookkeeping — which fresco-ui
 * owns and strips, so a key it adds later cannot reach a saved protocol.
 *
 * A target that is not a string is read as no target at all, which is what
 * `describeRule` reports and what opens the editor on the Entity control. It
 * is not a reason to hide the row: a stored rule can arrive without a target,
 * and the row is the only way to reach the editor that could give it one.
 */
const asRule = (item: Record<string, unknown> | undefined): RuleDraft => {
  const rule = stripManagedProperties(item);
  return { ...rule, type: typeof rule.type === 'string' ? rule.type : '' };
};

/**
 * What a rule list binds into its rows and its editor.
 *
 * The item and editor components are handed to `ArrayField` by reference, and a
 * new reference is a new component type that React unmounts and mounts afresh.
 * They are therefore defined once, at module level, and read these bindings
 * through a context: a revised codebook or a changed set of duplicate ids
 * re-renders the rows, where closing over them would have remounted every row
 * and discarded an open editor's unsaved rule.
 */
type RuleListBinding = Readonly<{
  codebook: Readonly<Codebook>;
  allowedTargets: readonly RuleTargetType[];
  allowEncryptedAttributes: boolean;
  duplicateIds: ReadonlySet<string>;
  shapeSvgs: Readonly<Record<string, string>>;
  density: ArrayFieldDensity;
}>;

const RuleListBindingContext = createContext<RuleListBinding | null>(null);

function useRuleListBinding(): RuleListBinding {
  const binding = useContext(RuleListBindingContext);
  if (binding === null) {
    throw new Error('A rule list row rendered outside its RuleList.');
  }
  return binding;
}

function RuleListItem({
  item,
  index,
  itemCount,
  isBeingEdited,
  isSortable,
  dragControls,
  onEdit,
  onDelete,
  onMove,
  editTriggerRef,
  deleteTriggerRef,
  disabled,
  readOnly,
}: ArrayFieldItemProps<RuleDraft>) {
  const {
    codebook,
    allowedTargets,
    allowEncryptedAttributes,
    duplicateIds,
    shapeSvgs,
    density,
  } = useRuleListBinding();
  const rule = asRule(item);
  const intl = useAppIntl();
  const { localization, locale } = useEditingLanguage();
  const functionRules = useFunctionRules();
  const dataFileRows = useDataFileRowAttributes();
  const functions = useMemo(
    () =>
      functionRules === undefined
        ? undefined
        : functionRuleReadingOf(functionRules),
    [functionRules],
  );
  const textId = useId();
  const editActionId = useId();
  const deleteActionId = useId();
  const interactionDisabled = disabled || readOnly;
  const description = useMemo(
    () =>
      describeRule({
        rule,
        codebook,
        targets: allowedTargets,
        duplicateIds,
        shapeSvgs,
        allowEncryptedAttributes,
        intl,
        localization,
        locale,
        ...(functions !== undefined && { functions }),
      }),
    [
      allowEncryptedAttributes,
      allowedTargets,
      codebook,
      duplicateIds,
      functions,
      intl,
      locale,
      localization,
      rule,
      shapeSvgs,
    ],
  );

  // A rule that reads the rows of a data file and is about an attribute that
  // they do not carry. The rule set's validation refuses the same rule
  // (`ruleSetIssues`' `dataFileRows`).
  const unmappedProblem = unmappedRuleProblem(
    rule,
    dataFileRows,
    codebook,
    intl,
  );

  // The rule as a sentence, with everything wrong with it under it.
  const sentence = (
    <>
      <RulePreview id={textId} description={description} />
      {/*
        Everything wrong with a rule is reported on the row itself, where
        the researcher can act on it, rather than only as a field-level
        error that names a position in a list. Every problem, not a chosen
        few: the row and the rule set's own field validation read the same
        list, so a rule the field refuses is exactly a rule the row marks.
      */}
      {description.problems.map((problem) => (
        <p
          key={problem.code}
          className="text-destructive-ink text-sm"
          data-rule-problem={problem.code}
        >
          {problem.message}
        </p>
      ))}
      {unmappedProblem !== undefined && (
        <p
          className="text-destructive-ink text-sm"
          data-rule-problem="unmappedAttribute"
        >
          {unmappedProblem}
        </p>
      )}
    </>
  );

  // External editors own the active row while their dialog is open. Hiding it
  // matches every other dialog-edited list and gives the shared layout
  // animation a single source and destination rather than two copies.
  //
  // The row a rule with no readable target renders is NOT hidden with it. A
  // half-added row is already covered — it exists only while its dialog is
  // open, and is dropped whole when that dialog is cancelled — so the only
  // rows this used to hide were stored ones, from a protocol authored
  // elsewhere. `ruleSetIssues` reports
  // those and the field tells the researcher to open rule N, and nothing here
  // opens a row by position: the row was the only way in, and hiding it left
  // the whole rule set unrepairable except by deleting every rule in it.
  if (isBeingEdited) return null;

  return (
    <>
      {/*
        Both controls act on this one rule, so both are named from the rule's
        sentence instead of repeating one generic name down the list. The
        action words remain hidden because `aria-labelledby` can compose them
        with the visible preview without duplicating content visually.
      */}
      <span id={editActionId} hidden lang="en">
        Edit rule:
      </span>
      <span id={deleteActionId} hidden lang="en">
        Delete rule:
      </span>
      {density === 'compact' ? (
        // One line: the handle (only where there is an order to change),
        // the rule, and small icon buttons to edit and delete it.
        <div className="flex w-full min-w-0 items-center gap-2">
          {isSortable && itemCount > 1 && (
            <ArrayFieldDragHandle
              dragControls={dragControls}
              index={index}
              itemCount={itemCount}
              onMove={onMove}
              disabled={interactionDisabled}
              size="sm"
              className="shrink-0"
            />
          )}
          <div className="min-w-0 flex-1 py-1">{sentence}</div>
          <div className="flex shrink-0 items-center gap-1">
            <IconButton
              ref={editTriggerRef}
              icon={<Pencil />}
              aria-labelledby={`${editActionId} ${textId}`}
              variant="text"
              className="focus:outline-current"
              disabled={interactionDisabled}
              onClick={onEdit}
            />
            <IconButton
              ref={deleteTriggerRef}
              icon={<Trash2 />}
              aria-labelledby={`${deleteActionId} ${textId}`}
              // Filled, and with a ring in the row's text colour: red does
              // not stand out from the accent row.
              color="destructive"
              className="focus:outline-current"
              disabled={interactionDisabled}
              onClick={onDelete}
            />
          </div>
        </div>
      ) : (
        <div className="@container w-full">
          <div className="flex w-full min-w-0 flex-col gap-3 @min-[34rem]:flex-row @min-[34rem]:items-center">
            {/*
            The list owns reordering; the row owns where the handle sits. The
            handle carries its own arrow-key equivalent, so the order of a rule
            set is changeable without a pointer.
          */}
            {isSortable && (
              <ArrayFieldDragHandle
                dragControls={dragControls}
                index={index}
                itemCount={itemCount}
                onMove={onMove}
                disabled={interactionDisabled}
                className="shrink-0 self-start @min-[34rem]:self-center"
              />
            )}
            <div className="min-w-0 flex-1">{sentence}</div>
            <div className="flex shrink-0 items-center justify-end gap-3">
              <IconButton
                ref={editTriggerRef}
                icon={<Pencil />}
                aria-labelledby={`${editActionId} ${textId}`}
                variant="default"
                className="shrink-0 text-current"
                disabled={interactionDisabled}
                onClick={onEdit}
              />
              <IconButton
                // Found by the list as this row is deleted, so that focus goes
                // to the Delete button of the rule that takes its place.
                ref={deleteTriggerRef}
                icon={<Trash2 />}
                aria-labelledby={`${deleteActionId} ${textId}`}
                color="destructive"
                variant="default"
                className="shrink-0"
                disabled={interactionDisabled}
                onClick={onDelete}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

type RuleEditorSession = Readonly<{
  /** Bumped per session; the `key` that gives each one a fresh field store. */
  id: number;
  /** Preserved while closing so Motion can project the dialog back to its row. */
  sourceId: string;
  isNewItem: boolean;
  seed: RuleDraft;
  /** Read when the session opened, like the seed it belongs to. */
  idIsShared: boolean;
  open: boolean;
}>;

/**
 * The offered rule targets, reaching the editor without being closed over.
 *
 * Their labels are formatted copy, so the array is rebuilt whenever the active
 * language changes. Binding it into the editor component below would make that
 * a NEW component type, and React unmounts the old one — taking the open
 * dialog's field store, and the rule the researcher was part-way through
 * writing, with it. Read through a context, the labels still follow the
 * language while the component that renders them keeps one identity.
 */
const RuleTypesContext = createContext<readonly RuleTypeOption[]>([]);

/**
 * The session an item opens, given the one currently held.
 *
 * Answers the very same session when nothing has changed, so it can be applied
 * during render without looping.
 */
function nextEditorSession(
  previous: RuleEditorSession | null,
  item: ArrayFieldEditorProps<RuleDraft>['item'],
  isNewItem: boolean,
  duplicateIds: ReadonlySet<string>,
): RuleEditorSession | null {
  if (!item) {
    return previous && previous.open ? { ...previous, open: false } : previous;
  }
  if (previous?.open === true && previous.sourceId === item._internalId) {
    return previous;
  }
  const seed = asRule(item);
  return {
    id: (previous?.id ?? 0) + 1,
    sourceId: item._internalId,
    isNewItem,
    seed,
    idIsShared: typeof seed.id === 'string' && duplicateIds.has(seed.id),
    open: true,
  };
}

function RuleListEditor({
  item,
  isNewItem,
  onSave,
  onCancel,
  getEditorTrigger,
}: ArrayFieldEditorProps<RuleDraft>) {
  const { allowedTargets, allowEncryptedAttributes, duplicateIds } =
    useRuleListBinding();
  const ruleTypes = useContext(RuleTypesContext);
  const [session, setSession] = useState<RuleEditorSession | null>(null);

  // The list keeps one editor component mounted across sessions. Every newly
  // opened row — including reopening the same row after a cancelled edit —
  // gets its own session id, and so its own field store: Fresco has no
  // whole-form reinitialise, and a reused store would resurrect work the
  // researcher explicitly discarded. Worked out during render, so the dialog
  // never paints for a row with the previous row's session.
  const nextSession = nextEditorSession(session, item, isNewItem, duplicateIds);
  if (nextSession !== session) setSession(nextSession);

  // `ArrayField` withdraws its save handler while the list is not accepting
  // changes, and there is no editor to render then: a disabled or read-only
  // list offers neither Add nor Edit, and neither state can arrive while a
  // dialog is open — the dialog is modal, so the controls that disable a list
  // are out of reach, and a stage somebody else holds is read-only from the
  // moment it opens.
  if (session === null || onSave === undefined) return null;

  return (
    <RuleEditorDialog
      key={session.id}
      open={item !== undefined && session.open}
      seed={session.seed}
      ruleTypes={ruleTypes}
      allowedTargets={allowedTargets}
      allowEncryptedAttributes={allowEncryptedAttributes}
      idIsShared={session.idIsShared}
      onSave={onSave}
      onCancel={onCancel}
      finalFocus={getEditorTrigger}
      {...(session.isNewItem ? {} : { layoutId: session.sourceId })}
    />
  );
}

export type RuleListProps = Readonly<{
  rules: readonly RuleDraft[];
  codebook: Readonly<Codebook>;
  ruleTypes: readonly RuleTypeOption[];
  /**
   * What a rule in this set may be about, which is narrower than what a rule
   * can BE: a rule the set cannot hold is marked on its own row rather than
   * left for the protocol schema to refuse.
   */
  allowedTargets: readonly RuleTargetType[];
  /**
   * Whether a rule in this set may compare an encrypted attribute's answers.
   * Off unless the set says so; see `ruleSetAllowsEncryptedAttributes`.
   */
  allowEncryptedAttributes?: boolean;
  addButtonLabel: string;
  onChange: (rules: RuleDraft[]) => void;
  hasError?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /**
   * `'compact'`: each rule is one line, with small
   * edit and delete buttons, and a handle only where there is more than one
   * rule to order. For the rules of logic, inside its settings.
   */
  density?: ArrayFieldDensity;
  /**
   * Whether a rule is deleted only once the researcher confirms it. Off
   * where Undo takes the deletion back, such as the rules of logic in a
   * text editor, whose deletion is a step of the editor's undo history.
   */
  confirmDelete?: boolean;
}>;

const createEmptyRule = rowTemplate<RuleDraft>();

/**
 * A rule's identity is its own id, so a row keeps its place through an add, a
 * delete and a reorder, and the editor a row opens is the editor for THAT
 * rule rather than for whatever is currently at that index.
 *
 * Only an id no other rule in this set holds. `ArrayField` derives one
 * internal id per row from this and then finds, updates and REMOVES by that
 * id: two rows answering with the same value are one row to it, so deleting
 * either deleted both and editing the second edited and displayed the first.
 * Answering `undefined` hands those rows back to `ArrayField`'s own per-object
 * identity, which is what every list without a `getId` uses and is unique by
 * construction. An id that is not a string answers `undefined` for the same
 * reason: the protocol schema requires a string, the row is already reported
 * as having none, and two rules holding the same non-string would collide
 * exactly as two rules holding the same string do.
 *
 * The alternative — writing a fresh id onto the second rule as it is read —
 * was rejected: it edits a stored protocol nobody asked to edit, and it does
 * it silently, resolving the very thing the researcher has to be told about.
 * The duplicate is reported on both rows instead (`duplicateId`), and the id
 * is only rewritten by the editor, on a rule the researcher opened and saved.
 */
const ruleRowId =
  (duplicateIds: ReadonlySet<string>) =>
  (rule: RuleDraft): string | undefined =>
    typeof rule.id === 'string' && !duplicateIds.has(rule.id)
      ? rule.id
      : undefined;

const NO_DUPLICATE_IDS: ReadonlySet<string> = new Set<string>();

/**
 * The ids more than one rule in this set is filed under, held to one identity
 * for as long as the answer itself does not change.
 *
 * The field above rebuilds its `rules` array on every render, so a set derived
 * straight from it would be a new object every time, and every row would
 * re-render on every keystroke elsewhere in the stage. Recomputed during render
 * and kept when nothing changed, which is the same shape `ArrayField`'s own
 * external-value sync uses.
 */
function useDuplicateRuleIds(rules: readonly RuleDraft[]): ReadonlySet<string> {
  const current = duplicateRuleIds(rules);
  const [held, setHeld] = useState<ReadonlySet<string>>(NO_DUPLICATE_IDS);
  const unchanged =
    current.size === held.size && [...current].every((id) => held.has(id));
  if (!unchanged) setHeld(current);
  return unchanged ? held : current;
}

/**
 * The shared editable-list presentation for skip-logic and network-filter
 * rules.
 *
 * Fresco's `ArrayField` owns row identity, list semantics, reordering with a
 * keyboard equivalent, focus return, deletion, animation and the standard add
 * affordance; this adapter supplies only the rule-specific preview and editor.
 */
export default function RuleList(props: RuleListProps) {
  return (
    <NodeShapeSvgs
      assets={Object.values(props.codebook.node ?? {}).flatMap((definition) =>
        shapeAssetIds(definition.customShapes),
      )}
    >
      {(shapeSvgs) => <RuleListBody {...props} shapeSvgs={shapeSvgs} />}
    </NodeShapeSvgs>
  );
}

function RuleListBody({
  rules,
  codebook,
  ruleTypes,
  allowedTargets,
  allowEncryptedAttributes = false,
  addButtonLabel,
  onChange,
  hasError = false,
  disabled = false,
  readOnly = false,
  density = 'default',
  confirmDelete = true,
  shapeSvgs,
}: RuleListProps & Readonly<{ shapeSvgs: RuleListBinding['shapeSvgs'] }>) {
  const intl = useAppIntl();
  const duplicateIds = useDuplicateRuleIds(rules);

  // Bound through a context rather than closed over: the item and editor
  // components are identified by reference, so rebuilding them with the
  // bindings would remount every row. Memoised on exactly what they read.
  const binding = useMemo<RuleListBinding>(
    () => ({
      codebook,
      allowedTargets,
      allowEncryptedAttributes,
      duplicateIds,
      shapeSvgs,
      density,
    }),
    [
      allowEncryptedAttributes,
      allowedTargets,
      codebook,
      density,
      duplicateIds,
      shapeSvgs,
    ],
  );

  const getId = useMemo(() => ruleRowId(duplicateIds), [duplicateIds]);

  return (
    <RuleTypesContext value={ruleTypes}>
      <RuleListBindingContext value={binding}>
        <ArrayField<RuleDraft>
          value={[...rules]}
          onChange={(nextRules) => onChange(nextRules ?? [])}
          getId={getId}
          itemTemplate={createEmptyRule}
          itemComponent={RuleListItem}
          editorComponent={RuleListEditor}
          addButtonLabel={addButtonLabel}
          emptyStateMessage={intl.formatMessage(messages.emptyState)}
          {...(density === 'compact'
            ? { density }
            : { itemClasses: 'elevation-low' })}
          sortable
          confirmDelete={confirmDelete}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={hasError}
        />
      </RuleListBindingContext>
    </RuleTypesContext>
  );
}
