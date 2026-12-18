/*
 * Builds the project's next data dictionary from its current one, and
 * predicts what REDCap will make of the change.
 *
 * REDCap's Data Dictionary upload replaces the WHOLE dictionary, so the module
 * never hands out a CSV with only its own fields: it starts from the project's
 * current dictionary (the draft copy in Draft Mode), removes the module's own
 * rows (`nc_*` instruments and the `nc_*` fields on the host instrument), and
 * puts freshly generated ones in their place. Everything else, the record ID
 * field first, is kept as it is, in its order.
 *
 * The change summary follows REDCap 17.3's own rules (Design::getMetadataDiff,
 * metadataChangeComment, canAutoApproveProductionChanges), re-implemented
 * here from their behaviour: which column changes count as modifications,
 * which modifications are critical when the field has data, and whether the
 * `auto_prod_changes` setting lets REDCap approve a Draft Mode submission
 * without an administrator.
 *
 * Node-loadable (explicit .ts specifiers): the dictionary page, the
 * generator CLI and setup_demo.py all go through this one module.
 */
import type { DictionaryRow } from './dictionary.ts';
import { hostFieldRows } from './hostFields.ts';
import type {
  DesignDictionary,
  MappableProtocol,
  StableNames,
  StorageDesign,
} from './storageDesign.ts';

/** The rows the module owns: its host fields followed by the design's instruments. */
export function moduleDictionary(
  design: StorageDesign,
  protocol: MappableProtocol,
  hostInstrument: string,
  names?: StableNames,
  /** The project's own fields: a new field is never given one of their names. */
  projectFields?: Iterable<string>,
): DesignDictionary {
  const generated = design.dictionary(protocol, {
    hostInstrument,
    names,
    projectFields,
  });
  return {
    ...generated,
    rows: [...hostFieldRows(hostInstrument), ...generated.rows],
  };
}

function isModuleRow(
  row: Pick<DictionaryRow, 'field_name' | 'form_name'>,
  hostInstrument: string,
): boolean {
  return (
    row.form_name.startsWith('nc_') ||
    (row.form_name === hostInstrument && row.field_name.startsWith('nc_'))
  );
}

/**
 * The project's dictionary with the module's parts replaced. The module's
 * host fields go at the end of the host instrument, and the design's
 * instruments directly after it. If the host instrument does not exist yet it
 * is added, with the design's instruments, at the end.
 */
export function mergeDictionary(
  current: readonly DictionaryRow[],
  generated: readonly DictionaryRow[],
  hostInstrument: string,
): DictionaryRow[] {
  const hostRows = generated.filter((r) => r.form_name === hostInstrument);
  const designRows = generated.filter((r) => r.form_name !== hostInstrument);
  const kept: DictionaryRow[] = [];
  let insertAt = -1;
  current.forEach((row) => {
    if (!isModuleRow(row, hostInstrument)) kept.push({ ...row });
    if (row.form_name === hostInstrument) insertAt = kept.length;
  });
  if (insertAt === -1) return [...kept, ...hostRows, ...designRows];
  return [
    ...kept.slice(0, insertAt),
    ...hostRows,
    ...designRows,
    ...kept.slice(insertAt),
  ];
}

/* ------------------------------------------------------------------ diff */

/** What the project's stored data says about its fields (from the module's PHP). */
export type FieldFacts = {
  /** Fields with at least one non-blank stored value. */
  readonly withData: ReadonlySet<string>;
  /** Fields with any stored row at all (REDCap's test for deleted fields). */
  readonly withAnyRow: ReadonlySet<string>;
  /** Distinct stored values of the project's multiple-choice fields. */
  readonly storedValues: ReadonlyMap<string, ReadonlySet<string>>;
  /** Records that exist in the project. */
  readonly recordCount: number;
  /**
   * The count that REDCap's Draft Mode approval uses (Records::getRecordCount:
   * its cached count, which can be lower than recordCount). REDCap's rules are
   * applied with this count, so that the prediction matches what REDCap does.
   */
  readonly redcapRecordCount: number;
};

export type ApprovalPolicy = {
  /** redcap_config.auto_prod_changes: 0 never, 1/2/3/4 see `autoApproval`. */
  readonly autoProdChanges: string;
  readonly checkIdentifiers: boolean;
  readonly identifierKeywords: readonly string[];
};

