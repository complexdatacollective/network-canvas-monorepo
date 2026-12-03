/*
 * REDCap data-dictionary plumbing shared by every storage design and by the
 * host-instrument fields: the row type, an empty row, CSV output, and the
 * record-row types written through REDCap::saveData.
 */

/** One row of a REDCap data dictionary, with the API's column names. */
export type DictionaryRow = {
  field_name: string;
  form_name: string;
  section_header: string;
  field_type: string;
  field_label: string;
  select_choices_or_calculations: string;
  field_note: string;
  text_validation_type_or_show_slider_number: string;
  text_validation_min: string;
  text_validation_max: string;
  identifier: string;
  branching_logic: string;
  required_field: string;
  custom_alignment: string;
  question_number: string;
  matrix_group_name: string;
  matrix_ranking: string;
  field_annotation: string;
};

export function emptyRow(
  field: string,
  form: string,
  type: string,
  label: string,
): DictionaryRow {
  return {
    field_name: field,
    form_name: form,
    section_header: '',
    field_type: type,
    field_label: label,
    select_choices_or_calculations: '',
    field_note: '',
    text_validation_type_or_show_slider_number: '',
    text_validation_min: '',
    text_validation_max: '',
    identifier: '',
    branching_logic: '',
    required_field: '',
    custom_alignment: '',
    question_number: '',
    matrix_group_name: '',
    matrix_ranking: '',
    field_annotation: '',
  };
}

const CSV_COLUMNS: (keyof DictionaryRow)[] = [
  'field_name',
  'form_name',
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
const CSV_HEADER = [
  'Variable / Field Name',
  'Form Name',
  'Section Header',
  'Field Type',
  'Field Label',
  'Choices, Calculations, OR Slider Labels',
  'Field Note',
  'Text Validation Type OR Show Slider Number',
  'Text Validation Min',
  'Text Validation Max',
  'Identifier?',
  'Branching Logic (Show field only if...)',
  'Required Field?',
  'Custom Alignment',
  'Question Number (surveys only)',
  'Matrix Group Name',
  'Matrix Ranking?',
  'Field Annotation',
];

const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function dictionaryToCsv(rows: readonly DictionaryRow[]): string {
  return (
    [
      CSV_HEADER.map(q).join(','),
      ...rows.map((r) => CSV_COLUMNS.map((c) => q(r[c])).join(',')),
    ].join('\n') + '\n'
  );
}

export type RecordRow = Record<string, string>;

export type RowsResult = {
  rows: RecordRow[];
  counts: Record<string, number>;
  warnings: string[];
};
