import { Trash2 } from 'lucide-react';
import { createContext, useContext, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ArrayField, {
  ArrayFieldDragHandle,
  stripManagedProperties,
  type ArrayFieldItemProps,
  type ArrayFieldProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import Node from '@codaco/fresco-ui/Node';

import { DEFAULT_ITEM_LABEL } from '../form/arrayFields/arrayMessages.ts';
import { cellIssues, requiredCell } from '../form/arrayFields/cellRules.ts';
import { MULTI_SELECT_RULE_CLASSES } from '../form/arrayFields/MultiSelect.tsx';
import { useEditedCells } from '../form/arrayFields/useEditedCells.ts';
import { rowId, rowTemplate } from '../form/rowDialog.tsx';
import { directionOptions } from './sortOrderOptions.ts';
import {
  orderedEntries,
  type SortAttributeOption,
  type SortNodeTypeChoice,
  type SortOrderEntry,
  sortRuleKey,
  sortRuleMessages,
  sortsByOrder,
  storedSortRule,
} from './sortRules.ts';
import VariablePickerField, {
  type VariablePickerOption,
} from './VariablePickerField.tsx';

type SortRule = Record<string, unknown>;

type EntryItem = {
  id: string;
  label: string;
  nodeType?: SortNodeTypeChoice;
};

function EntryRow({
  item,
  isSortable,
  dragControls,
  index,
  itemCount,
  onMove,
  disabled,
  readOnly,
}: ArrayFieldItemProps<EntryItem>) {
  const intl = useAppIntl();
  const label = item.label ?? '';
  return (
    <div className="flex w-full items-center gap-2">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={disabled || readOnly}
          label={intl.formatMessage(sortRuleMessages.reorderValue, {
            value: label,
            position: index + 1,
            count: itemCount,
          })}
        />
      )}
      {item.nodeType !== undefined && (
        <span
          className="inline-flex size-8 shrink-0 items-center justify-center"
          aria-hidden
        >
          <Node
            label=""
            color={item.nodeType.color}
            shape={item.nodeType.shape}
            size="xxs"
            presentational
          />
        </span>
      )}
      {/* Option labels and node type names are the researcher's own words. */}
      <span dir="auto" className="text-match-parent flex-1">
        {label}
      </span>
    </div>
  );
}

type SortValueOrderListProps = CreateFormFieldProps<
  string[],
  'ul',
  {
    /** Every entry that the list can order. */
    entries: readonly SortOrderEntry[];
    emptyStateMessage: string;
  }
>;

/**
 * The value after the researcher reorders the shown entries. A stored value
 * that is not shown, such as a node type that the prompt no longer asks about,
 * is kept after them, because the researcher could not see it to remove it.
 */
const reorderedValue = (
  value: unknown,
  shown: readonly EntryItem[],
  next: readonly EntryItem[] | undefined,
): string[] => {
  const shownIds = new Set(shown.map((item) => item.id));
  const hidden = Array.isArray(value)
    ? [...new Set(value.map(String))].filter((id) => !shownIds.has(id))
    : [];
  return [...(next ?? []).map((item) => item.id), ...hidden];
};

/**
 * The entries of one rule's order, which the researcher drags or moves with
 * the arrow keys. Its value is each entry's value as text, in order. Every
 * entry is listed: those that the value does not list follow the others.
 */
function SortValueOrderList({
  value,
  onChange,
  entries,
  ...props
}: SortValueOrderListProps) {
  const items = useMemo(
    () =>
      orderedEntries(value, entries).map((entry): EntryItem => ({
        id: String(entry.value),
        label: entry.label,
        ...(entry.nodeType === undefined ? {} : { nodeType: entry.nodeType }),
      })),
    [entries, value],
  );

  return (
    <ArrayField<EntryItem>
      {...props}
      value={items}
      onChange={(next) => onChange?.(reorderedValue(value, items, next))}
      sortable
      density="compact"
      maxItems={items.length}
      confirmDelete={false}
      getId={(item) => item.id}
      itemComponent={EntryRow}
    />
  );
}

type SortRulesContextValue = Readonly<{
  arrayName: string;
  typed: boolean;
  options: readonly SortAttributeOption[];
  rules: readonly SortRule[];
}>;

// A module-level row component keeps ArrayField from remounting the row on
// every change; its configuration arrives by context.
const SortRulesContext = createContext<SortRulesContextValue | null>(null);

