import { isEqual } from 'es-toolkit';

import { defineMessages } from '@codaco/app-i18n/messages';
import type {
  FieldValue,
  FormSubmissionResult,
} from '@codaco/fresco-ui/form/store/types';
import {
  locateTranslation,
  type TranslationGroup,
  translationGroupsOf,
  type TranslationRow,
} from '@codaco/protocol-builder-core/derived/translationRows';
import {
  type CurrentProtocol,
  type FieldTextProblem,
  findFieldTextProblems,
  type LocaleTag,
  type ProtocolValidationIssue,
  validateProtocol,
} from '@codaco/protocol-validation';

import type { ProtocolEditorHost } from '../../host/editorHost.ts';
import { describeReadOnly } from '../describeEditFailure.ts';
import {
  cellValue,
  readCellValue,
  readTranslationFieldName,
  translationFieldName,
} from './cellNames.ts';
import {
  findRow,
  isBlankTranslation,
  storedTranslation,
  suppliedCellText,
} from './rowText.ts';
import { tableChanges, translationsApplied } from './tableProtocol.ts';
import { describePlace } from './textPlaces.ts';
import {
  describeFieldProblem,
  describeUnusableText,
  type FormStoreApi,
  holdSaveFindings,
  registerTranslationCell,
  takeChangesElsewhere,
  type Words,
} from './translationDrafts.ts';

const messages = defineMessages({
  notSaved: {
    id: 'protocolBuilder.languages.translationTable.notSaved',
    defaultMessage:
      'The translations could not be saved, so nothing was changed. Your translations are still in the table.',
    description:
      'Shown above the translation table when saving fails and selecting Save again would not help. Nothing was saved, and everything typed into the table is still there.',
  },
  notSavedForNow: {
    id: 'protocolBuilder.languages.translationTable.notSavedForNow',
    defaultMessage:
      'The translations could not be saved, so nothing was changed. Your translations are still in the table. Try again.',
    description:
      'Shown above the translation table when saving fails, for example because the connection to the server was lost. Nothing was saved, and everything typed into the table is still there, so the researcher can select Save again.',
  },
  textRemoved: {
    id: 'protocolBuilder.languages.translationTable.textRemoved',
    defaultMessage:
      'This translation cannot be saved, because the wording it belongs to, or its language, has been removed from the protocol.',
    description:
      'Shown above the translation table when saving fails because a translation typed into it belongs to a localized string, or a language, that is no longer in the protocol.',
  },
  problemInPlace: {
    id: 'protocolBuilder.languages.translationTable.problemInPlace',
    defaultMessage:
      'Saving these translations would leave a problem in {place}, so nothing was saved. Details: {details}',
    description:
      'Shown above the translation table when saving is refused because the translations would break a rule of the protocol in a place that is not one of the table’s cells. place names that place, such as “Stage 3” or “Node type”. details is the technical description of the problem, in English, kept for support.',
  },
  problemInNamedPlace: {
    id: 'protocolBuilder.languages.translationTable.problemInNamedPlace',
    defaultMessage:
      'Saving these translations would leave a problem in {place}, “{name}”, so nothing was saved. Details: {details}',
    description:
      'Shown above the translation table when saving is refused because the translations would break a rule of the protocol in a place that is not one of the table’s cells. place names the kind of place, such as “Stage 3” or “Node type”, and name is its name, such as the stage’s name. details is the technical description of the problem, in English, kept for support.',
  },
});

type Values = Readonly<Record<string, FieldValue>>;

/** One cell of the table, by its text's row and its language. */
type CellAt = Readonly<{ row: TranslationRow; locale: LocaleTag }>;

/** The row whose text holds `path`: the one whose path is the longest prefix. */
const rowAt = (
  groups: readonly TranslationGroup[],
  path: readonly PropertyKey[],
): TranslationRow | undefined => {
  let found: TranslationRow | undefined;
  for (const group of groups) {
    for (const row of group.rows) {
      if (
        row.path.length <= path.length &&
        row.path.every((segment, index) => segment === path[index]) &&
        (found === undefined || row.path.length > found.path.length)
      ) {
        found = row;
      }
    }
  }
  return found;
};

const problemKey = (problem: FieldTextProblem) =>
  JSON.stringify([problem.rule, problem.path, problem.locale]);

const issueKey = (issue: ProtocolValidationIssue) =>
  JSON.stringify([issue.path, issue.message]);

/** The name of the field holding `cell`. */
const nameOf = ({ row, locale }: CellAt) =>
  translationFieldName(row.path, locale);

/**
 * The field rules (`findFieldTextProblems`) that `after` breaks and `before`
 * does not: what the protocol already breaks is not the save's to answer for.
 */
const newFieldTextProblems = (
  before: CurrentProtocol,
  after: CurrentProtocol,
): readonly FieldTextProblem[] => {
  const known = new Set(findFieldTextProblems(before).map(problemKey));
  return findFieldTextProblems(after).filter(
    (problem) => !known.has(problemKey(problem)),
  );
};

