import { Ban } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import { defineMessages, joinNameSteps } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@codaco/fresco-ui/Table';
import {
  columnCanBeStoredIn,
  escapeMarkdownText,
  type Variable,
} from '@codaco/protocol-validation';
import { normalizeForComparison } from '@codaco/shared-consts';

import { localizedFromText } from '../localization/localizedText.ts';
import {
  useLocalizedText,
  useProtocolLocalization,
} from '../localization/ProtocolLocalization.tsx';
import {
  type AttributeSubject,
  variablesForSubject,
} from '../protocol-context.ts';
import type { DataFileColumn } from '../resources/types.ts';
import {
  creatableTypesFor,
  type ColumnMappingEntry,
  optionValuesFor,
  readColumnMapping,
  useCreateColumnAttribute,
} from '../sections/data-file-columns/useColumnMapping.ts';
import {
  NewAttributeTypeStep,
  useNewAttribute,
} from '../sections/form-document/NewAttributeTypeStep.tsx';
import { useProtocolContext } from '../state/protocolContext.ts';
import {
  type VariableNameScope,
  variableNameScope,
} from './variableNameRules.ts';
import VariablePickerField, {
  type CreateOptionOutcome,
  type VariablePickerOption,
} from './VariablePickerField.tsx';
import type { PickerListAction } from './VariablePickerList.tsx';
import { VariablePill } from './VariablePill.tsx';

const columnMappingMessages = defineMessages({
  headingColumn: {
    id: 'protocolBuilder.columnMapping.headingColumn',
    defaultMessage: 'Column',
    description:
      'Heading of the first column of the table that maps the columns of a data file to attributes. Each row of the table is one column of the file.',
  },
  attributeColumn: {
    id: 'protocolBuilder.columnMapping.attributeColumn',
    defaultMessage: 'Attribute',
    description:
      'Heading of the second column of the table that maps the columns of a data file to attributes. Each row has a list from which the researcher chooses the attribute that stores the column of the file.',
  },
  noColumns: {
    id: 'protocolBuilder.columnMapping.noColumns',
    defaultMessage: 'The data file has no columns to map.',
    description:
      'Shown in place of the table that maps the columns of a data file to attributes, when the file has no columns.',
  },
  notMapped: {
    id: 'protocolBuilder.columnMapping.notMapped',
    defaultMessage: 'Not mapped',
    description:
      'Shown inside a row’s attribute picker while the column of the data file is not stored in any attribute.',
  },
  leaveUnmapped: {
    id: 'protocolBuilder.columnMapping.leaveUnmapped',
    defaultMessage: 'Leave this column unmapped',
    description:
      'Row in the attribute list of a column that is mapped to an attribute. Choosing it stores the column of the data file in no attribute, so the nodes that the stage creates do not include it.',
  },
  createFromHeading: {
    id: 'protocolBuilder.columnMapping.createFromHeading',
    defaultMessage: 'Create a new attribute named “{heading}”',
    description:
      'Row in the attribute list of a column that adds an attribute to the codebook, named after the column’s heading, and stores the column in it. heading is the column’s heading in the data file and is not translated.',
  },
  columnUsesAttribute: {
    id: 'protocolBuilder.columnMapping.columnUsesAttribute',
    defaultMessage: 'The “{column}” column already uses this attribute.',
    description:
      'Shown under an attribute that cannot be chosen in the attribute list of a column, because another column of the data file is already stored in it. column is that column’s heading and is not translated.',
  },
  optionGone: {
    id: 'protocolBuilder.columnMapping.optionGone',
    defaultMessage:
      'The attribute no longer has this option. Choose another one.',
    description:
      'Shown under a row’s attribute picker when the column is mapped to an option of a categorical attribute, and that option has since been deleted from the attribute.',
  },
  encrypted: {
    id: 'protocolBuilder.columnMapping.encrypted',
    defaultMessage:
      'Encrypted attributes cannot store a column, because the data file is stored without encryption.',
    description:
      'Shown under an encrypted attribute, which cannot be chosen, in the attribute list of a column.',
  },
  unstorableValues: {
    id: 'protocolBuilder.columnMapping.unstorableValues',
    defaultMessage:
      '{type, select, number {Some values in this column are not numbers.} boolean {Some values in this column are not Boolean values (true or false).} datetime {Some values in this column are not dates written as YYYY-MM-DD, YYYY-MM or YYYY.} options {Some values in this column are not options of this attribute.} other {Some values in this column cannot be stored in this attribute.}}',
    description:
      'Shown under an attribute that cannot be chosen in the attribute list of a column, and under a row’s attribute picker, when the attribute cannot store some of the values in the column of the data file. type is the kind of attribute: number (a Number or scalar attribute), boolean (a Boolean attribute, which accepts only the values “true” and “false” from the file; these words are in English in the file, so they are not translated), datetime (a Date attribute; YYYY-MM-DD, YYYY-MM and YYYY are the date formats and are not translated), options (an attribute whose answers are chosen from a list of options) or other.',
  },
  notInFile: {
    id: 'protocolBuilder.columnMapping.notInFile',
    defaultMessage: 'Not in the data file',
    description:
      'Badge on a row whose column the mapping names but the chosen data file does not have, for example after the file was replaced by another one.',
  },
  remove: {
    id: 'protocolBuilder.columnMapping.remove',
    defaultMessage: 'Remove',
    description:
      'Button on a row whose column is not in the data file, which removes the row from the mapping.',
  },
});

