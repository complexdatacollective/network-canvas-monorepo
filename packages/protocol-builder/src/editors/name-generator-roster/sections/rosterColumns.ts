import { useCallback, useEffect, useMemo, useRef } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { resolveFieldErrorTarget } from '@codaco/fresco-ui/form/utils/focusFirstError';
import type { MessageRule } from '@codaco/fresco-ui/form/validation/helpers';
import type { VariableType } from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { UnofferedAttribute } from '../../../fields/sortRules.ts';
import type {
  ColumnOption,
  DanglingCells,
  OptionGetter,
} from '../../../form/arrayFields/MultiSelect.tsx';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import { useRecheckWhenChanged } from '../../../form/useRecheckWhenChanged.ts';
import { variablesForSubject } from '../../../protocol-context.ts';
import type { DataFileColumn } from '../../../resources/types.ts';
import { useDataFileColumns } from '../../../sections/data-file-columns/useColumnMapping.ts';
import { useStageSubject } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import { useLatest } from '../../../state/useLatest.ts';

/** Where a roster stage records the data file it draws its people from. */
export const DATA_SOURCE = 'dataSource';

/**
 * Where a roster stage records which column of its data file is stored in
 * which attribute of its node type.
 */
export const COLUMN_MAPPING = 'columnMapping';

const messages = defineMessages({
  unmappedAttributeReason: {
    id: 'protocolBuilder.rosterColumns.unmappedAttributeReason',
    defaultMessage: 'No column of the data file is mapped to this attribute.',
    description:
      'Shown in the Attribute picker of a roster list, under an attribute that a row still names but to which no column of the data file is mapped, so the people in the roster have no value for it. Also shown in the “Sort by” control of the rule that sets the starting order of the roster, under such an attribute. Also shown after the name of such an attribute beside its checkbox in the roster search settings.',
  },
  unsearchableAttributeReason: {
    id: 'protocolBuilder.rosterColumns.unsearchableAttributeReason',
    defaultMessage: 'Only Text and Number attributes can be searched.',
    description:
      'Shown after the name of an attribute beside its checkbox in the roster search settings. The attribute is of another type, such as Categorical, so a participant’s search cannot match it. “Text” and “Number” are the names that Architect gives to these types of attribute.',
  },
  unsearchableSearchAttribute: {
    id: 'protocolBuilder.rosterColumns.unsearchableSearchAttribute',
    defaultMessage:
      'One of the checked attributes cannot be searched, because it is not a Text or Number attribute. Uncheck that attribute and choose another.',
    description:
      'Refusal shown against the checkboxes of the roster search settings when an attribute of another type, such as Categorical, is still checked. “Text” and “Number” are the names that Architect gives to these types of attribute.',
  },
  usedByAnotherRow: {
    id: 'protocolBuilder.rosterColumns.usedByAnotherRow',
    defaultMessage: 'Another row in this list already uses this attribute.',
    description:
      'Shown in the Attribute picker of one row of a roster list (the attributes shown on a card, or the attributes that participants can sort by), under an attribute that cannot be chosen because another row of the same list already names it.',
  },
  unmappedAttributeRefusal: {
    id: 'protocolBuilder.rosterColumns.unmappedAttributeRefusal',
    defaultMessage:
      'No column of the data file is mapped to the attribute in this row. Choose another attribute or delete the row.',
    description:
      'Shown above a roster list when one of its rows refers to an attribute to which no column of the chosen data file is mapped. Tells the researcher both ways to fix it, because the row looks complete and is not.',
  },
  unmappedSearchAttributeRefusal: {
    id: 'protocolBuilder.rosterColumns.unmappedSearchAttributeRefusal',
    defaultMessage:
      'One of the checked attributes has no column of the data file mapped to it. Uncheck that attribute and choose another.',
    description:
      'Shown above the roster-search checkboxes when a checked attribute has no column of the chosen data file mapped to it. Tells the researcher to uncheck the attribute, because a checkbox has no row to delete and no cell in which to choose another attribute.',
  },
  unreadableDescription: {
    id: 'protocolBuilder.rosterColumns.unreadableDescription',
    defaultMessage:
      'The chosen data file could not be read, so there is nothing to choose from. The settings that this stage already has are kept.',
    description:
      'Shown in place of a roster section’s description when the chosen data file could not be read, so its attributes are not known. Says both why the section offers nothing and that the settings already in the stage are not lost, because the section is showing empty controls over settings that are still there. The reason the file could not be read is shown by the roster-source section, in the host’s own words.',
  },
});