const useSortRulesContext = () => {
  const context = useContext(SortRulesContext);
  if (!context) {
    throw new Error('Sort rule rows must be rendered inside SortRulesField.');
  }
  return context;
};

const NO_ENTRIES: readonly SortOrderEntry[] = [];

const CELL_CLASSES = 'flex min-w-0 flex-1 items-start';

/**
 * The attribute picker's choices for one rule. A choice that another rule
 * already makes is unavailable, as is one that can never be chosen again.
 */
const attributePickerOptions = (
  options: readonly SortAttributeOption[],
  used: ReadonlySet<string>,
  current: string | undefined,
  usedReason: string,
): VariablePickerOption[] =>
  options.map((option) => {
    const unavailableReason =
      option.unusableReason ??
      (used.has(option.key) && option.key !== current ? usedReason : undefined);
    return {
      value: option.key,
      label: option.label,
      ...(option.type === undefined ? {} : { type: option.type }),
      ...(option.group === undefined ? {} : { group: option.group }),
      ...(unavailableReason === undefined ? {} : { unavailableReason }),
    };
  });

function SortRuleRow({
  item,
  index,
  committedIndex,
  itemCount,
  isSortable,
  dragControls,
  onMove,
  onUpdate,
  onDelete,
  disabled,
  readOnly,
  deleteTriggerRef,
}: ArrayFieldItemProps<SortRule>) {
  const intl = useAppIntl();
  const { arrayName, typed, options, rules } = useSortRulesContext();
  const { hasEdited, markEdited } = useEditedCells();
  const interactionDisabled = disabled || readOnly;
  const rule = stripManagedProperties(item);
  // Bound to the committed position, so a reorder preview cannot relabel it.
  const rowFieldName = `${arrayName}[${committedIndex ?? index}]`;
  const key = sortRuleKey(rule, typed);
  const chosen = options.find((option) => option.key === key);

  const used = useMemo(
    () =>
      new Set(
        rules.flatMap((other) => {
          const otherKey = sortRuleKey(other, typed);
          return otherKey === undefined ? [] : [otherKey];
        }),
      ),
    [rules, typed],
  );
  const pickerOptions = useMemo(
    () =>
      attributePickerOptions(
        options,
        used,
        key,
        intl.formatMessage(sortRuleMessages.usedByAnotherRule),
      ),
    [intl, key, options, used],
  );

  const chooseAttribute = (next: unknown) => {
    markEdited('property', next, key);
    const option = options.find((candidate) => candidate.key === next);
    if (option === undefined || option.unusableReason !== undefined) return;
    onUpdate?.({
      type: undefined,
      property: undefined,
      direction: undefined,
      order: undefined,
      ...option.rule,
    });
  };

  const attributeErrors = cellIssues(requiredCell(key));
  const showAttributeErrors =
    hasEdited('property') && attributeErrors.length > 0;

  const entries = chosen?.entries ?? NO_ENTRIES;
  const order = useMemo(
    () => (Array.isArray(rule.order) ? rule.order.map(String) : []),
    [rule.order],
  );

  const valueCell = () => {
    if (sortsByOrder(rule)) {
      // A stored value that is no longer an entry keeps its stored form.
      const values = new Map<string, string | number>(
        [
          ...(Array.isArray(rule.order) ? rule.order : []).filter(
            (value: unknown): value is string | number =>
              typeof value === 'string' || typeof value === 'number',
          ),
          ...entries.map((entry) => entry.value),
        ].map((value) => [String(value), value]),
      );
      return (
        <UnconnectedField
          name={`${rowFieldName}.order`}
          label={intl.formatMessage(
            entries.some((entry) => entry.nodeType !== undefined)
              ? sortRuleMessages.nodeTypeOrderLabel
              : sortRuleMessages.valueOrderLabel,
          )}
          component={SortValueOrderList}
          entries={entries}
          emptyStateMessage={intl.formatMessage(sortRuleMessages.noValues)}
          value={order}
          onChange={(next) => {
            onUpdate?.({
              order: (next ?? []).flatMap((id) => {
                const value = values.get(id);
                return value === undefined ? [] : [value];
              }),
            });
          }}
          disabled={interactionDisabled}
        />
      );
    }
    const direction = rule.direction;
    const directionErrors = cellIssues(requiredCell(direction));
    const showDirectionErrors =
      hasEdited('direction') && directionErrors.length > 0;
    return (
      <UnconnectedField
        name={`${rowFieldName}.direction`}
        label={intl.formatMessage(sortRuleMessages.directionLabel)}
        component={NativeSelectField}
        options={directionOptions(intl)}
        value={typeof direction === 'string' ? direction : undefined}
        onChange={(next) => {
          markEdited('direction', next, direction);
          onUpdate?.({ direction: next });
        }}
        errors={directionErrors}
        showErrors={showDirectionErrors}
        aria-invalid={showDirectionErrors}
        disabled={interactionDisabled}
      />
    );
  };

  return (
    <div className={`group items-start! ${MULTI_SELECT_RULE_CLASSES}`}>
      {isSortable && (
        // Level with the select box, below its label, as the delete button is.
        <div className="mt-9 flex grow-0 items-center gap-2 px-5">
          <ArrayFieldDragHandle
            dragControls={dragControls}
            index={index}
            itemCount={itemCount}
            onMove={onMove}
            disabled={interactionDisabled}
            className="text-white"
          />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap gap-x-5 px-5">
        <div className={CELL_CLASSES}>
          <UnconnectedField
            name={`${rowFieldName}.property`}
            label={intl.formatMessage(sortRuleMessages.attributeLabel)}
            component={VariablePickerField}
            options={pickerOptions}
            value={key}
            onChange={chooseAttribute}
            errors={attributeErrors}
            showErrors={showAttributeErrors}
            aria-invalid={showAttributeErrors}
            disabled={interactionDisabled}
          />
        </div>
        {key !== undefined && <div className={CELL_CLASSES}>{valueCell()}</div>}
      </div>
      <div className="mt-9 flex grow-0 items-center gap-2 px-5">
        <IconButton
          ref={deleteTriggerRef}
          icon={<Trash2 />}
          // As tall as the inputs that it is beside.
          size="md"
          aria-label="Delete sort rule"
          lang="en"
          color="destructive"
          disabled={interactionDisabled}
          className="opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          onClick={onDelete}
        />
      </div>
    </div>
  );
}

const EMPTY_RULES: SortRule[] = [];

/** A new rule has its id before it reaches the list. */
const newRule = rowTemplate<SortRule>();

export type SortRulesFieldProps = Omit<
  ArrayFieldProps<SortRule>,
  | 'addButtonLabel'
  | 'confirmDelete'
  | 'editorComponent'
  | 'getId'
  | 'immediateAdd'
  | 'itemClasses'
  | 'itemComponent'
  | 'itemTemplate'
  | 'onOperation'
  | 'sortable'
> & {
  /**
   * Visible text and accessible name of the add button. A whole string, so a
   * stage editor that shows several lists names each one's button.
   */
  addButtonLabel: string;
  /** Whether each rule about an attribute names its node type. */
  typed: boolean;
  /** Every choice of the Attribute control. See `sortAttributeOptions`. */
  options: readonly SortAttributeOption[];
};

/**
 * One ordered list of sort rules. Each rule names an attribute, the order of
 * nomination or the node type in its Attribute control. A rule that sorts by
 * the options of a categorical or ordinal attribute, or by node type, puts
 * them in order in a reorderable list; any other rule sorts in a direction.
 *
 * The rules are applied in the order of the list, each one ordering the nodes
 * that the rules before it left tied.
 *
 * An empty list is reported as `undefined`, which is how the protocol says
 * that a prompt sorts by nothing in particular.
 */
export default function SortRulesField({
  value = EMPTY_RULES,
  onChange,
  name = '',
  addButtonLabel,
  typed,
  options,
  ...arrayFieldProps
}: SortRulesFieldProps) {
  const context = useMemo<SortRulesContextValue>(
    () => ({ arrayName: name, typed, options, rules: value }),
    [name, options, typed, value],
  );

  return (
    <SortRulesContext value={context}>
      <div className="flex w-full flex-col gap-5 [--rule-bg:oklch(var(--slate-blue))] [&_button]:m-0">
        <ArrayField<SortRule>
          {...arrayFieldProps}
          name={name}
          value={value}
          onChange={(next) => {
            onChange?.(
              next === undefined || next.length === 0
                ? undefined
                : next.map(storedSortRule),
            );
          }}
          itemComponent={SortRuleRow}
          itemTemplate={newRule}
          getId={rowId}
          itemClasses="p-0! shadow-none"
          addButtonLabel={addButtonLabel}
          immediateAdd
          sortable
          itemLabel={DEFAULT_ITEM_LABEL}
        />
      </div>
    </SortRulesContext>
  );
}