const OPTION = 'column-mapping:option:';

/**
 * What a column is stored in: an attribute, or one option of a categorical
 * attribute (`option`).
 */
type MappingTarget = Readonly<{ variable: string; option?: string | number }>;

/** The value of the list item that maps a column to `target`. */
const targetValue = ({ variable, option }: MappingTarget): string =>
  option === undefined
    ? variable
    : `${OPTION}${JSON.stringify([variable, option])}`;

/** The target that a list item's value names (`targetValue`). */
const targetOf = (value: string): MappingTarget => {
  if (!value.startsWith(OPTION)) return { variable: value };
  const parsed: unknown = JSON.parse(value.slice(OPTION.length));
  if (
    Array.isArray(parsed) &&
    typeof parsed[0] === 'string' &&
    (typeof parsed[1] === 'string' || typeof parsed[1] === 'number')
  ) {
    return { variable: parsed[0], option: parsed[1] };
  }
  return { variable: value };
};

/** What a mapping entry stores its column in. */
const targetOfEntry = ({
  variable,
  option,
}: ColumnMappingEntry): MappingTarget =>
  option === undefined ? { variable } : { variable, option };

/** One option and an attribute, as one key. Option values compare as text. */
const optionKey = (variable: string, option: string | number) =>
  JSON.stringify([variable, String(option)]);

/** How many of a column's first values its row shows. */
const SHOWN_SAMPLE_COUNT = 2;

/**
 * The kind of attribute that `unstorableValues` names, for an attribute that
 * cannot store a column's values.
 */
const UNSTORABLE_KIND: Readonly<Record<Variable['type'], string>> = {
  number: 'number',
  scalar: 'number',
  boolean: 'boolean',
  datetime: 'datetime',
  categorical: 'options',
  ordinal: 'options',
  text: 'other',
  location: 'other',
};

export type ColumnMappingFieldProps = CreateFormFieldProps<
  Record<string, unknown>[],
  'div',
  {
    /** The columns of the data file, in the order of the file. */
    columns: readonly DataFileColumn[] | undefined;
    /** The node type whose attributes the columns are stored in. */
    subject: AttributeSubject | undefined;
  }
>;

type Row =
  | Readonly<{ kind: 'column'; column: DataFileColumn; target?: MappingTarget }>
  | Readonly<{ kind: 'missing'; heading: string; target: MappingTarget }>;

/**
 * Which columns the mapping stores in each attribute and option, in the order
 * of the mapping: the columns mapped to each whole attribute, the columns
 * mapped to any of the options of each attribute, and the columns mapped to
 * each option (`optionKey`). Every column is kept, so a row can name a column
 * other than its own whichever of them it is.
 */