export type FieldChange = {
  readonly field: string;
  readonly form: string;
  /** Dictionary columns that differ. */
  readonly columns: readonly string[];
  /** Why REDCap treats the change as critical (empty: not critical). */
  readonly critical: readonly string[];
  /** Details that are worth showing but are not critical. */
  readonly notes: readonly string[];
};

export type DeletedField = {
  readonly field: string;
  readonly form: string;
  readonly hasData: boolean;
  /** REDCap counts a deleted field as having data if any row is stored. */
  readonly hasStoredRows: boolean;
};

export type DictionaryDiff = {
  readonly newForms: readonly string[];
  readonly deletedForms: readonly string[];
  readonly newFields: readonly DictionaryRow[];
  readonly changedFields: readonly FieldChange[];
  readonly deletedFields: readonly DeletedField[];
  readonly recordIdChanged: boolean;
  readonly criticalCount: number;
  readonly unchanged: boolean;
};

const COMPARED: readonly (keyof DictionaryRow)[] = [
  'section_header',
  'field_type',
  'field_label',
  'select_choices_or_calculations',
  'field_note',
  'text_validation_type_or_show_slider_number',
  'text_validation_min',
  'text_validation_max',
  'identifier',
  'branching_logic',
  'required_field',
  'custom_alignment',
  'question_number',
  'matrix_group_name',
  'matrix_ranking',
  'field_annotation',
];

export const COLUMN_LABELS: Readonly<Record<string, string>> = {
  section_header: 'section header',
  field_type: 'field type',
  field_label: 'field label',
  select_choices_or_calculations: 'choices or calculation',
  field_note: 'field note',
  text_validation_type_or_show_slider_number: 'validation',
  text_validation_min: 'minimum',
  text_validation_max: 'maximum',
  identifier: 'identifier',
  branching_logic: 'branching logic',
  required_field: 'required',
  custom_alignment: 'alignment',
  question_number: 'question number',
  matrix_group_name: 'matrix group',
  matrix_ranking: 'matrix ranking',
  field_annotation: 'field annotation',
};

const CHOICE_TYPES = new Set(['radio', 'dropdown', 'checkbox']);
const DB_TYPE: Readonly<Record<string, string>> = {
  notes: 'textarea',
  dropdown: 'select',
};
// Field type changes REDCap accepts without a warning (DB type names).
const COMPATIBLE: Readonly<Record<string, readonly string[]>> = {
  text: ['textarea'],
  textarea: ['text'],
  calc: ['text', 'textarea'],
  radio: ['text', 'textarea', 'select', 'checkbox'],
  select: ['text', 'textarea', 'radio', 'checkbox'],
  yesno: ['text', 'textarea', 'truefalse'],
  truefalse: ['text', 'textarea', 'yesno'],
  slider: ['text', 'textarea'],
};

function parseChoices(raw: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of raw.split('|')) {
    const i = part.indexOf(',');
    if (i === -1) {
      if (part.trim()) out.set(part.trim(), part.trim());
      continue;
    }
    out.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return out;
}

/** The value REDCap compares, after its own normalisation on import/export. */
function normalise(row: DictionaryRow, column: keyof DictionaryRow): string {
  let v = (row[column] ?? '').replace(/\r\n?/g, '\n').trim();
  const type = row.field_type;
  if (column === 'select_choices_or_calculations' && CHOICE_TYPES.has(type)) {
    v = [...parseChoices(v)]
      .map(([code, label]) => `${code}, ${label}`)
      .join(' | ');
  }
  if (
    column === 'select_choices_or_calculations' &&
    (type === 'yesno' || type === 'truefalse')
  )
    v = '';
  if (type === 'slider') {
    if (column === 'text_validation_min' && v === '') v = '0';
    if (column === 'text_validation_max' && v === '') v = '100';
    if (column === 'custom_alignment' && v === '') v = 'RV';
  }
  return v;
}

const choicesPhrase = (codes: string[]) =>
  codes.length === 1
    ? `The choice with code ${codes[0]} is`
    : `The choices with codes ${codes.join(', ')} are`;

// A label without its tags: everything from a '<' to the next '>' is dropped.
// A '<' with no '>' after it is dropped on its own, and so is a stray '>'.
function stripTags(label: string): string {
  let out = '';
  let i = 0;
  while (i < label.length) {
    const ch = label[i];
    if (ch === '<') {
      const close = label.indexOf('>', i + 1);
      i = close === -1 ? i + 1 : close + 1;
    } else {
      if (ch !== '>') out += ch;
      i += 1;
    }
  }
  return out;
}

