import { Redacted } from 'effect';
import { isEqual } from 'es-toolkit';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { MessageRule } from '@codaco/fresco-ui/form/validation/helpers';
import {
  columnCanBeStoredIn,
  hasDataFileOption,
  matchColumnsToVariables,
  type OptionColumnTarget,
  optionColumnTarget,
  type Variables,
  type VariableType,
} from '@codaco/protocol-validation';
import {
  CodebookNameSchema,
  normalizeCodebookName,
} from '@codaco/shared-consts';

import { type CodebookSubject } from '../../codebook/editing.ts';
import { useCreateCodebookVariable } from '../../codebook/useCodebookVariableEdits.ts';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import {
  useJoinStageStep,
  useStageRestoreCount,
} from '../../form/StageHistoryProvider.tsx';
import { useRecheckWhenChanged } from '../../form/useRecheckWhenChanged.ts';
import {
  type ProtocolBuilderProtocolContext,
  variablesForSubject,
} from '../../protocol-context.ts';
import { useResourceInspection } from '../../resources/components/useResourceInspection.ts';
import type { DataFileColumn } from '../../resources/types.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { useLatest } from '../../state/useLatest.ts';
import type { FieldCodebookWrites } from '../form-document/fieldCodebookWrites.ts';

/**
 * One column of a data file and the attribute that it is stored in, or the
 * option of a categorical attribute that it is mapped to (`option`): such a
 * column holds true or false, and true selects the option.
 */
export type ColumnMappingEntry = Readonly<{
  column: string;
  variable: string;
  option?: string | number;
}>;

const messages = defineMessages({
  missingColumns: {
    id: 'protocolBuilder.columnMapping.missingColumns',
    defaultMessage:
      'Some of the columns that are mapped are not in the data file. Remove their rows, or choose a data file that has these columns.',
    description:
      'Refusal shown under the table that maps the columns of a data file to attributes, when the mapping names a column that the chosen data file does not have, for example after the file was replaced by another one. Each such row is marked in the table and has a Remove button.',
  },
  stillReading: {
    id: 'protocolBuilder.columnMapping.stillReading',
    defaultMessage:
      'The data file is still being read, so its columns are not mapped yet. Save again in a moment.',
    description:
      'Refusal shown with the table that maps the columns of a data file to attributes, when the researcher saves after choosing a data file (or a node type) and before the file’s columns have been read, so the columns could not be mapped yet.',
  },
  fileUnreadable: {
    id: 'protocolBuilder.columnMapping.fileUnreadable',
    defaultMessage:
      'The data file could not be read, so its columns could not be mapped to attributes. Choose another data file, or try again later.',
    description:
      'Refusal shown with the table that maps the columns of a data file to attributes, when the researcher saves after choosing a data file (or a node type) whose file could not be read, so its columns could not be mapped.',
  },
  valuesCannotBeStored: {
    id: 'protocolBuilder.columnMapping.valuesCannotBeStored',
    defaultMessage:
      'Some columns are mapped to attributes that cannot store their values. Choose another attribute for each marked row, or leave the column unmapped.',
    description:
      'Refusal shown under the table that maps the columns of a data file to attributes, when a column is mapped to an attribute whose type cannot store some of the column’s values, for example a column of names mapped to a Number attribute. Each such row is marked in the table and says why.',
  },
});

