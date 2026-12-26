import { isEqual } from 'es-toolkit';
import { Trash2 } from 'lucide-react';
import { createContext, useContext, useMemo, useRef, useState } from 'react';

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
import type { Functions } from '@codaco/protocol-validation';

import { nothingMatchesMessage } from '../codebook/dynamicAttributes/ValuePicker.tsx';
import { DEFAULT_ITEM_LABEL } from '../form/arrayFields/arrayMessages.ts';
import { cellIssues, requiredCell } from '../form/arrayFields/cellRules.ts';
import { MULTI_SELECT_RULE_CLASSES } from '../form/arrayFields/MultiSelect.tsx';
import { useEditedCells } from '../form/arrayFields/useEditedCells.ts';
import { rowId, rowTemplate } from '../form/rowDialog.tsx';
import {
  ATTRIBUTE_SEARCH_LABEL,
  attributeOrFunctionSearch,
} from './dynamicText/AttributeMenu.tsx';
import type { FunctionRuleSource } from './dynamicText/editorEnvironment.ts';
import { parseFunctionRow, rowPill } from './dynamicText/entityGroups.ts';
import {
  type FunctionPillData,
  functionValueName,
  pillUses,
  type ValueDraft,
} from './dynamicText/functionDraft.ts';
import { NestedParameters } from './dynamicText/FunctionParameterField.tsx';
import { newPill } from './dynamicText/functionPill.ts';
import {
  listControlIn,
  useConfirmChange,
} from './dynamicText/useConfirmChange.ts';
import {
  directionOptions,
  orderedEntries,
  sortFunctionDraft,
  sortFunctionIdOf,
  type SortNodeTypeChoice,
  type SortOrderEntry,
  type SortRuleGroup,
  sortRuleKey,
  type SortRuleOption,
  sortRuleMessages,
  sortsByOrder,
  storedSortRule,
  withFunctions,
} from './sortRules.ts';
import VariablePickerField, {
  type VariablePickerOption,
} from './VariablePickerField.tsx';
import type { VariablePickerGroup } from './VariablePickerList.tsx';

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
  groups: readonly SortRuleGroup[];
  unoffered: readonly SortRuleOption[];
  source: FunctionRuleSource | undefined;
  refusalOf: SortRulesFieldProps['refusalOf'];
  rules: readonly SortRule[];
  /** Whether a save was refused, so each parameter says what it needs. */
  showsProblems: boolean;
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
const NO_FUNCTIONS: Functions = Object.freeze({});

const CELL_CLASSES = 'flex min-w-0 flex-1 items-start';

/** The sentences of the “Sort by” list, which lists more than attributes. */
const WORDING = {
  placeholder: sortRuleMessages.placeholder,
  searchOnlyPlaceholder: attributeOrFunctionSearch,
  noMatches: nothingMatchesMessage,
};

/** What a screen reader calls the search box and the list: English. */
const ACCESSIBLE_NAMES = {
  create: ATTRIBUTE_SEARCH_LABEL,
  only: ATTRIBUTE_SEARCH_LABEL,
  list: 'Attributes and functions',
};

/** A choice as the list draws it, with why it cannot be made, if it cannot. */
const pickerOption = (
  { key, label, type, dynamic, contextual, description }: SortRuleOption,
  unavailableReason: string | undefined,
): VariablePickerOption => ({
  value: key,
  label,
  ...(type !== undefined && { type }),
  ...(dynamic === true && { dynamic }),
  ...(contextual === true && { contextual }),
  ...(description !== undefined && { description }),
  ...(unavailableReason !== undefined && { unavailableReason }),
});

/** The shape that a rule's new choice replaces, whatever it was. */
const NO_CHOICE = {
  type: undefined,
  property: undefined,
  contextual: undefined,
  function: undefined,
  uses: undefined,
  direction: undefined,
  order: undefined,
};

/** A function that a rule sorts by, as a value that a change can lose. */
const asValue = (
  id: string | undefined,
  data: FunctionPillData | undefined,
): ValueDraft => ({
  uses: data?.uses ?? {},
  value: id === undefined ? undefined : { value: functionValueName(id) },
});