// A label's comparison key: its words without markup, case or punctuation.
const choiceLabelKey = (label: string) =>
  stripTags(label)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 ]/g, '');

function fieldChange(
  before: DictionaryRow,
  after: DictionaryRow,
  facts: FieldFacts,
): FieldChange | null {
  const columns = COMPARED.filter(
    (c) => normalise(before, c) !== normalise(after, c),
  );
  if (!columns.length) return null;
  const field = after.field_name;
  const hasData = facts.withData.has(field);
  const critical: string[] = [];
  const notes: string[] = [];
  const oldType = DB_TYPE[before.field_type] ?? before.field_type;
  const newType = DB_TYPE[after.field_type] ?? after.field_type;

  if (columns.includes('field_type') && oldType !== 'descriptive') {
    const ok = (COMPATIBLE[oldType] ?? []).includes(newType);
    if (!ok && hasData)
      critical.push(
        `The field type changes from ${before.field_type} to ${after.field_type}, which REDCap cannot convert, and the field has data.`,
      );
    else if (!ok)
      notes.push(
        `The field type changes from ${before.field_type} to ${after.field_type}. The field has no data yet.`,
      );
  }
  if (
    columns.includes('select_choices_or_calculations') &&
    CHOICE_TYPES.has(after.field_type)
  ) {
    const oldChoices = parseChoices(before.select_choices_or_calculations);
    const newChoices = parseChoices(after.select_choices_or_calculations);
    const removed = [...oldChoices.keys()].filter((c) => !newChoices.has(c));
    const relabelled = [...oldChoices.keys()].filter(
      (c) =>
        newChoices.has(c) &&
        choiceLabelKey(oldChoices.get(c) ?? '') !==
          choiceLabelKey(newChoices.get(c) ?? ''),
    );
    if (removed.length || relabelled.length) {
      // REDCap looks for stored values in ANY old or new code, not only the
      // affected ones.
      const codes = new Set([...oldChoices.keys(), ...newChoices.keys()]);
      const stored = facts.storedValues.get(field) ?? new Set<string>();
      const dataInChoices = [...stored].some((v) => codes.has(v));
      const what = [
        removed.length ? `${choicesPhrase(removed)} removed.` : '',
        relabelled.length ? `${choicesPhrase(relabelled)} relabelled.` : '',
      ]
        .filter(Boolean)
        .join(' ');
      if (hasData && dataInChoices)
        critical.push(`${what} The field has data.`);
      else notes.push(`${what} The field has no data yet.`);
    }
  }
  if (
    columns.includes('field_label') &&
    after.matrix_group_name.trim() !== '' &&
    hasData
  ) {
    critical.push(
      'The label of a matrix field changes, and the field has data.',
    );
  }
  return { field, form: after.form_name, columns, critical, notes };
}

/**
 * Compare the dictionary REDCap will compare against (the live dictionary)
 * with the next one.
 */
export function diffDictionary(
  live: readonly DictionaryRow[],
  next: readonly DictionaryRow[],
  facts: FieldFacts,
): DictionaryDiff {
  const liveByName = new Map(live.map((r) => [r.field_name, r]));
  const nextByName = new Map(next.map((r) => [r.field_name, r]));
  const liveForms = [...new Set(live.map((r) => r.form_name))];
  const nextForms = [...new Set(next.map((r) => r.form_name))];
  const newForms = nextForms.filter((f) => !liveForms.includes(f));
  const deletedForms = liveForms.filter((f) => !nextForms.includes(f));

  const newFields = next.filter((r) => !liveByName.has(r.field_name));
  const changedFields: FieldChange[] = [];
  for (const row of next) {
    const before = liveByName.get(row.field_name);
    if (!before) continue;
    const change = fieldChange(before, row, facts);
    if (change) changedFields.push(change);
  }
  const deletedFields: DeletedField[] = live
    .filter((r) => !nextByName.has(r.field_name))
    .map((r) => ({
      field: r.field_name,
      form: r.form_name,
      hasData: facts.withData.has(r.field_name),
      hasStoredRows: facts.withAnyRow.has(r.field_name),
    }));
  // A deleted instrument also deletes its "Complete?" field.
  for (const form of deletedForms) {
    const field = `${form}_complete`;
    deletedFields.push({
      field,
      form,
      hasData: facts.withData.has(field),
      hasStoredRows: facts.withAnyRow.has(field),
    });
  }
  const recordIdChanged =
    live[0] !== undefined &&
    next[0] !== undefined &&
    live[0].field_name !== next[0].field_name &&
    facts.redcapRecordCount > 0;
  const criticalCount =
    changedFields.reduce((n, c) => n + c.critical.length, 0) +
    (recordIdChanged ? 1 : 0);
  return {
    newForms,
    deletedForms,
    newFields,
    changedFields,
    deletedFields,
    recordIdChanged,
    criticalCount,
    unchanged:
      !newFields.length &&
      !changedFields.length &&
      !deletedFields.length &&
      !recordIdChanged,
  };
}