/**
 * The issues that the protocol's validation finds in `after` and not in
 * `before`, run as the validation of each protocol edit runs it (a draft).
 */
const newValidationIssues = async (
  before: CurrentProtocol,
  after: CurrentProtocol,
): Promise<readonly ProtocolValidationIssue[]> => {
  const [result, resultBefore] = await Promise.all([
    validateProtocol(after, { draft: true }),
    validateProtocol(before, { draft: true }),
  ]);
  const standing = new Set(
    resultBefore.success ? [] : resultBefore.error.issues.map(issueKey),
  );
  return result.success
    ? []
    : result.error.issues.filter((issue) => !standing.has(issueKey(issue)));
};

/** Where a problem a save would leave is said, and what is said there. */
type PlacedIssue =
  | Readonly<{ kind: 'cells'; cells: readonly CellAt[]; message: string }>
  | Readonly<{ kind: 'elsewhere'; message: string }>;

/**
 * Where `issue`, found in `after`, is said: on the cell its path names, by
 * the text and the language in it; on each of the text's cells when it names
 * a text but no language; and otherwise above the table, naming where it is.
 */
const placeIssue = (
  issue: ProtocolValidationIssue,
  after: CurrentProtocol,
  groups: readonly TranslationGroup[],
  words: Words,
): PlacedIssue => {
  const { intl } = words;
  const { locales } = after.localization;
  const details = issue.message;
  const row = rowAt(groups, issue.path);
  if (row !== undefined) {
    const next = issue.path[row.path.length];
    const locale =
      typeof next === 'string' && locales.includes(next) ? next : undefined;
    return {
      kind: 'cells',
      cells: (locale === undefined ? locales : [locale]).map((cellLocale) => ({
        row,
        locale: cellLocale,
      })),
      message: describeUnusableText(intl, details),
    };
  }
  const place = describePlace(
    intl,
    after,
    locateTranslation(after, issue.path).place,
    words.stageNumbers,
  );
  return {
    kind: 'elsewhere',
    message:
      place.name === null
        ? intl.formatMessage(messages.problemInPlace, {
            place: place.kind,
            details,
          })
        : intl.formatMessage(messages.problemInNamedPlace, {
            place: place.kind,
            name: place.name.text,
            details,
          }),
  };
};

type SaveFindings = {
  /** What each cell is refused for, by the field holding it. */
  cells: Map<string, CellAt & Readonly<{ message: string }>>;
  /** What is refused somewhere that is not one of the table's cells. */
  elsewhere: Set<string>;
};

/**
 * Everything wrong with the protocol a save would write that the protocol it
 * replaces does not have wrong: the field rules the save would break, and
 * the issues the protocol's validation finds, each said once, where it
 * belongs (`placeIssue`). A rule the table already explains on a cell, such
 * as two diseases' names, is said there in its own words only.
 */
const findSaveProblems = async (
  before: CurrentProtocol,
  after: CurrentProtocol,
  groups: readonly TranslationGroup[],
  words: Words,
): Promise<SaveFindings> => {
  const findings: SaveFindings = { cells: new Map(), elsewhere: new Set() };
  const flag = (cell: CellAt, message: string) => {
    if (!findings.cells.has(nameOf(cell))) {
      findings.cells.set(nameOf(cell), { ...cell, message });
    }
  };

  for (const problem of newFieldTextProblems(before, after)) {
    const row = rowAt(groups, problem.path);
    if (row !== undefined && isEqual(row.path, problem.path)) {
      flag(
        { row, locale: problem.locale },
        describeFieldProblem(problem, words),
      );
    }
  }
  for (const issue of await newValidationIssues(before, after)) {
    const placed = placeIssue(issue, after, groups, words);
    if (placed.kind === 'elsewhere') {
      findings.elsewhere.add(placed.message);
    } else if (!placed.cells.some((cell) => findings.cells.has(nameOf(cell)))) {
      for (const cell of placed.cells) flag(cell, placed.message);
    }
  }
  return findings;
};

/** How many times a save starts again when the protocol changes under it. */
const SAVE_ATTEMPTS = 3;

/** The cells that differ from what they were registered with. */
const changedCells = (formStore: FormStoreApi, values: Values): Values =>
  Object.fromEntries(
    Object.entries(values).filter(([name]) => {
      if (readTranslationFieldName(name) === undefined) return false;
      const field = formStore.getState().getFieldState(name);
      return field !== undefined && !isEqual(field.value, field.initialValue);
    }),
  );

const refuse = (message: string): FormSubmissionResult => ({
  success: false,
  formErrors: [message],
});

/**
 * Writes every change the table's form holds into the protocol, in one
 * step: one undo takes the whole save back.
 *
 * The form has checked every cell before this runs. The protocol the save
 * would write is then checked whole, as each protocol edit is checked after
 * it is made, and nothing is written while it fails: each problem is said on
 * the cell it belongs to, which is given a field of its own if it has none,
 * or above the table when it belongs to no cell. A protocol that refuses the
 * set anyway, as a read-only one does, is said so above the table, and so is a
 * save that fails: the form keeps every value for another attempt.
 *
 * Nothing is written either while a cell would replace a change that someone
 * else made after the cell was first edited: the cell says so, and the next
 * save replaces the change (`takeChangesElsewhere`).
 */