type MappingUse = Readonly<{
  whole: ReadonlyMap<string, readonly string[]>;
  anyOption: ReadonlyMap<string, readonly string[]>;
  option: ReadonlyMap<string, readonly string[]>;
}>;

/**
 * The name of an attribute, or of one of its options, as a pill shows it. An
 * option is named after its attribute, as in "Category › Friend", joined in the
 * same way as the steps of a name elsewhere in the builder.
 */
const useTargetName = (
  variables: Readonly<Record<string, Readonly<Variable>>>,
) => {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  return useCallback(
    ({ variable, option }: MappingTarget): string | undefined => {
      const held = Object.hasOwn(variables, variable)
        ? variables[variable]
        : undefined;
      if (held === undefined) return undefined;
      if (option === undefined) return held.name;
      const found =
        held.type === 'categorical'
          ? held.options.find(({ value }) => String(value) === String(option))
          : undefined;
      const label =
        found === undefined ? '' : localize(found.label).text.trim();
      return joinNameSteps(intl, [
        held.name,
        label === '' ? String(option) : label,
      ]);
    },
    [intl, localize, variables],
  );
};

/**
 * The table that maps each column of a data file to an attribute of the
 * stage's node type: one row for each column, in the order of the file, with
 * the attribute that stores it, or none. A column that is not mapped is not
 * included in the nodes that the stage creates.
 *
 * In each row the researcher chooses an existing attribute, or creates one
 * and chooses its type from those that can store every one of the column's
 * values. Each attribute stores one column at most, an encrypted attribute
 * stores none, and a column is stored only in an attribute that can store
 * every one of its values (`columnCanBeStoredIn`): a row whose attribute
 * cannot is marked, and the field's rule refuses the mapping until another
 * attribute is chosen.
 *
 * A column of true and false values can instead be stored in one option of a
 * categorical attribute, listed under the attribute as "Category › Friend":
 * true selects the option. Each option stores one column at most, and an
 * attribute stores either one column or columns for its options, not both.
 *
 * A row whose column the data file does not have (the file was replaced by
 * one without it) is marked, and can be removed; the field's rule refuses the
 * mapping until it is.
 */
