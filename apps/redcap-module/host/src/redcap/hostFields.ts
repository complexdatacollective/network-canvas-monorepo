/*
 * The fields the module itself adds to the instrument that hosts the
 * interview. These are the contract between the bundle, the module's PHP and
 * the survey flow, and do not depend on the storage design.
 */
import { type DictionaryRow, emptyRow } from './dictionary.ts';

/** Fields the module adds to the instrument that hosts the interview. */
export const HOST_FIELDS = {
  status: 'nc_status',
  sessionId: 'nc_session_id',
  mode: 'nc_mode',
  interviewer: 'nc_interviewer',
  started: 'nc_started',
  finished: 'nc_finished',
  outcome: 'nc_outcome',
  protocol: 'nc_protocol',
  network: 'nc_network',
  moduleVersion: 'nc_module_version',
  runtimeVersion: 'nc_runtime_version',
} as const;

const STATUS = {
  notStarted: '0',
  inProgress: '1',
  finished: '2',
} as const;

export function hostFieldRows(hostInstrument: string): DictionaryRow[] {
  const rows: DictionaryRow[] = [];
  const host = hostInstrument;
  // Written only by the module (REDCap::saveData is not limited by action
  // tags): read-only on the data entry form, hidden on the survey page.
  const annotate = '@READONLY @HIDDEN-SURVEY';
  const hostRow = (
    field: string,
    type: string,
    label: string,
    extra: Partial<DictionaryRow> = {},
  ) =>
    rows.push({
      ...emptyRow(field, host, type, label),
      field_annotation: annotate,
      ...extra,
    });

  // @CREATE-RECORD-ON-OPEN: REDCap (where it supports the tag) saves the
  // record when the survey opens, so the interview can run on the project's
  // first instrument from a public survey link. Other REDCaps ignore it.
  hostRow(HOST_FIELDS.status, 'radio', 'Network Canvas interview status', {
    select_choices_or_calculations: `${STATUS.notStarted}, Not started | ${STATUS.inProgress}, In progress | ${STATUS.finished}, Finished`,
    field_annotation: `${annotate} @CREATE-RECORD-ON-OPEN`,
  });
  hostRow(HOST_FIELDS.sessionId, 'text', 'Interview session ID');
  hostRow(HOST_FIELDS.mode, 'radio', 'How the interview was conducted', {
    select_choices_or_calculations:
      'self, Self-administered (survey) | coproduced, Co-produced (signed-in researcher)',
  });
  hostRow(
    HOST_FIELDS.interviewer,
    'text',
    'REDCap user who conducted the interview',
  );
  hostRow(HOST_FIELDS.started, 'text', 'Interview started', {
    text_validation_type_or_show_slider_number: 'datetime_seconds_ymd',
  });
  hostRow(HOST_FIELDS.finished, 'text', 'Interview finished', {
    text_validation_type_or_show_slider_number: 'datetime_seconds_ymd',
  });
  hostRow(
    HOST_FIELDS.outcome,
    'text',
    'Finish outcome declared by the finish stage',
  );
  hostRow(
    HOST_FIELDS.protocol,
    'text',
    'Protocol name and hash (codebook version)',
  );
  hostRow(
    HOST_FIELDS.network,
    'file',
    'Interview network (JSON, full fidelity)',
    { identifier: 'y' },
  );
  hostRow(
    HOST_FIELDS.moduleVersion,
    'text',
    'Version of the Network Canvas module that last saved the interview',
  );
  hostRow(
    HOST_FIELDS.runtimeVersion,
    'text',
    'Version of the Network Canvas interview software that last saved the interview',
  );
  return rows;
}