export type RosterColumns = Readonly<{
  /**
   * The attributes of the stage's node type that a column of the data file is
   * mapped to (`columnMapping`), in the order of the mapping: everything a
   * card, sort or search setting may name, because a roster's people carry
   * only these attributes. Each has the attribute's id as its value, its name
   * as its label and its type.
   *
   * `undefined` while no data file is chosen, while the stage has no node
   * type, and while the stage has no mapping yet (the automatic mapping writes
   * one once the file has been read, see `useMaintainedColumnMapping`). An
   * EMPTY list is a real answer: no column is mapped, so every setting the
   * stage holds names an attribute that its people do not carry.
   */
  attributes: readonly ColumnOption[] | undefined;
  /**
   * The columns of the data file, in the order of the file, once the file
   * has been read — and `undefined` until it has been.
   *
   * The two are different answers and every reader has to tell them apart. An
   * EMPTY list is a real fact about a real file: its people carry nothing, so
   * there is nothing to map. `undefined` is the state that says nothing at
   * all — no file chosen yet, the bytes still being read, or a file that could
   * not be read.
   */
  columns: readonly DataFileColumn[] | undefined;
  /** No data file is chosen, so there is nothing to configure against. */
  waiting: boolean;
  /** The file could not be read — its message, in the host's own words. */
  problem?: string;
}>;

const NO_ATTRIBUTES: readonly ColumnOption[] = Object.freeze([]);
const NO_ORPHANS: readonly ColumnOption[] = Object.freeze([]);
const NO_NAMES: readonly string[] = Object.freeze([]);

/**
 * The attributes that a column mapping stores, as options: each attribute of
 * `variables` that an entry names, once, in the order of the mapping. An entry
 * naming an attribute that is no longer in the codebook offers nothing, so a
 * setting that names it is reported like any other unmapped attribute.
 */
const mappedAttributes = (
  mapping: unknown,
  variables: Readonly<
    Record<string, Readonly<{ name: string; type: VariableType }>>
  >,
): readonly ColumnOption[] => {
  if (!Array.isArray(mapping)) return NO_ATTRIBUTES;
  const seen = new Set<string>();
  const attributes: ColumnOption[] = [];
  for (const entry of mapping) {
    if (!isRecord(entry)) continue;
    const { variable } = entry;
    if (
      typeof variable !== 'string' ||
      seen.has(variable) ||
      !Object.hasOwn(variables, variable)
    ) {
      continue;
    }
    seen.add(variable);
    const definition = variables[variable];
    if (definition === undefined) continue;
    attributes.push({
      value: variable,
      label: definition.name,
      type: definition.type,
    });
  }
  return attributes;
};

/**
 * The chosen data file, and the attributes that the roster's people carry.
 *
 * Everything a roster stage configures — which attributes appear on a card,
 * which the participant may sort by, which a search matches against — is
 * chosen from the attributes that the stage's column mapping stores, because
 * a node created from the file carries those and nothing else.
 *
 * The file is read through the resource gateway, which is the only thing in
 * this package that reaches host storage. A stage editor never sees a URL, a
 * path or the bytes.
 */
export function useRosterColumns(): RosterColumns {
  const dataSource = useStageValue(DATA_SOURCE);
  const mapping = useStageValue(COLUMN_MAPPING);
  const subject = useStageSubject('node');
  const protocolContext = useProtocolContext();
  const resourceId =
    typeof dataSource === 'string' && dataSource !== ''
      ? dataSource
      : undefined;
  const { columns, problem } = useDataFileColumns(resourceId);

  const attributes = useMemo(
    () =>
      resourceId === undefined ||
      subject === undefined ||
      !Array.isArray(mapping)
        ? undefined
        : mappedAttributes(
            mapping,
            variablesForSubject(protocolContext, subject),
          ),
    [mapping, protocolContext, resourceId, subject],
  );

  return useMemo(
    () => ({
      attributes,
      columns,
      waiting: resourceId === undefined,
      ...(problem === undefined ? {} : { problem }),
    }),
    [attributes, columns, problem, resourceId],
  );
}