export type Approval = {
  readonly automatic: boolean;
  readonly reasons: readonly string[];
};

/** Whether REDCap would approve a Draft Mode submission of this diff by itself. */
export function autoApproval(
  diff: DictionaryDiff,
  facts: FieldFacts,
  policy: ApprovalPolicy,
): Approval {
  const reasons: string[] = [];
  const changed = diff.changedFields.length;
  const deleted = diff.deletedFields.length;
  const deletedWithRows = diff.deletedFields.filter(
    (d) => d.hasStoredRows,
  ).length;
  const critical = diff.criticalCount;
  const keywords = policy.identifierKeywords
    .map((k) => k.toLowerCase())
    .filter(Boolean);
  const identifierMatches = policy.checkIdentifiers
    ? diff.newFields.filter((f) =>
        keywords.some(
          (k) =>
            f.field_name.toLowerCase().includes(k) ||
            f.field_label.toLowerCase().includes(k),
        ),
      )
    : [];
  const noRecords = facts.redcapRecordCount === 0;
  if (identifierMatches.length)
    reasons.push(
      identifierMatches.length === 1
        ? '1 new field has a name or label that contains an identifier keyword, and this REDCap server checks for them.'
        : `${identifierMatches.length} new fields have names or labels that contain identifier keywords, and this REDCap server checks for them.`,
    );
  const say = {
    critical:
      critical === 1
        ? '1 change is critical.'
        : `${critical} changes are critical.`,
    changed:
      changed === 1
        ? '1 existing field is modified.'
        : `${changed} existing fields are modified.`,
    deleted:
      deleted === 1 ? '1 field is deleted.' : `${deleted} fields are deleted.`,
    deletedWithRows:
      deletedWithRows === 1
        ? '1 deleted field has stored data.'
        : `${deletedWithRows} deleted fields have stored data.`,
  };
  let rule = false;
  switch (policy.autoProdChanges) {
    case '2':
      rule = changed === 0 && deleted === 0 && critical === 0;
      if (changed) reasons.push(say.changed);
      if (deleted) reasons.push(say.deleted);
      if (critical) reasons.push(say.critical);
      break;
    case '3':
      rule = noRecords || (changed === 0 && deleted === 0 && critical === 0);
      if (!noRecords) {
        if (changed) reasons.push(say.changed);
        if (deleted) reasons.push(say.deleted);
        if (critical) reasons.push(say.critical);
      }
      break;
    case '4':
      rule = deletedWithRows === 0 && critical === 0;
      if (deletedWithRows) reasons.push(say.deletedWithRows);
      if (critical) reasons.push(say.critical);
      break;
    case '1':
      rule = noRecords || (deletedWithRows === 0 && critical === 0);
      if (!noRecords) {
        if (deletedWithRows) reasons.push(say.deletedWithRows);
        if (critical) reasons.push(say.critical);
      }
      break;
    default:
      reasons.push(
        'This REDCap never approves changes to a production project automatically.',
      );
  }
  return { automatic: rule && identifierMatches.length === 0, reasons };
}

export const AUTO_PROD_CHANGES_RULES: Readonly<Record<string, string>> = {
  '0': 'Changes are never approved automatically.',
  '1': 'Changes are approved automatically if the project has no records, or if no deleted field has data and no change is critical.',
  '2': 'Changes are approved automatically only if they add fields and do not modify or delete any existing field.',
  '3': 'Changes are approved automatically if the project has no records, or if they do not modify or delete any existing field.',
  '4': 'Changes are approved automatically if no deleted field has data and no change is critical.',
};
