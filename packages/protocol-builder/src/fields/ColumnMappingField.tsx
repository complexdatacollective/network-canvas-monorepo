import { Ban } from 'lucide-react';
import { useCallback, useId, useMemo, useState } from 'react';

import { defineMessages, joinNameSteps } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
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
  type Variable,
} from '@codaco/protocol-validation';
import { normalizeForComparison } from '@codaco/shared-consts';

import type { CodebookSubject } from '../codebook/editing.ts';
import { variableTypeLabel } from '../codebook/variableTypeLabels.ts';
import { useLocalizedText } from '../localization/ProtocolLocalization.tsx';
import { variablesForSubject } from '../protocol-context.ts';
import type { DataFileColumn } from '../resources/types.ts';
import {
  creatableTypesFor,
  type ColumnAttributeType,
  type ColumnMappingEntry,
  readColumnMapping,
  useCreateColumnAttribute,
} from '../sections/data-file-columns/useColumnMapping.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { variableNameScope } from './variableNameRules.ts';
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
      'Heading of the last column of the table that maps the columns of a data file to attributes. Each row has a list from which the researcher chooses the attribute that stores the column of the file.',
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
  typePlaceholder: {
    id: 'protocolBuilder.columnMapping.typePlaceholder',
    defaultMessage: 'Select a type',
    description:
      'Shown inside a row’s Type list while the researcher has not chosen the type of the column yet, such as Text or Number. The type decides which attributes the row’s attribute picker lists.',
  },
  typeFirst: {
    id: 'protocolBuilder.columnMapping.typeFirst',
    defaultMessage: 'Select a type first',
    description:
      'Shown inside a row’s attribute picker, which cannot be opened, while the researcher has not chosen the type of the column in the row’s Type list.',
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
  typeColumn: {
    id: 'protocolBuilder.columnMapping.typeColumn',
    defaultMessage: 'Type',
    description:
      'Heading of the second column of the table that maps the columns of a data file to attributes. Each row has a list from which the researcher chooses the type of the column, such as Text or Number, before choosing an attribute of that type.',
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
    subject: CodebookSubject | undefined;
    /** The data file whose columns are mapped. */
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
 * In each row the researcher first chooses a type, from those that can store
 * every one of the column's values, and then an attribute of that type: an
 * existing one, or a new one. The type of a mapped column is its attribute's
 * type, and choosing another type unmaps the column, because the attribute is
 * no longer one of those listed. Each attribute stores one column at most, an
 * encrypted attribute stores none, and a column is stored only in an attribute
 * that can store every one of its values (`columnCanBeStoredIn`): a row whose
 * attribute cannot is marked, and the field's rule refuses the mapping until
 * another attribute is chosen.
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
  const typeColumnId = `${scopeId}-type`;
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
          {/*
            The first column is as wide as the longest heading of the file, up
            to a limit, and the second as its Type lists, so the attributes take
            the rest.
          */}
          <Table className="min-w-lg">
            <TableHeader>
              <TableRow>
                <TableHead className="pe-3">
                  {intl.formatMessage(columnMappingMessages.headingColumn)}
                </TableHead>
                <TableHead id={typeColumnId} className="px-3">
                  {intl.formatMessage(columnMappingMessages.typeColumn)}
                </TableHead>
                <TableHead id={attributeColumnId} className="w-full ps-3">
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
                    typeLabelledBy={typeColumnId}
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
 * (`problem`). The heading decides the width of the cell, and values that do
 * not fit in it end with an ellipsis.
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
      <div className="w-max max-w-56 min-w-36">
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
            className="text-match-parent block w-0 min-w-full truncate text-sm text-current/70"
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
  subject: CodebookSubject | undefined;
  locked: boolean;
  /**
   * Whether the field's refusal is shown: a row whose attribute cannot store
   * its values is marked, so a refused save moves focus to its control.
   */
  invalid: boolean;
  /** The id of the heading of the table's attribute column. */
  labelledBy: string;
  /** The id of the heading of the table's type column. */
  typeLabelledBy: string;
  onAssign: (heading: string, target: MappingTarget | undefined) => void;
}>;

/**
 * The types that a column can be given: those that a new attribute for it can
 * have, those of the attributes that can store its values, in whole or in one
 * option, and the type of the attribute that it is mapped to now.
 */
const columnTypes = (
  column: DataFileColumn,
  variables: Readonly<Record<string, Readonly<Variable>>>,
  current: Variable['type'] | undefined,
): Variable['type'][] => [
  ...new Set<Variable['type']>([
    ...creatableTypesFor(column),
    ...Object.values(variables)
      .filter(
        (attribute) =>
          columnCanBeStoredIn(column, attribute) ||
          (attribute.type === 'categorical' &&
            column.storableTypes.includes('boolean')),
      )
      .map(({ type }) => type),
    ...(current === undefined ? [] : [current]),
  ]),
];

/**
 * One column of the data file, its type, and the attribute, or the option of an
 * attribute, that stores it. A target that cannot store all of the column's
 * values (`columnCanBeStoredIn`) is marked, with the reason under its
 * control; the field's rule refuses the mapping until another is chosen.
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
  typeLabelledBy,
  onAssign,
}: ColumnRowProps) {
  const intl = useAppIntl();
  const headingId = useId();
  const createAttribute = useCreateColumnAttribute(subject);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  // The type chosen while no attribute is: a mapping stores only attributes.
  const [chosenType, setChosenType] = useState<Variable['type'] | undefined>();
  const { heading } = column;
  const variable = target?.variable;
  const held = variable === undefined ? undefined : variables[variable];
  const types = columnTypes(column, variables, held?.type);
  const type = types.find((each) => each === (held?.type ?? chosenType));
  const creatableType = creatableTypesFor(column).find((each) => each === type);
  const unstorable =
    held !== undefined && !columnCanBeStoredIn(column, held, target?.option);

  // A new attribute cannot take a name that another attribute already has,
  // compared as the codebook compares names when it creates one: ignoring
  // letter case.
  const nameTaken = Object.values(variables).some(
    ({ name }) =>
      normalizeForComparison(name) === normalizeForComparison(heading),
  );

  const chooseType = (next: Variable['type']) => {
    setRefusal(undefined);
    setChosenType(next);
    if (target !== undefined && next !== held?.type) {
      onAssign(heading, undefined);
    }
  };

  const choose = (next: MappingTarget | undefined) => {
    setRefusal(undefined);
    // An unmapped column has no type again.
    setChosenType(undefined);
    onAssign(heading, next);
  };

  // Named after the column: asked from a row of the list, which closes, so
  // the row is busy meanwhile and a refusal is shown under the picker.
  const createFromHeading = async (newType: ColumnAttributeType) => {
    setRefusal(undefined);
    setBusy(true);
    const outcome = await createAttribute(column, newType);
    setBusy(false);
    if (outcome.status === 'refused') {
      setRefusal(outcome.message);
      return;
    }
    onAssign(heading, { variable: outcome.variableId });
  };

  // Named in the list's search box, which stays open on a refusal.
  const createNamed = async (
    newType: ColumnAttributeType,
    name: string,
  ): Promise<CreateOptionOutcome> => {
    setRefusal(undefined);
    const outcome = await createAttribute(column, newType, name);
    if (outcome.status === 'refused') return outcome;
    onAssign(heading, { variable: outcome.variableId });
    return { status: 'created' };
  };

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
      <TableCell className="px-3 py-3 whitespace-normal">
        <div className="w-48">
          <SelectField
            aria-labelledby={`${typeLabelledBy} ${headingId}`}
            aria-required
            placeholder={intl.formatMessage(
              columnMappingMessages.typePlaceholder,
            )}
            value={type ?? ''}
            disabled={locked || busy}
            options={types.map((each) => {
              const label = variableTypeLabel(each);
              return {
                value: each,
                label: label === undefined ? each : intl.formatMessage(label),
              };
            })}
            onChange={(next) => {
              const chosen = types.find((each) => each === next);
              if (chosen !== undefined && chosen !== type) chooseType(chosen);
            }}
          />
        </div>
      </TableCell>
      <TableCell className="py-3 ps-3 whitespace-normal">
        {/* A long attribute name is cut short; it never widens the table. */}
        <div className="w-0 min-w-full">
          <ColumnAttributePicker
            column={column}
            target={target}
            type={type}
            variables={variables}
            use={use}
            disabled={
              locked || busy || (type === undefined && target === undefined)
            }
            invalid={invalid && unstorable}
            labelledBy={`${labelledBy} ${headingId}`}
            onChoose={choose}
            {...(subject === undefined || creatableType === undefined
              ? {}
              : {
                  newType: creatableType,
                  onCreate: (name: string) => createNamed(creatableType, name),
                  ...(nameTaken
                    ? {}
                    : {
                        onCreateFromHeading: () => {
                          void createFromHeading(creatableType);
                        },
                      }),
                })}
          />
          {refusal !== undefined && (
            <p className="text-destructive-ink mt-2 text-sm" role="alert">
              {refusal}
            </p>
          )}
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
      <TableCell colSpan={2} className="py-3 ps-3 whitespace-normal">
        <div className="flex flex-wrap items-center gap-3">
          <VariablePill
            name={targetName(target) ?? target.variable}
            {...(held === undefined ? { missing: true } : { kind: held.type })}
            size="md"
          />
          {!locked && (
            <Button
              type="button"
              size="sm"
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
  /** The type chosen for the column: only its attributes are listed. */
  type: Variable['type'] | undefined;
  variables: Readonly<Record<string, Readonly<Variable>>>;
  use: MappingUse;
  disabled: boolean;
  /** Whether a refused save is about this row, and sends focus to it. */
  invalid: boolean;
  labelledBy: string;
  /** Stores the column in a target, or in none. */
  onChoose: (target: MappingTarget | undefined) => void;
  /** The type of an attribute that the list creates. */
  newType?: ColumnAttributeType;
  /** Creates an attribute with the name typed in the list, and stores the column in it. */
  onCreate?: (name: string) => Promise<CreateOptionOutcome>;
  /**
   * Creates an attribute named after the column's heading. Absent when an
   * attribute already has that name.
   */
  onCreateFromHeading?: () => void;
}>;

/** The placeholder of a row's picker: the column is stored nowhere. */
const COLUMN_PICKER_WORDING = {
  placeholder: columnMappingMessages.notMapped,
};

/** The same, before the row's type is chosen. */
const TYPE_FIRST_WORDING = {
  placeholder: columnMappingMessages.typeFirst,
};

/**
 * The attribute that stores one column, chosen with the attribute picker
 * that every other setting uses. It lists the attributes of the column's type,
 * and also has a row that creates an
 * attribute named after the column's heading, and one that leaves the column
 * unmapped. An attribute that another column is stored in, that is encrypted,
 * or that cannot store all of the column's values (`columnCanBeStoredIn`), is
 * listed under "Not available here", with the reason.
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
  type,
  variables,
  use,
  disabled,
  invalid,
  labelledBy,
  onChoose,
  newType,
  onCreate,
  onCreateFromHeading,
}: ColumnAttributePickerProps) {
  const { heading } = column;
  const intl = useAppIntl();
  const protocolContext = useProtocolContext();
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
      if (attribute.type !== type) return [];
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
  }, [column, heading, intl, target, targetName, type, use, variables]);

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
  const nameScope = useMemo(
    () =>
      variableNameScope('node', variables, protocolContext.codebook.layouts),
    [protocolContext.codebook.layouts, variables],
  );

  return (
    <VariablePickerField
      aria-labelledby={labelledBy}
      aria-invalid={invalid}
      disabled={disabled}
      options={options}
      actions={actions}
      wording={type === undefined ? TYPE_FIRST_WORDING : COLUMN_PICKER_WORDING}
      value={value}
      onChange={(next) => {
        if (next !== undefined && next !== value) onChoose(targetOf(next));
      }}
      {...(onCreate === undefined || newType === undefined
        ? {}
        : {
            onCreateOption: onCreate,
            nameScope,
            newVariableType: newType,
          })}
    />
  );
}