/**
 * What a section chosen from the data file's columns says about itself, and
 * whether it can be edited at all.
 *
 * Three states rather than two, because `RosterColumns.columns` has three
 * (see its own note) and a section reading `waiting` alone collapses two of
 * them. A file the host REFUSED — a manifest entry whose bytes cannot be read,
 * which an imported protocol carrying a broken asset arrives holding — leaves
 * `columns` undefined with a file chosen, so such a section renders enabled under its
 * ordinary description over an empty list: a required Attribute cell inviting a
 * choice among nothing, and a search section inviting the researcher to pick
 * the attributes people would search for when none are offered. The stage still
 * holds the configuration the unreadable file is merely hiding, and the only
 * affordance left on a stranded row is Remove, which destroys it.
 *
 * So the section is disabled and says why. Disabled rather than emptied:
 * nothing is judged (`useOrphanedColumns` deliberately reports no orphan while
 * the columns are unknown), nothing is refused, and a save still round-trips
 * every setting the stage arrived with. `ExternalDataSourceSection` carries the
 * host's own words for what went wrong with the file; this says what that means
 * for the section in front of the researcher.
 *
 * Here rather than as a check in each section, because the distinction belongs
 * to the columns rather than to any one thing chosen from them: the card, sort
 * and search sections ask the same question and have to answer it the same way,
 * and so does the section that maps the columns.
 */
export function useColumnSectionShell(
  columns: RosterColumns,
  description: MessageDescriptor,
  /**
   * Said instead of `description` while no data file has been chosen.
   *
   * Optional: Architect gives some of these sections a sentence for that
   * state and others only the disabled treatment, so a section without one
   * keeps saying what it is for.
   */
  waitingDescription?: MessageDescriptor,
  /** The values of `description`'s arguments. */
  values?: Readonly<Record<string, string>>,
): Readonly<{ description: string; disabled: boolean }> {
  const intl = useAppIntl();
  return useMemo(() => {
    if (columns.waiting) {
      return {
        description: intl.formatMessage(
          waitingDescription ?? description,
          waitingDescription === undefined ? values : undefined,
        ),
        disabled: true,
      };
    }
    if (columns.problem !== undefined) {
      return {
        description: intl.formatMessage(messages.unreadableDescription),
        disabled: true,
      };
    }
    return {
      description: intl.formatMessage(description, values),
      disabled: false,
    };
  }, [
    columns.problem,
    columns.waiting,
    description,
    intl,
    values,
    waitingDescription,
  ]);
}

/**
 * The mapped attributes as a list field's options: each offered once, and one
 * already chosen disabled rather than removed, so the list still reads as
 * every attribute that the roster's people carry.
 *
 * Shared by the two roster sections that pick attributes in rows — card
 * details and sortable properties are the same question asked twice — so an
 * attribute reads the same way wherever the researcher meets it.
 *
 * `orphans` are appended rather than mixed in: they are not mapped
 * attributes, they are ids the rows still hold (see `useOrphanedColumns`), and
 * they arrive already disabled so nothing here can make one choosable.
 *
 * Attributes that are not known yet and a mapping that maps nothing are
 * offered the same way here — as nothing to choose — because a control cannot
 * offer what nobody knows. The difference between them is a judgement about
 * the rows, and it is `useOrphanedColumns` that makes it.
 */
export function useColumnOptionGetter(
  attributes: readonly ColumnOption[] | undefined,
  orphans: readonly ColumnOption[],
): OptionGetter {
  const intl = useAppIntl();
  return useMemo<OptionGetter>(
    () => (fieldName, rowValues, allValues) => {
      if (fieldName !== 'variable') return [];
      const used = usedByOtherRows(
        chosenColumns(allValues),
        rowValues.variable,
      );
      const usedReason = intl.formatMessage(messages.usedByAnotherRow);
      return [
        ...(attributes ?? NO_ATTRIBUTES).map((attribute) =>
          used.has(attribute.value)
            ? { ...attribute, disabled: true, unavailableReason: usedReason }
            : attribute,
        ),
        ...orphans,
      ];
    },
    [attributes, intl, orphans],
  );
}

/**
 * The codebook name and type of an attribute of the stage's node type, by id,
 * for showing an attribute that a setting holds. A deleted attribute is named
 * by its id, and has no type.
 */