export default function ColumnMappingField(props: ColumnMappingFieldProps) {
  const {
    id,
    value,
    onChange,
    columns,
    subject,
    disabled = false,
    readOnly = false,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': invalid = false,
  } = props;
  const intl = useAppIntl();
  const scopeId = useId();
  const attributeColumnId = `${scopeId}-attribute`;
  const protocolContext = useProtocolContext();
  const variables = useMemo(
    () =>
      subject === undefined
        ? {}
        : variablesForSubject(protocolContext, subject),
    [protocolContext, subject],
  );
  const mapping = useMemo(() => readColumnMapping(value) ?? [], [value]);
  const locked = disabled || readOnly;

  const rows = useMemo<readonly Row[]>(() => {
    if (columns === undefined) return [];
    const byColumn = new Map(mapping.map((entry) => [entry.column, entry]));
    const inFile = new Set(columns.map(({ heading }) => heading));
    return [
      ...columns.map((column): Row => {
        const entry = byColumn.get(column.heading);
        return {
          kind: 'column',
          column,
          ...(entry === undefined ? {} : { target: targetOfEntry(entry) }),
        };
      }),
      ...mapping
        .filter(({ column }) => !inFile.has(column))
        .map((entry): Row => ({
          kind: 'missing',
          heading: entry.column,
          target: targetOfEntry(entry),
        })),
    ];
  }, [columns, mapping]);

  const write = useCallback(
    (next: readonly ColumnMappingEntry[]) => {
      onChange?.(next.map((entry) => ({ ...entry })));
    },
    [onChange],
  );

  const assign = useCallback(
    (heading: string, target: MappingTarget | undefined) => {
      const others = mapping.filter(({ column }) => column !== heading);
      if (target === undefined) {
        write(others);
        return;
      }
      // In the order of the file, so a mapping reads as the file does.
      const order = new Map(
        (columns ?? []).map(({ heading: name }, index) => [name, index]),
      );
      write(
        [...others, { column: heading, ...target }].toSorted(
          (first, second) =>
            (order.get(first.column) ?? Number.MAX_SAFE_INTEGER) -
            (order.get(second.column) ?? Number.MAX_SAFE_INTEGER),
        ),
      );
    },
    [columns, mapping, write],
  );

  const use = useMemo<MappingUse>(() => {
    const whole = new Map<string, string[]>();
    const anyOption = new Map<string, string[]>();
    const option = new Map<string, string[]>();
    const add = (map: Map<string, string[]>, key: string, column: string) => {
      map.set(key, [...(map.get(key) ?? []), column]);
    };
    for (const entry of mapping) {
      if (entry.option === undefined) {
        add(whole, entry.variable, entry.column);
        continue;
      }
      add(anyOption, entry.variable, entry.column);
      add(option, optionKey(entry.variable, entry.option), entry.column);
    }
    return { whole, anyOption, option };
  }, [mapping]);

  // While the data file is unread there is no table, but a save made then
  // can be refused (`useColumnMappingRule`), so the field is still there to
  // be described by its refusal and marked invalid.
  if (columns === undefined) {
    return (
      <div
        id={id}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid || undefined}
      />
    );
  }

  return (
    <div
      id={id}
      aria-describedby={ariaDescribedBy}
      aria-invalid={invalid || undefined}
      className="flex w-full min-w-0 flex-col"
    >
      {columns.length === 0 ? (
        <p className="text-sm text-current/70 italic">
          {intl.formatMessage(columnMappingMessages.noColumns)}
        </p>
      ) : (
        <>
          {/* Two fifths of the width for the columns of the file, and the rest
              for their attributes, whatever the headings are. */}
          <Table className="min-w-lg">
            <TableHeader>
              <TableRow>
                <TableHead className="w-2/5 pe-3">
                  {intl.formatMessage(columnMappingMessages.headingColumn)}
                </TableHead>
                <TableHead id={attributeColumnId} className="w-3/5 ps-3">
                  {intl.formatMessage(columnMappingMessages.attributeColumn)}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) =>
                row.kind === 'column' ? (
                  <ColumnRow
                    key={`column:${row.column.heading}`}
                    column={row.column}
                    target={row.target}
                    variables={variables}
                    use={use}
                    subject={subject}
                    locked={locked}
                    invalid={invalid}
                    labelledBy={attributeColumnId}
                    onAssign={assign}
                  />
                ) : (
                  <MissingColumnRow
                    key={`missing:${row.heading}`}
                    heading={row.heading}
                    target={row.target}
                    variables={variables}
                    locked={locked}
                    invalid={invalid}
                    onRemove={() => assign(row.heading, undefined)}
                  />
                ),
              )}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
}

/**
 * The cell that names a column: its heading (`id`, which names the row's
 * controls), and below it either the first two values of the column, so that
 * the researcher can tell what it contains, or what is wrong with the column
 * (`problem`). A long heading wraps, and values that do not fit in the
 * cell end with an ellipsis.
 */
function HeadingCell({
  id,
  heading,
  sampleValues = [],
  problem,
}: Readonly<{
  id: string;
  heading: string;
  sampleValues?: readonly string[];
  problem?: string;
}>) {
  const intl = useAppIntl();
  const shown = sampleValues.slice(0, SHOWN_SAMPLE_COUNT);
  return (
    <TableCell className="py-3 pe-3 whitespace-normal">
      <div className="w-0 min-w-full">
        <span
          id={id}
          className="font-monospace text-match-parent block wrap-anywhere"
          dir="auto"
        >
          {heading}
        </span>
        {shown.length > 0 && (
          <span
            data-column-samples
            className="text-match-parent block truncate text-sm text-current/70"
            dir="auto"
          >
            {intl.formatList(
              sampleValues.length > shown.length ? [...shown, '…'] : shown,
              { type: 'unit', style: 'short' },
            )}
          </span>
        )}
        {problem !== undefined && (
          <Badge
            tone="destructive"
            appearance="outline"
            size="sm"
            className="mt-1"
          >
            {problem}
          </Badge>
        )}
      </div>
    </TableCell>
  );
}

