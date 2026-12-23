import { toNumber } from 'es-toolkit/compat';
import { Check, Pencil, Trash2 } from 'lucide-react';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentType,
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
  type ArrayFieldItemProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import OptionLabel from '@codaco/fresco-ui/OptionLabel';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type {
  LocalizedString,
  VariableOptions,
} from '@codaco/protocol-validation';
import { toCanonicalText } from '@codaco/shared-consts';

import { LocalizedOptionLabelField } from '../../fields/LocalizedStringField.tsx';
import { asLocalizedString } from '../../localization/localizedText.ts';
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

export type OptionsContextValue = {
  /** Resolved name of the array field these rows belong to. */
  arrayName: string;
  /** Every row, so a cell can see the ones it must not read the same as. */
  rows: readonly OptionValue[];
  /** Where each value would be exported, when the list knows its attribute. */
  exportColumns: OptionExportColumns | undefined;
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
export default function Option({
  item,
  index,
  committedIndex,
  itemCount,
  isSortable,
  dragControls,
  onMove,
  onDelete,
  onEdit,
  onCancel,
  onUpdate,
  isBeingEdited,
  disabled,
  readOnly,
  deleteTriggerRef,
}: ArrayFieldItemProps<OptionValue>) {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const localization = useProtocolLocalization();
  const { arrayName, rows, exportColumns } = useOptionsContext();
  const { hasEdited, markEdited } = useEditedCells();
  const interactionDisabled = disabled || readOnly;
  const rowFieldName = `${arrayName}[${committedIndex ?? index}]`;

  // Refusing to collapse an incomplete row has to reveal why, before the row
  // has necessarily been edited.
  const [forceShowErrors, setForceShowErrors] = useState(false);

  // immediateAdd (see Options.tsx) commits a new option straight into the
  // array via ArrayField's addItem, which never marks it as "being edited" —
  // that only happens through onEdit/startEditing. Enter edit mode ourselves
  // the first time this row mounts still blank, so a freshly added option
  // opens directly into the inline editor instead of an empty summary line.
  const hasAutoOpenedRef = useRef(false);
  useEffect(() => {
    if (hasAutoOpenedRef.current || isBeingEdited) return;
    if (!isOptionLabelEmpty(item.label) || !isOptionValueEmpty(item.value)) {
      return;
    }
    hasAutoOpenedRef.current = true;
    onEdit?.();
  }, [isBeingEdited, item.label, item.value, onEdit]);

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

  const handleFinishEditing = () => {
    if (!isOptionComplete(item)) {
      setForceShowErrors(true);
      return;
    }

    onCancel();
  };

  if (!isBeingEdited) {
    const hasLabel = !isOptionLabelEmpty(item.label);
    const hasValue = !isOptionValueEmpty(item.value);
    const label = localize(item.label);

    return (
      // One line, on the compact list's neutral surface: the handle, the
      // label and the value, and small icon buttons, as a compact rule has.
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
            <span className="text-current/70 italic">
              {intl.formatMessage(messages.untitled)}
            </span>
          )}
          <span className="text-current/70"> — </span>
          <span
            className={cx(
              'font-monospace',
              !hasValue && 'text-current/70 italic',
            )}
          >
            {hasValue
              ? String(item.value)
              : intl.formatMessage(messages.noValue)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton
            icon={<Pencil />}
            variant="text"
            size="sm"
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
            variant="text"
            color="destructive"
            size="sm"
            disabled={interactionDisabled}
            onClick={onDelete}
          />
        </div>
      </div>
    );
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- only catches Escape bubbling up from the focusable editor controls inside; the row is not itself a control
    <div
      className="w-full py-1"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        handleFinishEditing();
      }}
    >
      <div className="mb-2 flex items-center justify-end gap-1">
        <IconButton
          icon={<Check />}
          aria-label="Finish editing option"
          lang="en"
          color="primary"
          size="sm"
          disabled={interactionDisabled}
          onClick={handleFinishEditing}
        />
        <IconButton
          ref={deleteTriggerRef}
          icon={<Trash2 />}
          aria-label={`Remove option ${index + 1}`}
          lang="en"
          variant="text"
          color="destructive"
          size="sm"
          disabled={interactionDisabled}
          onClick={onDelete}
        />
      </div>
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
        errors={labelErrors}
        showErrors={showLabelErrors}
        aria-invalid={showLabelErrors}
        disabled={interactionDisabled}
      />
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
  );
}