function useAttributeOf(): (
  variableId: string,
) => Readonly<{ name: string; type?: VariableType }> {
  const subject = useStageSubject('node');
  const protocolContext = useProtocolContext();
  return useMemo(() => {
    const variables =
      subject === undefined
        ? undefined
        : variablesForSubject(protocolContext, subject);
    return (variableId) => {
      const held =
        variables !== undefined && Object.hasOwn(variables, variableId)
          ? variables[variableId]
          : undefined;
      return held === undefined
        ? { name: variableId }
        : { name: held.name, type: held.type };
    };
  }, [protocolContext, subject]);
}

/**
 * What a researcher is told about a row left pointing at an unmapped
 * attribute.
 *
 * The row is not half-filled — it holds an attribute, and the attribute is
 * exactly the problem — so "every row needs a value in each column" would be both wrong
 * and unhelpful. This one names the situation and both ways out.
 *
 * Encoded rather than formatted: it travels on `DanglingCells.message`, which
 * a `messageRuleValidation` rule hands to the form as a plain string, and
 * `FieldErrors` decodes it where it is read.
 */
const MISSING_COLUMN_MESSAGE = createMessageError(
  messages.unmappedAttributeRefusal,
);

/**
 * The same thing said about a CHECKED column rather than about a row.
 *
 * The situation is identical and the label naming it is the same one, but the
 * ways out are not: a checkbox has no cell to repoint and no row to delete, and
 * telling the researcher to do either would send them looking for controls that
 * are not there. Unchecking is the whole of it, and the sentence says so.
 */
const MISSING_SEARCH_COLUMN_MESSAGE = createMessageError(
  messages.unmappedSearchAttributeRefusal,
);

const UNSEARCHABLE_ATTRIBUTE_MESSAGE = createMessageError(
  messages.unsearchableSearchAttribute,
);

/**
 * Attributes a list names to which no column is mapped, deduped and in the
 * order the list names them.
 *
 * The list is read live from the stage's own value rather than from a committed
 * copy, because these lists are registered on the stage form itself: the moment
 * the researcher lets go of an unmapped attribute the orphan stops being offered, and
 * an orphan must never become choosable again.
 *
 * `named` is what each entry of the list names, in order — a cell of a row for
 * the two list editors, the entry itself for the search checkboxes — and
 * `undefined` when the list holds nothing at all.
 *
 * Nothing is judged while `attributes` is `undefined` (see
 * `RosterColumns.attributes`): every entry would be reported dangling on the
 * strength of a question nobody has answered yet. An empty list is judged in
 * full.
 */
function useOrphanedColumnNames(
  named: readonly unknown[] | undefined,
  attributes: readonly ColumnOption[] | undefined,
): readonly string[] {
  return useMemo(() => {
    if (named === undefined || attributes === undefined) return NO_NAMES;
    // Every mapped attribute counts as offered: here the question is only
    // whether a column is mapped to it.
    const mapped = new Set(attributes.map(({ value }) => value));
    const found = new Set(
      named.filter(
        (name): name is string =>
          typeof name === 'string' && name !== '' && !mapped.has(name),
      ),
    );
    return found.size === 0 ? NO_NAMES : [...found];
  }, [attributes, named]);
}

/**
 * The orphans the registered rule reads, rather than the ones it closed over.
 *
 * A field's validation function is registered once and memoized on a JSON
 * snapshot of its validation props — and a rule is a FUNCTION, which does not
 * survive `JSON.stringify`, so every rule a field will ever run is the one
 * built on its first render. The columns are read from the data file through
 * the gateway and arrive after that render, so a rule built from them would be
 * registered already knowing nothing and would never be asked again.
 *
 * So the rule keeps one identity and reads what is current, which is how
 * fresco-ui keeps a registered rule's MESSAGES current across a language change
 * (`useField`'s `intlRef`) and for the same reason: re-registering a field
 * deletes the errors it is storing, and an error deleted mid-submit is a
 * refusal the researcher never sees.
 */
function useLiveOrphans(values: readonly string[]): () => readonly string[] {
  return useLatest(values);
}

/** The rule's view of one column field, reading the orphans when it is asked. */
function danglingCellsOf(
  fieldName: string,
  liveOrphans: () => readonly string[],
): DanglingCells {
  return {
    fieldName,
    get values() {
      return liveOrphans();
    },
    message: MISSING_COLUMN_MESSAGE,
  };
}