const MISSING_COLUMNS = createMessageError(messages.missingColumns);
const STILL_READING = createMessageError(messages.stillReading);
const FILE_UNREADABLE = createMessageError(messages.fileUnreadable);
const VALUES_CANNOT_BE_STORED = createMessageError(
  messages.valuesCannotBeStored,
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A stored column mapping, read defensively: `undefined` when there is none,
 * and only its well-formed entries when there is one.
 */
export const readColumnMapping = (
  value: unknown,
): ColumnMappingEntry[] | undefined =>
  Array.isArray(value)
    ? value.flatMap((entry: unknown): ColumnMappingEntry[] => {
        if (
          !isRecord(entry) ||
          typeof entry.column !== 'string' ||
          typeof entry.variable !== 'string'
        ) {
          return [];
        }
        const { column, variable, option } = entry;
        return [
          typeof option === 'string' || typeof option === 'number'
            ? { column, variable, option }
            : { column, variable },
        ];
      })
    : undefined;

/**
 * The attributes that a column can be stored in: every attribute of the node
 * type that is not encrypted. A data file is stored in the protocol without
 * encryption, so validation refuses a column mapped to an encrypted
 * attribute.
 */
const mappableVariables = (
  variables: Readonly<Variables>,
): Record<string, { name: string }> =>
  Object.fromEntries(
    Object.entries(variables).flatMap(([id, variable]) =>
      variable.encrypted === true ? [] : [[id, { name: variable.name }]],
    ),
  );

/** The name of the stage's node type, for the words around its attributes. */
export const nodeTypeName = (
  protocolContext: ProtocolBuilderProtocolContext,
  subject: CodebookSubject | undefined,
): string | undefined =>
  subject?.entity === 'node'
    ? protocolContext.codebook.node?.[subject.type]?.name
    : undefined;

/**
 * One option of an attribute, as a key: option values are compared as the
 * schema compares them, so `1` and `"1"` are one option.
 */
const optionKey = (variable: string, option: string | number) =>
  JSON.stringify([variable, String(option)]);

/**
 * The mapping that a data file gets automatically, in the order of
 * `columns`. No column is mapped to an encrypted attribute. `taken` are
 * entries that a mapping keeps, such as the entries that the researcher
 * chose: no column is mapped to an attribute or an option that they use, and
 * no column is stored whole in an attribute whose options they use.
 *
 * - A column whose heading is the id or the name of an attribute of the node
 *   type is stored in that attribute (`matchColumnsToVariables`).
 * - A column whose heading is the name or the id of a categorical attribute
 *   followed by `_` and the value of one of its options, as the network
 *   exporter writes it (`optionColumnTarget`), is mapped to that option, when
 *   the column can be stored in it (`columnCanBeStoredIn`): its every value
 *   is true or false. The first such column for an option is mapped, and no
 *   option of an attribute that a column is stored in whole.
 * - Every other column is not stored.
 */
export const automaticColumnMapping = (
  columns: readonly DataFileColumn[],
  variables: Readonly<Variables>,
  taken: readonly ColumnMappingEntry[] = [],
): ColumnMappingEntry[] => {
  const takenWhole = new Set(
    taken.flatMap(({ variable, option }) =>
      option === undefined ? [variable] : [],
    ),
  );
  const takenAtAll = new Set(taken.map(({ variable }) => variable));
  const takenOptions = new Set(
    taken.flatMap(({ variable, option }) =>
      option === undefined ? [] : [optionKey(variable, option)],
    ),
  );

  // A column cannot be stored whole in an attribute whose options other
  // columns are mapped to, so an attribute with any entry is left out.
  const matched = matchColumnsToVariables(
    columns.map(({ heading }) => heading),
    Object.fromEntries(
      Object.entries(mappableVariables(variables)).filter(
        ([id]) => !takenAtAll.has(id),
      ),
    ),
  );
  const matchOf = (heading: string) =>
    Object.hasOwn(matched, heading) ? matched[heading] : undefined;
  const wholeInFile = new Set(Object.values(matched));

  // Every categorical attribute, encrypted or not, so that a heading for an
  // encrypted attribute's option is not read as an option of another one.
  const categorical = Object.fromEntries(
    Object.entries(variables).filter(
      ([, variable]) => variable.type === 'categorical',
    ),
  );
  const options = new Map<string, OptionColumnTarget>();
  for (const column of columns) {
    if (matchOf(column.heading) !== undefined) continue;
    const target = optionColumnTarget(column.heading, categorical);
    if (target === undefined) continue;
    const { variable, option } = target;
    const definition = variables[variable];
    const key = optionKey(variable, option);
    if (
      definition === undefined ||
      definition.encrypted === true ||
      wholeInFile.has(variable) ||
      takenWhole.has(variable) ||
      takenOptions.has(key) ||
      !columnCanBeStoredIn(column, definition, option)
    ) {
      continue;
    }
    takenOptions.add(key);
    options.set(column.heading, target);
  }

  return columns.flatMap(({ heading: column }): ColumnMappingEntry[] => {
    const variable = matchOf(column);
    if (variable !== undefined) return [{ column, variable }];
    const target = options.get(column);
    return target === undefined ? [] : [{ column, ...target }];
  });
};

/**
 * The entries of a mapping whose attribute can still store a column: an
 * entry naming an attribute that has been deleted or encrypted is dropped,
 * because there is nothing left for its column to be stored in, and so is an
 * entry naming an option that its attribute no longer has.
 */
export const withMappableTargets = (
  mapping: readonly ColumnMappingEntry[],
  variables: Readonly<Variables>,
): ColumnMappingEntry[] => {
  const mappable = mappableVariables(variables);
  return mapping.filter(({ variable, option }) => {
    if (!Object.hasOwn(mappable, variable)) return false;
    const target = variables[variable];
    return (
      option === undefined ||
      (target !== undefined && hasDataFileOption(target, option))
    );
  });
};

/**
 * The mapping of a stage whose data file has been replaced by another.
 *
 * Every entry that the stage had is kept, so the attributes that the
 * researcher chose survive the new file. An entry whose column the new file
 * does not have is kept as well, and is reported (`missingColumns`) until the
 * researcher removes it or chooses a file that has the column. Each column of
 * the new file that is not mapped yet is mapped automatically
 * (`automaticColumnMapping`), to an attribute or an option that no kept
 * entry uses.
 *
 * The columns of the new file come first, in the order of the file, and the
 * entries for missing columns after them.
 */
export const mappingForReplacedFile = (
  previous: readonly ColumnMappingEntry[],
  columns: readonly DataFileColumn[],
  variables: Readonly<Variables>,
): ColumnMappingEntry[] => {
  const kept = withMappableTargets(previous, variables);
  const keptByColumn = new Map(kept.map((entry) => [entry.column, entry]));
  const automatic = new Map(
    automaticColumnMapping(
      columns.filter(({ heading }) => !keptByColumn.has(heading)),
      variables,
      kept,
    ).map((entry) => [entry.column, entry]),
  );
  const inFile = new Set(columns.map(({ heading }) => heading));
  return [
    ...columns.flatMap(({ heading }) => {
      const entry = keptByColumn.get(heading) ?? automatic.get(heading);
      return entry === undefined ? [] : [entry];
    }),
    ...kept.filter(({ column }) => !inFile.has(column)),
  ];
};

/**
 * The columns of a mapping whose attribute cannot store every one of their
 * values (`columnCanBeStoredIn`), such as a column of names mapped to a
 * number attribute, or to an option of a categorical attribute, which stores
 * only true and false. An entry whose column the file does not have, or whose
 * attribute does not exist, is not judged here.
 */
export const columnsWithUnstorableValues = (
  mapping: readonly ColumnMappingEntry[],
  columns: readonly DataFileColumn[],
  variables: Readonly<Variables>,
): string[] => {
  const byHeading = new Map(columns.map((column) => [column.heading, column]));
  return mapping.flatMap(({ column, variable, option }) => {
    const read = byHeading.get(column);
    const target = Object.hasOwn(variables, variable)
      ? variables[variable]
      : undefined;
    return read !== undefined &&
      target !== undefined &&
      !columnCanBeStoredIn(read, target, option)
      ? [column]
      : [];
  });
};

/** The columns that a mapping names and the data file does not have. */
export const missingColumns = (
  mapping: readonly ColumnMappingEntry[],
  columns: readonly string[],
): string[] => {
  const inFile = new Set(columns);
  return mapping
    .map(({ column }) => column)
    .filter((column) => !inFile.has(column));
};

/**
 * The columns of a network data file, read through the resource gateway, in
 * the order of the file.
 *
 * `columns` is `undefined` until the file that `resourceId` names has been
 * read, and while it cannot be read; `problem` is then the host's own words
 * for what went wrong. An EMPTY list is a file that was read and has no
 * columns.
 */
export function useDataFileColumns(resourceId: string | undefined): Readonly<{
  columns: readonly DataFileColumn[] | undefined;
  problem?: string;
}> {
  const { inspection, failure } = useResourceInspection(resourceId);
  return useMemo(
    () => ({
      columns:
        inspection?.columns === undefined
          ? undefined
          : Redacted.value(inspection.columns),
      ...(failure === undefined ? {} : { problem: failure.message }),
    }),
    [failure, inspection],
  );
}

type MaintainedColumnMapping = Readonly<{
  /** The data file whose columns are mapped; `undefined` while none is. */
  resourceId: string | undefined;
  /**
   * The data file that the mapping held when the editor opened was made for,
   * where that is not `resourceId`: a side panel's dialog that opened on
   * another source.
   */
  mappedFor?: string | undefined;
  /** The node type whose attributes the columns are mapped to. */
  subject: CodebookSubject | undefined;
  /** The columns of the data file, once it has been read. */
  columns: readonly DataFileColumn[] | undefined;
  /** The mapping held now. */
  mapping: unknown;
  /** No change can be written. */
  readOnly: boolean;
  /** Writes a mapping. */
  write: (mapping: ColumnMappingEntry[]) => void;
}>;

/**
 * Keeps a column mapping in step with its data file and node type.
 *
 * - With no mapping, the file's columns are mapped automatically
 *   (`automaticColumnMapping`).
 * - When another node type is chosen, the columns are mapped again for the
 *   new type: the old mapping names the old type's attributes.
 * - When another data file is chosen, the mapping is kept and the new file's
 *   unmapped columns are mapped automatically (`mappingForReplacedFile`).
 * - Otherwise the mapping is kept as it is, without the entries whose
 *   attribute can no longer store a column (`withMappableTargets`), so
 *   opening a stage never rewrites a mapping that the researcher made.
 *
 * Nothing is written until the data file has been read.
 *
 * Returns whether the mapping held now was made for the data file and node
 * type chosen now, read when it is asked: `false` from the moment another
 * file or type is chosen until that file's columns have been mapped.
 */
export function useMaintainedColumnMapping({
  resourceId,
  mappedFor = resourceId,
  subject,
  columns,
  mapping,
  readOnly,
  write,
}: MaintainedColumnMapping): () => boolean {
  const protocolContext = useProtocolContext();
  const subjectType =
    subject !== undefined && subject.entity !== 'ego'
      ? subject.type
      : undefined;
  const latestWrite = useLatest(write);
  const join = useJoinStageStep();
  const { storeApi } = useStageEditorForm();
  const restores = useStageRestoreCount(storeApi);

  // What the mapping was last made for, and what has changed since that the
  // mapping has to follow once the new file's columns are known. A new type
  // outweighs a new file: the old mapping names the old type's attributes.
  const basis = useRef({ resourceId: mappedFor, type: subjectType });
  const pending = useRef<'none' | 'file' | 'type'>('none');
  const seenRestores = useRef(restores);

  useEffect(() => {
    if (seenRestores.current !== restores) {
      // Undo or Redo put the file, the type and the mapping back together, so
      // the mapping is the one made for them.
      seenRestores.current = restores;
      pending.current = 'none';
    } else if (basis.current.type !== subjectType) {
      pending.current = 'type';
    } else if (
      basis.current.resourceId !== resourceId &&
      pending.current !== 'type'
    ) {
      pending.current = 'file';
    }
    basis.current = { resourceId, type: subjectType };
    if (
      readOnly ||
      resourceId === undefined ||
      subject === undefined ||
      columns === undefined
    ) {
      return;
    }
    const variables = variablesForSubject(protocolContext, subject);
    const held = readColumnMapping(mapping);
    const next =
      held === undefined || pending.current === 'type'
        ? automaticColumnMapping(columns, variables)
        : pending.current === 'file'
          ? mappingForReplacedFile(held, columns, variables)
          : withMappableTargets(held, variables);
    pending.current = 'none';
    if (!isEqual(next, mapping)) join(() => latestWrite()(next));
  }, [
    columns,
    join,
    latestWrite,
    mapping,
    protocolContext,
    readOnly,
    resourceId,
    restores,
    subject,
    subjectType,
  ]);

  return useCallback(() => pending.current === 'none', []);
}

type ColumnMappingRuleInputs = Readonly<{
  /** The data file whose columns are mapped; `undefined` while none is. */
  resourceId: string | undefined;
  /** The node type whose attributes the columns are mapped to. */
  subject: CodebookSubject | undefined;
  /** The columns of the data file, once it has been read. */
  columns: readonly DataFileColumn[] | undefined;
  /** Why the data file could not be read, in the host's own words. */
  problem: string | undefined;
  /**
   * Whether the mapping held was made for the file and node type chosen now
   * (what `useMaintainedColumnMapping` returns).
   */
  mappingIsCurrent: () => boolean;
}>;

/**
 * The rule that a column mapping is saved by.
 *
 * - While the data file's columns are unknown, a mapping that was made for
 *   this file is kept as it is: a stage opened on a file that cannot be read
 *   now saves the mapping that it has. A mapping that was made for another
 *   file or node type, or no mapping at all, is refused, saying that the file
 *   is still being read or that it could not be read.
 * - Once the columns are known, a mapping that names a column the file does
 *   not have is refused, and so is a mapping that stores a column in an
 *   attribute that cannot store all of its values
 *   (`columnsWithUnstorableValues`).
 *
 * Nothing is judged while no data file is chosen. One identity, reading what
 * it judges when it is asked: a field's rules are registered once, and the
 * columns arrive from the gateway after that.
 */
export function useColumnMappingRule(
  inputs: ColumnMappingRuleInputs,
): MessageRule {
  const protocolContext = useProtocolContext();
  const live = useLatest({ ...inputs, protocolContext });
  // The columns arrive, or the read fails, without the form changing, so the
  // editor's check of the draft is asked to judge the mapping again.
  useRecheckWhenChanged(inputs.columns);
  useRecheckWhenChanged(inputs.problem);
  return useCallback<MessageRule>(
    (value) => {
      const {
        resourceId,
        subject,
        columns,
        problem,
        mappingIsCurrent,
        protocolContext: context,
      } = live();
      if (resourceId === undefined) return undefined;
      const mapping = readColumnMapping(value);
      if (columns === undefined) {
        if (mapping !== undefined && mappingIsCurrent()) return undefined;
        return problem === undefined ? STILL_READING : FILE_UNREADABLE;
      }
      if (mapping === undefined) return undefined;
      if (
        missingColumns(
          mapping,
          columns.map(({ heading }) => heading),
        ).length > 0
      ) {
        return MISSING_COLUMNS;
      }
      if (subject === undefined) return undefined;
      return columnsWithUnstorableValues(
        mapping,
        columns,
        variablesForSubject(context, subject),
      ).length > 0
        ? VALUES_CANNOT_BE_STORED
        : undefined;
    },
    [live],
  );
}

/** The types that a new attribute for a column can have, if they can store it. */
const NEW_ATTRIBUTE_TYPES = [
  'text',
  'number',
  'boolean',
  'datetime',
  'scalar',
  'categorical',
  'ordinal',
] as const satisfies readonly VariableType[];

/**
 * The values of the options that a new categorical or ordinal attribute needs
 * in order to store `column`: one for each different value of the column, in
 * the order of the file, each written as an option's value must be.
 * `undefined` when the column's values cannot be options, or are more than
 * the reading of the file keeps (`MAX_OPTION_VALUES`).
 */
export const optionValuesFor = (
  column: DataFileColumn,
): readonly (string | number)[] | undefined => {
  if (column.optionValues === undefined) return undefined;
  const values = new Map<string, string | number>();
  for (const item of column.optionValues) {
    const value =
      typeof item === 'number' && Number.isInteger(item)
        ? item
        : normalizeCodebookName(String(item));
    values.set(String(value), values.get(String(value)) ?? value);
  }
  const options = [...values.values()];
  return options.every(
    (value) =>
      typeof value === 'number' || CodebookNameSchema.safeParse(value).success,
  )
    ? options
    : undefined;
};

/**
 * The types that a new attribute for `column` can have: those that can store
 * every one of its values. A categorical or an ordinal attribute can when it
 * is created with an option for each of them (`optionValuesFor`).
 */
export const creatableTypesFor = (
  column: DataFileColumn,
): readonly VariableType[] => {
  const options = optionValuesFor(column)?.map((value) => ({ value }));
  return NEW_ATTRIBUTE_TYPES.filter((type) =>
    type === 'categorical' || type === 'ordinal'
      ? options !== undefined && columnCanBeStoredIn(column, { type, options })
      : columnCanBeStoredIn(column, { type }),
  );
};

/**
 * The properties of an attribute of `type` for `column`. A date is stored at
 * the resolution of the column's values, so a column of months is entered
 * with a date picker that asks for a month, as the 8→9 migration creates it.
 */
const attributeShape = (
  type: VariableType,
  column: DataFileColumn,
): Readonly<{
  type: VariableType;
  component?: string;
  parameters?: Readonly<Record<string, unknown>>;
}> =>
  type === 'datetime' &&
  column.inferredType.type === 'datetime' &&
  column.inferredType.resolution === 'month'
    ? { type, component: 'DatePicker', parameters: { type: 'month' } }
    : { type };

/**
 * Creates an attribute of a type that a name finishes, for `column` to be
 * stored in. Kept with the stage's draft, as every codebook change made in a
 * stage editor is.
 */
export function useCreateColumnAttribute(
  subject: CodebookSubject | undefined,
  column: DataFileColumn,
): FieldCodebookWrites['createAttribute'] {
  const create = useCreateCodebookVariable(subject);
  return useCallback(
    (name, type) => create({ name, ...attributeShape(type, column) }),
    [column, create],
  );
}
