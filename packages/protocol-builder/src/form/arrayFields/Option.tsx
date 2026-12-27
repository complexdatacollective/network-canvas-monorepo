import { isEqual } from 'es-toolkit';
import { toNumber } from 'es-toolkit/compat';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type RefObject,
} from 'react';

import {
  createMessageError,
  defineMessage,
  defineMessages,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import {
  ArrayFieldDragHandle,
  stripManagedProperties,
  type ArrayFieldItemProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import OptionLabel from '@codaco/fresco-ui/OptionLabel';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { asLocalizedString } from '@codaco/protocol-builder-core/operations/localizedStrings';
import type {
  LocalizedString,
  VariableOptions,
} from '@codaco/protocol-validation';
import { toCanonicalText } from '@codaco/shared-consts';

import { LocalizedOptionLabelField } from '../../fields/LocalizedStringField.tsx';
import {
  useLocalizedText,
  useProtocolLocalization,
} from '../../localization/ProtocolLocalization.tsx';
import {
  cellIssues,
  invalidOptionValue,
  isDuplicatedInColumn,
  isSameOptionValue,
  optionExportColumnIssue,
  optionLabelIssues,
  requiredCell,
  type OptionExportColumns,
} from './cellRules.ts';
import {
  isOptionComplete,
  isOptionLabelEmpty,
  isOptionValueEmpty,
} from './optionCompleteness.ts';
import { useEditedCells } from './useEditedCells.ts';

export type OptionValue = VariableOptions[number];

/**
 * The word this list uses for one of its rows, handed to everything that says
 * something ABOUT a row — the removal confirmation, a refused write — as a
 * descriptor rather than as a word, so the sentence and the noun in it are
 * settled in the same language at the same moment. See `arrayMessages`.
 */
export const optionNoun = defineMessage({
  id: 'protocolBuilder.option.optionNoun',
  defaultMessage: 'option',
  description:
    'Noun for one row of the list of options a categorical or ordinal attribute offers. Interpolated mid-sentence into things said ABOUT a row ("This option was replaced…"), so it is lower case and singular.',
});

const messages = defineMessages({
  duplicateValueRow: {
    id: 'protocolBuilder.option.duplicateValueRow',
    defaultMessage: 'Values must be unique',
    description:
      'Shown under one option’s value cell when another option in the same list is stored as the same answer. Terse because it sits inside a row.',
  },
  untitled: {
    id: 'protocolBuilder.option.untitled',
    defaultMessage: 'Untitled option',
    description:
      'Stands in for an option’s label on the collapsed row while the researcher has not written one yet.',
  },
  noValue: {
    id: 'protocolBuilder.option.noValue',
    defaultMessage: 'No value',
    description:
      'Stands in for an option’s stored value on the collapsed row while the researcher has not entered one yet.',
  },
  labelLabel: {
    id: 'protocolBuilder.option.labelLabel',
    defaultMessage: 'Label',
    description:
      'Label of the field holding what a participant reads for this option.',
  },
  labelPlaceholder: {
    id: 'protocolBuilder.option.labelPlaceholder',
    defaultMessage: 'Enter a label...',
    description:
      'Placeholder in the empty field holding what a participant reads for this option.',
  },
  valueLabel: {
    id: 'protocolBuilder.option.valueLabel',
    defaultMessage: 'Value',
    description:
      'Label of the field holding what this option is stored and exported as, as opposed to what a participant reads.',
  },
  valuePlaceholder: {
    id: 'protocolBuilder.option.valuePlaceholder',
    defaultMessage: 'Enter a value...',
    description:
      'Placeholder in the empty field holding what this option is stored and exported as.',
  },
});

const FrescoInputField = InputField as ComponentType<Record<string, unknown>>;

/** What an option's VALUE cell complains about. */
const valueIssues = (
  value: unknown,
  rows: readonly OptionValue[],
  exportColumns: OptionExportColumns | undefined,
) =>
  cellIssues(
    requiredCell(value),
    isDuplicatedInColumn(rows, 'value', value, isSameOptionValue)
      ? createMessageError(messages.duplicateValueRow)
      : undefined,
    invalidOptionValue(value),
    optionExportColumnIssue(value, exportColumns),
  );

const isNumberLike = (value: string) =>
  Number.parseInt(value, 10).toString() === value;

/**
 * A numeric-looking option value is stored as a number, matching the protocol
 * schema.
 */
const parseOptionValue = (value: string) => {
  const canonical = toCanonicalText(value);
  return isNumberLike(canonical) ? toNumber(canonical) : canonical;
};

/**
 * One more choice on every row, made beside the option's label and value.
 *
 * The host of the list keeps the choices, because they are not part of the
 * options: it reads and writes the one that belongs to the option it is given.
 */
export type OptionsRowChoice = Readonly<{
  /** The field's label, on every row. */
  label: string;
  choices: readonly Readonly<{ value: string; label: string }>[];
  chosenFor(option: Partial<OptionValue>): string;
  choose(option: Partial<OptionValue>, choice: string): void;
}>;

export type OptionsContextValue = {
  /** Resolved name of the array field these rows belong to. */
  arrayName: string;
  /** Every row, so a cell can see the ones it must not read the same as. */
  rows: readonly OptionValue[];
  /** Where each value would be exported, when the list knows its attribute. */
  exportColumns: OptionExportColumns | undefined;
  /** One more choice on every row, which the list's host keeps. */
  rowChoice: OptionsRowChoice | undefined;
  /** Whether a save has just been refused because of these options. */
  saveRefused: boolean;
};

export const OptionsContext = createContext<OptionsContextValue | null>(null);

const useOptionsContext = () => {
  const context = useContext(OptionsContext);
  if (!context) {
    throw new Error('Option rows must be rendered inside Options.');
  }
  return context;
};

/**
 * One label/value option, edited in place.
 *
 * Rows here are always visible and open into an inline editor rather than a
 * dialog: an option is two short fields, and a list of them is read as a whole.
 */
export default function Option(props: ArrayFieldItemProps<OptionValue>) {
  const { item, isBeingEdited, onEdit } = props;
  const row = useRef<HTMLDivElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const returnsFocus = useRef(false);

  // immediateAdd (see Options.tsx) commits a new option straight into the
  // array via ArrayField's addItem, which never marks it as "being edited" —
  // that only happens through onEdit/startEditing. Enter edit mode ourselves
  // the first time this row mounts still blank, so a freshly added option
  // opens directly into the inline editor instead of an empty summary line.
  // `isUnfinished` is true of such a row until it has a label and a value and is
  // closed: until then, cancelling takes the option away again.
  const [isUnfinished, setIsUnfinished] = useState(
    () => isOptionLabelEmpty(item.label) && isOptionValueEmpty(item.value),
  );
  const hasAutoOpenedRef = useRef(false);
  useEffect(() => {
    if (hasAutoOpenedRef.current || isBeingEdited) return;
    if (!isOptionLabelEmpty(item.label) || !isOptionValueEmpty(item.value)) {
      return;
    }
    hasAutoOpenedRef.current = true;
    onEdit?.();
  }, [isBeingEdited, item.label, item.value, onEdit]);

  // Opening another row closes this one without either button being pressed. A
  // row that is complete by then is an option like any other.
  if (isUnfinished && !isBeingEdited && isOptionComplete(item)) {
    setIsUnfinished(false);
  }

  // The button that closed the row went with its editor, so focus goes to the
  // one that opens it again — but only when the row was closed by its own
  // buttons, not by the opening of another row.
  useLayoutEffect(() => {
    if (isBeingEdited || !returnsFocus.current) return;
    returnsFocus.current = false;
    editTrigger.current?.focus();
  }, [isBeingEdited]);

  // The label takes focus a moment after it is drawn, and the button that was
  // pressed is gone by then. A popover that loses the focused element takes
  // focus for itself, and the label then leaves it there, so focus waits on
  // the row, which stays.
  const handleEdit =
    onEdit &&
    (() => {
      row.current?.focus({ preventScroll: true });
      onEdit();
    });

  return (
    <div ref={row} tabIndex={-1} className="w-full min-w-0 outline-none">
      {isBeingEdited ? (
        <OptionEditor
          {...props}
          isUnfinished={isUnfinished}
          onClosing={() => {
            returnsFocus.current = true;
          }}
        />
      ) : (
        <OptionSummary
          {...props}
          onEdit={handleEdit}
          editTrigger={editTrigger}
        />
      )}
    </div>
  );
}

/** The option on one line: the handle, the label and value, and its buttons. */
function OptionSummary({
  item,
  index,
  itemCount,
  isSortable,
  dragControls,
  onMove,
  onDelete,
  onEdit,
  disabled,
  readOnly,
  deleteTriggerRef,
  editTrigger,
}: ArrayFieldItemProps<OptionValue> &
  Readonly<{ editTrigger: RefObject<HTMLButtonElement | null> }>) {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const { rowChoice } = useOptionsContext();
  const interactionDisabled = disabled || readOnly;
  const hasLabel = !isOptionLabelEmpty(item.label);
  const hasValue = !isOptionValueEmpty(item.value);
  const label = localize(item.label);
  const chosen = rowChoice?.chosenFor(item);
  const chosenLabel = rowChoice?.choices.find(
    ({ value }) => value === chosen,
  )?.label;

  return (
    // One line: the handle, the label and the value, and small icon buttons,
    // as a compact rule has.
    <div className="flex w-full min-w-0 items-center gap-2">
      {isSortable && (
        <ArrayFieldDragHandle
          dragControls={dragControls}
          index={index}
          itemCount={itemCount}
          onMove={onMove}
          disabled={interactionDisabled}
          className="shrink-0"
          label={`Reorder option ${index + 1} of ${itemCount}`}
        />
      )}
      <div className="min-w-0 flex-1 truncate py-1">
        {hasLabel ? (
          <OptionLabel
            label={label.text}
            render={<span lang={label.lang} dir={label.dir} />}
          />
        ) : (
          <span className="italic">
            {intl.formatMessage(messages.untitled)}
          </span>
        )}
        <span> — </span>
        <span className={cx('font-monospace', !hasValue && 'italic')}>
          {hasValue ? String(item.value) : intl.formatMessage(messages.noValue)}
        </span>
      </div>
      {chosenLabel !== undefined && (
        <div className="max-w-1/2 min-w-0 truncate text-sm">{chosenLabel}</div>
      )}
      <div className="flex shrink-0 items-center gap-1">
        <IconButton
          ref={editTrigger}
          icon={<Pencil />}
          variant="text"
          className="focus:outline-current"
          aria-label={`Edit option ${index + 1}`}
          lang="en"
          disabled={interactionDisabled}
          onClick={onEdit}
        />
        <IconButton
          ref={deleteTriggerRef}
          icon={<Trash2 />}
          aria-label={`Remove option ${index + 1}`}
          lang="en"
          // Filled, and with a ring in the row's text colour: red does not
          // stand out from the accent row.
          color="destructive"
          className="focus:outline-current"
          disabled={interactionDisabled}
          onClick={onDelete}
        />
      </div>
    </div>
  );
}

/**
 * How an open option is laid out, by the width of its own row: one line,
 * aligned at the top, wherever everything fits on it, and otherwise stacked
 * with the buttons at the end.
 *
 * The line starts at the least width that it fits in: 17.5rem for the label,
 * whose toolbar wraps in anything narrower, 9rem for the value, and the
 * buttons with the gaps between them. Only the fields' own bottom margin
 * separates them where they are stacked.
 */
const editorLayout = {
  row: 'flex flex-col @min-[34rem]:flex-row @min-[34rem]:items-start @min-[34rem]:gap-x-4',
  label:
    'mb-8 min-w-0 @min-[34rem]:mb-0 @min-[34rem]:min-w-70 @min-[34rem]:flex-3',
  value: 'mb-8 min-w-0 @min-[34rem]:mb-0 @min-[34rem]:flex-2',
  fields: 'contents',
  valueAndChoice: 'contents',
  choice: '',
  buttons: 'flex shrink-0 items-center gap-1 self-end @min-[34rem]:self-start',
};

/**
 * The same with the host's choice, which needs a wider row. In between, the
 * label is on a line of its own, above the value and the choice, and the
 * buttons are in a column of their own beside both lines, where they are when
 * there is one line.
 *
 * The choice is as wide as its longest answer, which depends on the language,
 * so the fields wrap where they no longer fit and not at a set width: first
 * the value and the choice go under the label, then the choice goes under the
 * value.
 */
const editorWithChoiceLayout = {
  row: 'flex flex-col gap-y-8 @min-[35rem]:flex-row @min-[35rem]:items-start @min-[35rem]:gap-x-3',
  fields: 'flex min-w-0 flex-wrap gap-x-3 gap-y-8 @min-[35rem]:flex-1',
  label: 'min-w-0 flex-[4_1_17.5rem]',
  valueAndChoice:
    'flex max-w-full min-w-0 flex-[5_1_auto] flex-wrap gap-x-3 gap-y-8',
  value: 'w-36 min-w-0 flex-[2_1_auto]',
  choice: 'max-w-full min-w-0 flex-[3_1_auto]',
  buttons: 'flex shrink-0 items-center gap-1 self-end @min-[35rem]:self-start',
};

/**
 * The option's fields, with the buttons that close the row after them.
 *
 * Mounted for as long as the row is open. Each change goes to the list as it
 * is typed, so what the option was when the row opened is kept here, for
 * Cancel to put back.
 */
function OptionEditor({
  item,
  index,
  committedIndex,
  onCancel,
  onChange,
  onDiscard,
  onUpdate,
  disabled,
  readOnly,
  isUnfinished,
  onClosing,
}: ArrayFieldItemProps<OptionValue> &
  Readonly<{ isUnfinished: boolean; onClosing: () => void }>) {
  const intl = useAppIntl();
  const localization = useProtocolLocalization();
  const { arrayName, rows, exportColumns, rowChoice, saveRefused } =
    useOptionsContext();
  const { hasEdited, markEdited } = useEditedCells();
  const interactionDisabled = disabled || readOnly;
  const layout =
    rowChoice === undefined ? editorLayout : editorWithChoiceLayout;
  const rowFieldName = `${arrayName}[${committedIndex ?? index}]`;
  const [asOpened] = useState(() => ({
    option: stripManagedProperties<OptionValue>(item),
    choice: rowChoice?.chosenFor(item),
  }));

  // Refusing to close an incomplete row, or to save the list with it, has to
  // reveal why, before the row has necessarily been edited. Kept once shown:
  // correcting one field does not take back what is said about the other.
  const [forceShowErrors, setForceShowErrors] = useState(false);
  if (saveRefused && !forceShowErrors) setForceShowErrors(true);

  // A cell complains once the researcher has edited it, or once the row has
  // been asked to finish — which is the only way a blank row hears about
  // itself, since nothing in it has been touched.
  // Judged as the row reads now, in its committed place, or after the others
  // while it is a draft the list does not hold yet.
  const labelPosition = committedIndex ?? rows.length;
  const labelRows: unknown[] = [...rows];
  labelRows[labelPosition] = item;
  const labelErrors = optionLabelIssues(labelPosition, labelRows, localization);
  const valueErrors = valueIssues(item.value, rows, exportColumns);
  const showLabelErrors =
    (hasEdited('label') || forceShowErrors) && labelErrors.length > 0;
  const showValueErrors =
    (hasEdited('value') || forceShowErrors) && valueErrors.length > 0;

  const finishEditing = () => {
    if (!isOptionComplete(item)) {
      setForceShowErrors(true);
      return;
    }
    onClosing();
    onCancel();
  };

  const cancelEditing = () => {
    if (isUnfinished) {
      onDiscard?.();
      return;
    }
    onClosing();
    if (asOpened.choice !== undefined) {
      rowChoice?.choose(asOpened.option, asOpened.choice);
    }
    // `onChange` replaces the option whole and closes the row; `onCancel` only
    // closes it, for a row in which nothing was changed.
    if (isEqual(stripManagedProperties<OptionValue>(item), asOpened.option)) {
      onCancel();
    } else {
      onChange?.(asOpened.option);
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- only catches Escape bubbling up from the focusable editor controls inside; the row is not itself a control
    <div
      className="@container w-full py-1"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || interactionDisabled) return;
        // A menu that a field opens is drawn elsewhere in the document, but
        // its keys still reach here. Its Escape closes the menu alone.
        if (
          !(event.target instanceof Node) ||
          !event.currentTarget.contains(event.target)
        ) {
          return;
        }
        event.stopPropagation();
        cancelEditing();
      }}
    >
      <div className={layout.row}>
        <div className={layout.fields}>
          <div className={layout.label}>
            <UnconnectedField
              name={`${rowFieldName}.label`}
              label={intl.formatMessage(messages.labelLabel)}
              component={LocalizedOptionLabelField}
              placeholder={intl.formatMessage(messages.labelPlaceholder)}
              value={asLocalizedString(item.label)}
              onChange={(label: LocalizedString | undefined) => {
                // Canonical, escaped and single-line already: `OptionLabelField`
                // owns all three, and withholds the change the editor emits as it
                // mounts — so anything arriving here is an edit the researcher made.
                markEdited('label', label, item.label);
                onUpdate?.({ label });
              }}
              // The button that opened the row went with its one line.
              autoFocus
              errors={labelErrors}
              showErrors={showLabelErrors}
              aria-invalid={showLabelErrors}
              disabled={interactionDisabled}
            />
          </div>
          <div className={layout.valueAndChoice}>
            <div className={layout.value}>
              <UnconnectedField
                name={`${rowFieldName}.value`}
                label={intl.formatMessage(messages.valueLabel)}
                component={FrescoInputField}
                placeholder={intl.formatMessage(messages.valuePlaceholder)}
                value={item.value}
                onChange={(value: unknown) => {
                  const next = parseOptionValue(
                    typeof value === 'string' || typeof value === 'number'
                      ? String(value)
                      : '',
                  );
                  markEdited('value', next, item.value);
                  onUpdate?.({ value: next } as Partial<OptionValue>);
                }}
                errors={valueErrors}
                showErrors={showValueErrors}
                aria-invalid={showValueErrors}
                disabled={interactionDisabled}
              />
            </div>
            {rowChoice !== undefined && (
              <div className={layout.choice}>
                <UnconnectedField
                  name={`${rowFieldName}.choice`}
                  label={rowChoice.label}
                  component={NativeSelectField}
                  options={[...rowChoice.choices]}
                  value={rowChoice.chosenFor(item)}
                  onChange={(choice) => {
                    if (typeof choice === 'string')
                      rowChoice.choose(item, choice);
                  }}
                  disabled={interactionDisabled}
                />
              </div>
            )}
          </div>
        </div>
        <div className={layout.buttons}>
          <IconButton
            icon={<X />}
            aria-label="Cancel editing option"
            lang="en"
            variant="text"
            className="focus:outline-current"
            disabled={interactionDisabled}
            onClick={cancelEditing}
          />
          <IconButton
            icon={<Check />}
            aria-label="Finish editing option"
            lang="en"
            color="primary"
            // Green is too faint for a ring on the accent row.
            className="focus:outline-current"
            disabled={interactionDisabled}
            onClick={finishEditing}
          />
        </div>
      </div>
    </div>
  );
}