type ColumnRowProps = Readonly<{
  column: DataFileColumn;
  target: MappingTarget | undefined;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  use: MappingUse;
  subject: AttributeSubject | undefined;
  locked: boolean;
  /**
   * Whether the field's refusal is shown: a row whose attribute cannot store
   * its values is marked, so a refused save moves focus to its control.
   */
  invalid: boolean;
  /** The id of the heading of the table's attribute column. */
  labelledBy: string;
  onAssign: (heading: string, target: MappingTarget | undefined) => void;
}>;

/**
 * One column of the data file, and the attribute, or the option of an
 * attribute, that stores it. A target that cannot store all of the column's
 * values (`columnCanBeStoredIn`) is marked, with the reason under its
 * control; the field's rule refuses the mapping until another is chosen.
 * While an attribute is being created, the step that asks for its type is in
 * place of the picker.
 */
function ColumnRow({
  column,
  target,
  variables,
  use,
  subject,
  locked,
  invalid,
  labelledBy,
  onAssign,
}: ColumnRowProps) {
  const headingId = useId();
  const { heading } = column;
  const held = target === undefined ? undefined : variables[target.variable];
  const unstorable =
    held !== undefined && !columnCanBeStoredIn(column, held, target?.option);

  const { codebook } = useProtocolContext();
  const nameScope = useMemo(
    () =>
      subject === undefined ? undefined : variableNameScope(codebook, subject),
    [codebook, subject],
  );
  // A new attribute cannot take a name that another attribute or dynamic
  // attribute already has, compared as the codebook compares names when it
  // creates one: ignoring letter case.
  const nameTaken = nameScope?.variables.some(
    ({ name }) =>
      normalizeForComparison(name) === normalizeForComparison(heading),
  );

  // The name of the attribute being created, while its type is chosen.
  const [creating, setCreating] = useState<string | undefined>(undefined);
  const localization = useProtocolLocalization();
  // A new attribute with options has one for each value of the column, named
  // by the value in the protocol's default language.
  const seedOptions = useMemo(() => {
    const values = optionValuesFor(column);
    return localization === undefined ||
      values === undefined ||
      values.length === 0
      ? undefined
      : values.map((value) => ({
          value,
          label: localizedFromText(
            localization,
            escapeMarkdownText(String(value)),
          ),
        }));
  }, [column, localization]);
  const newAttribute = useNewAttribute({
    subject,
    createAttribute: useCreateColumnAttribute(subject, column),
    created: (variable) => {
      setCreating(undefined);
      onAssign(heading, { variable });
    },
    seedOptions,
  });
  const newTypes = useMemo(() => creatableTypesFor(column), [column]);

  // The keyboard goes back to the picker as the type step closes, because the
  // step's own controls go with it.
  const cell = useRef<HTMLDivElement>(null);
  const wasCreating = useRef(false);
  const stepOpen = creating !== undefined && !locked;
  useEffect(() => {
    if (wasCreating.current && !stepOpen) {
      cell.current
        ?.querySelector<HTMLElement>('[data-field-focus-target]')
        ?.focus();
    }
    wasCreating.current = stepOpen;
  }, [stepOpen]);

  return (
    <TableRow
      data-column={heading}
      {...(unstorable ? { 'aria-invalid': invalid } : {})}
    >
      <HeadingCell
        id={headingId}
        heading={heading}
        sampleValues={column.sampleValues}
      />
      <TableCell className="py-3 ps-3 whitespace-normal">
        {/* A long attribute name is cut short; it never widens the table. */}
        <div ref={cell} className="w-0 min-w-full">
          {stepOpen ? (
            <NewAttributeTypeStep
              name={creating}
              types={newTypes}
              refusal={newAttribute.refusal}
              onBack={() => {
                setCreating(undefined);
                newAttribute.clearRefusal();
              }}
              onChoose={(type) => void newAttribute.createAs(creating, type)}
            />
          ) : (
            <ColumnAttributePicker
              column={column}
              target={target}
              variables={variables}
              nameScope={nameScope}
              use={use}
              disabled={locked}
              invalid={invalid && unstorable}
              labelledBy={`${labelledBy} ${headingId}`}
              onChoose={(next) => onAssign(heading, next)}
              {...(subject === undefined
                ? {}
                : {
                    onCreate: (name: string) => {
                      setCreating(name);
                      return Promise.resolve({ status: 'created' });
                    },
                    ...(nameTaken
                      ? {}
                      : { onCreateFromHeading: () => setCreating(heading) }),
                  })}
            />
          )}
          {newAttribute.editor}
        </div>
      </TableCell>
    </TableRow>
  );
}