/**
 * The parameters of the function that a rule sorts by, beneath the rule, and
 * how a choice of the “Sort by” control and a change of a parameter are
 * written. A function whose parameters are all valid is one of the stage's
 * functions; until they are, it is kept in the rule (`uses`), so that the stage
 * never has one that is incomplete.
 */
function useSortFunction(
  rule: SortRule,
  onUpdate: ArrayFieldItemProps<SortRule>['onUpdate'],
) {
  const { source } = useSortRulesContext();
  const id = sortFunctionIdOf(rule);
  const functions = source?.functions ?? NO_FUNCTIONS;
  const draft = useMemo(
    () => sortFunctionDraft(rule, functions),
    [functions, rule],
  );
  // What is typed while it already means the stored value, such as “1.” before
  // “1.5”: the stage's function has only the number.
  const [typed, setTyped] = useState<FunctionPillData>();
  const isTyped =
    id !== undefined &&
    draft !== undefined &&
    typed !== undefined &&
    rule.uses === undefined &&
    isEqual(pillUses(id, typed), pillUses(id, draft));
  const data = isTyped ? typed : draft;

  const write = (
    nextId: string,
    next: FunctionPillData,
    change: Partial<SortRule> = {},
  ) => {
    const uses = pillUses(nextId, next);
    setTyped(next);
    if (uses !== undefined) source?.add?.(uses);
    onUpdate?.({
      ...change,
      function: nextId,
      uses: uses === undefined ? next.uses : undefined,
    });
  };
  return { id, data, write };
}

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
  const {
    arrayName,
    typed,
    groups,
    unoffered,
    source,
    refusalOf,
    rules,
    showsProblems,
  } = useSortRulesContext();
  const { hasEdited, markEdited } = useEditedCells();
  const confirmChange = useConfirmChange();
  const choiceCell = useRef<HTMLDivElement>(null);
  const interactionDisabled = disabled || readOnly;
  const rule = useMemo(() => stripManagedProperties(item), [item]);
  // Bound to the committed position, so a reorder preview cannot relabel it.
  const rowFieldName = `${arrayName}[${committedIndex ?? index}]`;
  const functions = source?.functions ?? NO_FUNCTIONS;
  const key = sortRuleKey(rule, typed, functions);
  const options = useMemo(
    () => [...groups.flatMap((group) => group.options), ...unoffered],
    [groups, unoffered],
  );
  const chosen = options.find((option) => option.key === key);
  const sortFunction = useSortFunction(rule, onUpdate);

  // A choice that another rule already makes is unavailable, except a function
  // whose parameters can be different in each rule, as is one that nothing can
  // be sorted by.
  const pickerGroups = useMemo(() => {
    // A function that is not offered is listed only as this rule's choice.
    const unofferedFunctions = unoffered.filter(
      (option) =>
        option.isFunction === true &&
        (option.unusable !== undefined || option.key === key),
    );
    const used = new Set(
      rules.map((other) => sortRuleKey(other, typed, functions)),
    );
    return withFunctions(groups, unofferedFunctions, intl).map(
      (group): VariablePickerGroup => ({
        ...group,
        options: group.options.map((option) =>
          pickerOption(
            option,
            option.unusable?.reason ??
              (option.repeatable !== true &&
              option.key !== key &&
              used.has(option.key)
                ? intl.formatMessage(sortRuleMessages.usedByAnotherRule)
                : undefined),
          ),
        ),
      }),
    );
  }, [functions, groups, intl, key, rules, typed, unoffered]);
  const pickerOptions = useMemo(
    () =>
      unoffered
        .filter((option) => option.isFunction !== true)
        .map((option) => pickerOption(option, option.unusable?.reason)),
    [unoffered],
  );

  const choose = (next: unknown) => {
    markEdited('property', next, key);
    const option = options.find((candidate) => candidate.key === next);
    if (
      option === undefined ||
      option.unusable !== undefined ||
      option.key === key
    ) {
      return;
    }
    const before = asValue(sortFunction.id, sortFunction.data);
    const row = parseFunctionRow(option.key);
    if (row === undefined) {
      confirmChange(
        before,
        asValue(undefined, undefined),
        () => onUpdate?.({ ...NO_CHOICE, ...option.rule }),
        listControlIn(choiceCell),
      );
      return;
    }
    const pill = newPill(
      row.kind,
      row.role,
      Object.keys(source?.codebook?.node ?? {}),
    );
    confirmChange(
      before,
      asValue(pill.id, pill.data),
      () => sortFunction.write(pill.id, pill.data, NO_CHOICE),
      listControlIn(choiceCell),
    );
  };

  // A function whose parameters are complete, but that nothing can be sorted
  // by, says so at once: the choice in the list is not at fault.
  const refusal =
    chosen?.unusable !== undefined || rule.uses !== undefined
      ? undefined
      : refusalOf?.(rule, functions);
  const choiceErrors =
    refusal === undefined ? cellIssues(requiredCell(key)) : [refusal];
  const showChoiceErrors =
    refusal !== undefined || (hasEdited('property') && choiceErrors.length > 0);

  const functionKeys = useMemo(
    () =>
      new Set(
        options.flatMap(({ key: each, isFunction }) =>
          isFunction === true ? [each] : [],
        ),
      ),
    [options],
  );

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
        <div ref={choiceCell} className={CELL_CLASSES}>
          <UnconnectedField
            name={`${rowFieldName}.property`}
            label={intl.formatMessage(sortRuleMessages.sortByLabel)}
            component={VariablePickerField}
            options={pickerOptions}
            groups={pickerGroups}
            optionPill={(option) =>
              functionKeys.has(option.value) && source !== undefined
                ? rowPill(source.naming, option)
                : { name: option.label }
            }
            wording={WORDING}
            accessibleNames={ACCESSIBLE_NAMES}
            value={key}
            onChange={choose}
            errors={choiceErrors}
            showErrors={showChoiceErrors}
            aria-invalid={showChoiceErrors}
            disabled={interactionDisabled}
          />
        </div>
        {key !== undefined && <div className={CELL_CLASSES}>{valueCell()}</div>}
        {source !== undefined &&
          sortFunction.id !== undefined &&
          sortFunction.data !== undefined && (
            <div className="w-full">
              <NestedParameters
                rootId={sortFunction.id}
                ofUse={sortFunction.id}
                data={sortFunction.data}
                onChange={(next) => {
                  if (sortFunction.id !== undefined) {
                    sortFunction.write(sortFunction.id, next);
                  }
                }}
                source={source}
                showsProblems={showsProblems}
                confirmChange={confirmChange}
                disabled={disabled}
                readOnly={readOnly}
              />
            </div>
          )}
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
  /** Every choice of the “Sort by” control. See `sortRuleGroups`. */
  groups: readonly SortRuleGroup[];
  /** What rules name that is not offered. See `unofferedSortOptions`. */
  unoffered?: readonly SortRuleOption[];
  /**
   * The stage's functions, how to add one, and what their parameters can read.
   * Absent where nothing owns the rules: no function is then offered.
   */
  source?: FunctionRuleSource;
  /**
   * Why a rule cannot sort by the function that it names, encoded, if it
   * cannot: what the parameters of the function read.
   */
  refusalOf?: (rule: unknown, functions: Functions) => string | undefined;
};

const NO_OPTIONS: readonly SortRuleOption[] = [];

/**
 * One ordered list of sort rules. Each rule names an attribute, a dynamic
 * attribute, a contextual attribute or a function in its “Sort by” control. A
 * rule that sorts by the options of a categorical or ordinal attribute, or by
 * node type,
 * puts them in order in a reorderable list; any other rule sorts in a
 * direction. The parameters of a function are beneath its rule.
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
  groups,
  unoffered = NO_OPTIONS,
  source,
  refusalOf,
  ...arrayFieldProps
}: SortRulesFieldProps) {
  const showsProblems = arrayFieldProps['aria-invalid'] === true;
  const context = useMemo<SortRulesContextValue>(
    () => ({
      arrayName: name,
      typed,
      groups,
      unoffered,
      source,
      refusalOf,
      rules: value,
      showsProblems,
    }),
    [name, typed, groups, unoffered, source, refusalOf, value, showsProblems],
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