export const saveTranslations = async ({
  values,
  formStore,
  getProtocol,
  edit,
  getWords,
  attempt = 1,
}: {
  values: Record<string, FieldValue>;
  formStore: FormStoreApi;
  getProtocol: () => CurrentProtocol;
  edit: ProtocolEditorHost['edit'];
  getWords: () => Words;
  attempt?: number;
}): Promise<FormSubmissionResult> => {
  const words = getWords();
  const failed = refuse(words.intl.formatMessage(messages.textRemoved));
  const protocolBefore = getProtocol();
  const startAgain = () =>
    attempt < SAVE_ATTEMPTS
      ? saveTranslations({
          values,
          formStore,
          getProtocol,
          edit,
          getWords,
          attempt: attempt + 1,
        })
      : failed;

  const changed = changedCells(formStore, values);
  const { updates, definitions, unknownRow, emptied } = tableChanges(
    protocolBefore,
    changed,
  );
  // Each cell was checked against the rest of its row, so a row left with no
  // translation at all is one the protocol changed under the table.
  if (unknownRow || emptied.length > 0) return failed;
  const elsewhere = takeChangesElsewhere(
    formStore,
    protocolBefore,
    Object.keys(changed),
    words,
  );
  if (elsewhere.size > 0) {
    holdSaveFindings(formStore, elsewhere);
    return {
      success: false,
      fieldErrors: Object.fromEntries(
        Array.from(elsewhere, ([name, { message }]) => [name, [message]]),
      ),
    };
  }
  if (updates.length === 0 && definitions.length === 0) {
    return { success: true };
  }

  const applied = translationsApplied(protocolBefore, updates, definitions);
  if (applied.status === 'refused') return failed;
  const findings = await findSaveProblems(
    protocolBefore,
    applied.protocol,
    translationGroupsOf(protocolBefore),
    words,
  );
  // Checked against a protocol that has since changed: check again.
  if (getProtocol() !== protocolBefore) return startAgain();

  if (findings.cells.size > 0 || findings.elsewhere.size > 0) {
    const held = new Map<string, Readonly<{ text: string; message: string }>>();
    for (const [name, { row, locale, message }] of findings.cells) {
      registerTranslationCell(formStore, row, locale, getProtocol, getWords);
      const field = formStore.getState().getFieldState(name);
      held.set(name, { text: readCellValue(field?.value).text, message });
    }
    holdSaveFindings(formStore, held);
    return {
      success: false,
      formErrors: [...findings.elsewhere],
      fieldErrors: Object.fromEntries(
        Array.from(findings.cells, ([name, { message }]) => [name, [message]]),
      ),
    };
  }

  const outcome = await edit({
    type: 'setLocalizedStrings',
    updates,
    definitions,
  });
  switch (outcome.status) {
    case 'saved':
    case 'unchanged':
      return { success: true };
    case 'refused':
      // Refused by a protocol that changed on the way: check again.
      return getProtocol() === protocolBefore ? failed : startAgain();
    case 'failed':
      return refuse(
        words.intl.formatMessage(
          outcome.retryable ? messages.notSavedForNow : messages.notSaved,
        ),
      );
    case 'readOnly':
    default:
      return refuse(describeReadOnly(outcome.reason));
  }
};

/**
 * Makes what the table's cells hold what the protocol has, once `values` are
 * saved into `protocol`, so closing the table loses nothing and asks nothing.
 * No cell holds logic any more: it is the protocol's now. A cell saved empty that still has focus was never left, so
 * a text Network Canvas words is given Network Canvas's wording, which is
 * what the protocol now shows there.
 *
 * A cell changed while the save ran keeps its change, not saved yet. Whether
 * there was none, so that the table can close.
 */
export const settleSavedCells = (
  formStore: FormStoreApi,
  values: Values,
  protocol: CurrentProtocol,
): boolean => {
  const form = formStore.getState();
  const held = form.getFormValues();
  const settled: Record<string, FieldValue> = {};
  for (const [name, value] of Object.entries(held)) {
    const cell = readTranslationFieldName(name);
    const row = cell && findRow(protocol, cell.path);
    if (cell === undefined || row === undefined) {
      settled[name] = value;
      continue;
    }
    // A cell first edited while the save ran is no part of what was saved.
    const text = Object.hasOwn(values, name)
      ? readCellValue(values[name]).text
      : storedTranslation(row, cell.locale);
    const suppliedText = suppliedCellText(row, cell.locale);
    settled[name] = cellValue(
      suppliedText !== undefined && isBlankTranslation(row, text)
        ? suppliedText
        : text,
    );
  }
  form.rebaseToDocument(settled);
  let allSaved = true;
  for (const [name, value] of Object.entries(settled)) {
    if (isEqual(value, held[name])) continue;
    if (isEqual(held[name], values[name])) form.setFieldValue(name, value);
    else allSaved = false;
  }
  return allSaved;
};