/**
 * Attributes a roster list's rows name to which no column is mapped, as the
 * two things a `MultiSelect` owner needs to hand them back.
 *
 * The value of a cell is the id itself, and the cell renders from the option
 * list, so an id no option carries leaves the control BLANK while the value behind
 * it is untouched — the researcher sees an empty required cell, cannot find
 * out what it points at, and saves the dangling reference straight back.
 *
 * Choosing another data file does not clear these lists: the automatic
 * mapping maps the new file's columns, a row whose attribute is still mapped
 * stands, and a row whose attribute is no longer mapped is reported here.
 */
export function useOrphanedColumns(
  fieldName: string,
  path: string,
  attributes: readonly ColumnOption[] | undefined,
): Readonly<{
  /** Offered back so the cell shows what it holds. Never choosable. */
  options: readonly ColumnOption[];
  /** The array-level rule that refuses a save while a row holds one. */
  dangling: readonly DanglingCells[];
}> {
  const intl = useAppIntl();
  const rows = useStageValue(path);
  const named = useMemo(
    () =>
      Array.isArray(rows)
        ? rows.map((row) =>
            typeof row === 'object' && row !== null
              ? Reflect.get(row, fieldName)
              : undefined,
          )
        : undefined,
    [fieldName, rows],
  );
  const values = useOrphanedColumnNames(named, attributes);
  const liveOrphans = useLiveOrphans(values);
  const attributeOf = useAttributeOf();

  const dangling = useMemo<readonly DanglingCells[]>(
    () => [danglingCellsOf(fieldName, liveOrphans)],
    [fieldName, liveOrphans],
  );

  const options = useMemo(
    () =>
      values.length === 0
        ? NO_ORPHANS
        : values.map((value) => ({
            value,
            label: attributeOf(value).name,
            disabled: true,
            unavailableReason: intl.formatMessage(
              messages.unmappedAttributeReason,
            ),
          })),
    [attributeOf, intl, values],
  );

  return useMemo(() => ({ options, dangling }), [dangling, options]);
}

/**
 * Hands focus back to the field when an option it was just used on stops being
 * offered.
 *
 * An orphan is offered only while it is still checked, which is what keeps a
 * lost column from ever being chosen afresh — and it means unchecking one
 * removes the control that was clicked in the SAME commit. Focus then falls to
 * `<body>`, taking the refusal that named the problem with it, so a researcher
 * following the one instruction the message gives ("Uncheck it and choose
 * another") is returned to the top of the document with nothing said.
 *
 * `QuickAddSection` answers exactly this shape — an accepted offer destroying
 * the control that was pressed — the same way, and for the same reason:
 * `resolveFieldErrorTarget` is the package's one answer to "which control does
 * this field name?", tiers and all, so the field's first surviving checkbox is
 * reached here without a selector of this module's own.
 *
 * Only focus the removal itself destroyed is taken back. A researcher whose
 * focus is on something else has moved on by their own gesture — the list can
 * shrink for reasons other than a click on it, a collaborator's write among
 * them — and pulling them back would undo it.
 */
function useFocusAfterVanishing(path: string, values: readonly string[]): void {
  const offered = useRef(values);
  useEffect(() => {
    const before = offered.current;
    offered.current = values;
    if (values.length >= before.length) return;
    const holder = document.activeElement;
    if (holder !== null && holder !== document.body) return;
    resolveFieldErrorTarget(path)?.focus();
  }, [path, values]);
}

/**
 * The same question asked of a list whose entries ARE attribute ids — the
 * search section's checkboxes — as the two things that list's owner needs.
 *
 * `searchOptions.matchProperties` has the hole the two list editors have, for
 * the same reason: the value is the attribute id itself and the control
 * renders from its option list, so an id no option carries is not rendered at
 * all. A checkbox group is the worst place for that, because nothing is left
 * behind — a row at least shows an empty cell, whereas a checked attribute
 * that is no longer mapped simply is not on screen, and the researcher saves a
 * search matching against an attribute that the roster's people do not carry
 * without ever being told.
 *
 * Two things differ from `useOrphanedColumns`, and both follow from the control
 * rather than from the rule.
 *
 * The orphan is offered ENABLED. A row's orphan option is permanently disabled
 * because the row can still be repointed or deleted, so nothing is lost by
 * making the stale id unchoosable; a checkbox has neither way out, and
 * unchecking is a click on the control itself. Disabled, the refusal below
 * would have no way out at all, and the researcher's only remaining move would
 * be to switch the whole capability off — throwing away the tolerance they set
 * as well. The guarantee the disabling exists for is kept a different way: an
 * orphan is only ever offered while it is still checked, so unchecking it takes
 * it out of the list for good and it can never be chosen afresh — which is what
 * `useFocusAfterVanishing` is here for, because it is also what takes the
 * clicked control off the screen.
 *
 * `attributes` are those that a search can read, and `mapped` is every
 * attribute that a column is mapped to: an attribute that is mapped but cannot
 * be searched, because of its type, is reported for that instead.
 *
 * And the refusal is one plain rule rather than a `DanglingCells`, because
 * there are no cells: the whole field is one value, and `messageRuleValidation`
 * is where this section's other rules already live.
 */