/** A row whose column the data file does not have. */
function MissingColumnRow({
  heading,
  target,
  variables,
  locked,
  invalid,
  onRemove,
}: Readonly<{
  heading: string;
  target: MappingTarget;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  locked: boolean;
  /**
   * Whether the field's refusal is shown: the rows it is about are marked, so
   * a refused save moves focus to the first one's Remove button.
   */
  invalid: boolean;
  onRemove: () => void;
}>) {
  const intl = useAppIntl();
  const headingId = useId();
  const targetName = useTargetName(variables);
  const held = variables[target.variable];
  return (
    <TableRow data-column={heading} aria-invalid={invalid}>
      <HeadingCell
        id={headingId}
        heading={heading}
        problem={intl.formatMessage(columnMappingMessages.notInFile)}
      />
      <TableCell className="py-3 ps-3 whitespace-normal">
        <div className="flex flex-wrap items-center gap-3">
          <VariablePill
            name={targetName(target) ?? target.variable}
            {...(held === undefined ? { missing: true } : { kind: held.type })}
            size="md"
          />
          {!locked && (
            <Button
              type="button"
              variant="text"
              aria-describedby={headingId}
              data-field-focus-target={invalid ? 'invalid' : undefined}
              onClick={onRemove}
            >
              {intl.formatMessage(columnMappingMessages.remove)}
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

type ColumnAttributePickerProps = Readonly<{
  column: DataFileColumn;
  target: MappingTarget | undefined;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  /** What the name of a new attribute is checked against. */
  nameScope: VariableNameScope | undefined;
  use: MappingUse;
  disabled: boolean;
  /** Whether a refused save is about this row, and sends focus to it. */
  invalid: boolean;
  labelledBy: string;
  /** Stores the column in a target, or in none. */
  onChoose: (target: MappingTarget | undefined) => void;
  /** Starts to create an attribute with the name typed in the list. */
  onCreate?: (name: string) => Promise<CreateOptionOutcome>;
  /**
   * Starts to create an attribute named after the column's heading. Absent
   * when an attribute already has that name.
   */
  onCreateFromHeading?: () => void;
}>;

/** The placeholder of a row's picker: the column is stored nowhere. */
const COLUMN_PICKER_WORDING = {
  placeholder: columnMappingMessages.notMapped,
};

/**
 * The attribute that stores one column, chosen with the attribute picker
 * that every other setting uses. Its list also has a row that creates an
 * attribute named after the column's heading, and one that leaves the column
 * unmapped. An attribute that another column is stored in, that is encrypted,
 * or that cannot store all of the column's values (`columnCanBeStoredIn`), is
 * listed but cannot be chosen, and says why.
 *
 * A column whose values are all true or false can also be stored in one
 * option of a categorical attribute, listed as "Category › Friend". An option
 * that another column is stored in cannot be chosen, and neither can the
 * attribute while columns are stored in its options, nor its options while a
 * column is stored in the attribute.
 */
function ColumnAttributePicker({
  column,
  target,
  variables,
  nameScope,
  use,
  disabled,
  invalid,
  labelledBy,
  onChoose,
  onCreate,
  onCreateFromHeading,
}: ColumnAttributePickerProps) {
  const { heading } = column;
  const intl = useAppIntl();
  const targetName = useTargetName(variables);
  const value = target === undefined ? undefined : targetValue(target);

  const options = useMemo((): VariablePickerOption[] => {
    // Said of the first of `users` that is another column than this row's.
    const usedBy = (users: readonly string[] | undefined) => {
      const other = users?.find((user) => user !== heading);
      return other === undefined
        ? undefined
        : intl.formatMessage(columnMappingMessages.columnUsesAttribute, {
            column: other,
          });
    };
    const optionFor = (
      itemTarget: MappingTarget,
      attribute: Readonly<Variable>,
      taken: string | undefined,
    ): VariablePickerOption => {
      const unavailable = (() => {
        if (attribute.encrypted === true) {
          return {
            unavailableReason: intl.formatMessage(
              columnMappingMessages.encrypted,
            ),
          };
        }
        if (taken !== undefined) return { unavailableReason: taken };
        if (columnCanBeStoredIn(column, attribute, itemTarget.option)) {
          return {};
        }
        return {
          unavailableReason: intl.formatMessage(
            columnMappingMessages.unstorableValues,
            {
              // An option stores only true and false.
              type:
                itemTarget.option === undefined
                  ? UNSTORABLE_KIND[attribute.type]
                  : 'boolean',
            },
          ),
        };
      })();
      return {
        value: targetValue(itemTarget),
        label: targetName(itemTarget) ?? attribute.name,
        type: attribute.type,
        ...unavailable,
      };
    };
    // Options are offered for a column of true and false values, and for the
    // attribute whose option the column is stored in now.
    const offersOptions = column.storableTypes.includes('boolean');

    const listed = Object.entries(variables).flatMap(([id, attribute]) => {
      const whole = optionFor(
        { variable: id },
        attribute,
        usedBy(use.whole.get(id)) ?? usedBy(use.anyOption.get(id)),
      );
      if (
        attribute.type !== 'categorical' ||
        !(
          offersOptions ||
          (id === target?.variable && target.option !== undefined)
        )
      ) {
        return [whole];
      }
      return [
        whole,
        ...attribute.options.flatMap(({ value: option }) =>
          typeof option === 'string' || typeof option === 'number'
            ? [
                optionFor(
                  { variable: id, option },
                  attribute,
                  usedBy(use.whole.get(id)) ??
                    usedBy(use.option.get(optionKey(id, option))),
                ),
              ]
            : [],
        ),
      ];
    });
    // An option that has been deleted from its attribute is still named.
    if (
      target?.option !== undefined &&
      !listed.some((option) => option.value === targetValue(target))
    ) {
      listed.push({
        value: targetValue(target),
        label: targetName(target) ?? String(target.option),
        type: 'categorical',
        unavailableReason: intl.formatMessage(columnMappingMessages.optionGone),
      });
    }
    return listed;
  }, [column, heading, intl, target, targetName, use, variables]);

  const actions = useMemo(
    (): PickerListAction[] => [
      ...(onCreateFromHeading === undefined
        ? []
        : [
            {
              id: 'create-from-heading',
              label: intl.formatMessage(
                columnMappingMessages.createFromHeading,
                { heading },
              ),
              onAction: onCreateFromHeading,
            },
          ]),
      ...(target === undefined
        ? []
        : [
            {
              id: 'unmap',
              label: intl.formatMessage(columnMappingMessages.leaveUnmapped),
              icon: <Ban aria-hidden className="size-5" />,
              onAction: () => onChoose(undefined),
            },
          ]),
    ],
    [heading, intl, onChoose, onCreateFromHeading, target],
  );
  return (
    <VariablePickerField
      aria-labelledby={labelledBy}
      aria-invalid={invalid}
      disabled={disabled}
      options={options}
      actions={actions}
      wording={COLUMN_PICKER_WORDING}
      value={value}
      onChange={(next) => {
        if (next !== undefined && next !== value) onChoose(targetOf(next));
      }}
      {...(onCreate === undefined
        ? {}
        : { onCreateOption: onCreate, nameScope })}
    />
  );
}