export function useOrphanedColumnChoices(
  path: string,
  attributes: readonly ColumnOption[] | undefined,
  mapped: readonly ColumnOption[] | undefined,
): Readonly<{
  /** Offered back so a checked column is on screen. Gone once unchecked. */
  options: readonly ColumnOption[];
  /** Refuses the save while one is still checked. One stable identity. */
  refusal: MessageRule;
}> {
  const intl = useAppIntl();
  const held = useStageValue(path);
  const named = useMemo(() => (Array.isArray(held) ? held : undefined), [held]);
  const values = useOrphanedColumnNames(named, attributes);
  const unsearchable = useMemo(
    () =>
      values.filter((value) =>
        mapped?.some((attribute) => attribute.value === value),
      ),
    [mapped, values],
  );
  const liveOrphans = useLiveOrphans(values);
  const liveUnsearchable = useLiveOrphans(unsearchable);
  const attributeOf = useAttributeOf();
  useFocusAfterVanishing(path, values);
  // The data file's columns arrive without the form changing, so the
  // editor's check of the draft is asked to judge the refusal below again.
  useRecheckWhenChanged(values);

  const refusal = useCallback<MessageRule>(
    (value) => {
      if (!Array.isArray(value)) return undefined;
      const names = (ids: readonly string[]) =>
        value.some((entry) => typeof entry === 'string' && ids.includes(entry));
      if (names(liveUnsearchable())) return UNSEARCHABLE_ATTRIBUTE_MESSAGE;
      return names(liveOrphans()) ? MISSING_SEARCH_COLUMN_MESSAGE : undefined;
    },
    [liveOrphans, liveUnsearchable],
  );

  const options = useMemo(
    () =>
      values.length === 0
        ? NO_ORPHANS
        : values.map((value) => ({
            value,
            label: attributeOf(value).name,
            type: attributeOf(value).type,
            unavailableReason: intl.formatMessage(
              unsearchable.includes(value)
                ? messages.unsearchableAttributeReason
                : messages.unmappedAttributeReason,
            ),
          })),
    [attributeOf, intl, unsearchable, values],
  );

  return useMemo(() => ({ options, refusal }), [options, refusal]);
}

/**
 * What the starting order's list calls an attribute that a rule names and that
 * no column is mapped to, and what it says of it: the words that the other
 * lists of the roster use.
 */
export function useUnmappedSortAttribute(): (id: string) => UnofferedAttribute {
  const intl = useAppIntl();
  const attributeOf = useAttributeOf();
  return useCallback(
    (id) => ({
      label: attributeOf(id).name,
      reason: intl.formatMessage(messages.unmappedAttributeReason),
      refusal: MISSING_COLUMN_MESSAGE,
    }),
    [attributeOf, intl],
  );
}

/**
 * The values that rows other than the current one name. The current row's
 * value is counted once less, so a row is never told that its own choice is
 * taken.
 */
const usedByOtherRows = (
  values: readonly string[],
  current: unknown,
): ReadonlySet<string> => {
  const others = [...values];
  const own = typeof current === 'string' ? others.indexOf(current) : -1;
  if (own !== -1) others.splice(own, 1);
  return new Set(others);
};

/** The column each row of a list field currently names. */
function chosenColumns(allValues: unknown): string[] {
  if (!Array.isArray(allValues)) return [];
  return allValues.flatMap((row) => {
    if (typeof row !== 'object' || row === null) return [];
    const variable: unknown = Reflect.get(row, 'variable');
    return typeof variable === 'string' ? [variable] : [];
  });
}
