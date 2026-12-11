import { useCallback, useMemo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';

import {
  COLUMN_MAPPING,
  DATA_SOURCE,
  useColumnSectionShell,
  useRosterColumns,
} from '../../editors/name-generator-roster/sections/rosterColumns.ts';
import ColumnMappingField from '../../fields/ColumnMappingField.tsx';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import { useStageValue } from '../../form/stageFormHooks.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';
import BuilderSection from '../BuilderSection.tsx';
import { useStageSubject } from '../useStageSubject.ts';
import {
  type ColumnMappingEntry,
  nodeTypeName,
  useColumnMappingRule,
  useMaintainedColumnMapping,
} from './useColumnMapping.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.columnMapping.title',
    defaultMessage: 'Data file columns',
    description:
      'Heading of the section of a roster stage that maps each column of the data file to an attribute of the stage’s node type. A roster is a list of people imported from a data file.',
  },
  description: {
    id: 'protocolBuilder.columnMapping.description',
    defaultMessage:
      'Choose the attribute of {type} nodes that stores each column of the data file. Columns that you do not map are not included in the nodes that this stage creates.',
    description:
      'Description of the section that maps the columns of a roster’s data file to attributes. type is the name of the stage’s node type, written by the researcher, such as “Person”; it is not translated.',
  },
  waitingDescription: {
    id: 'protocolBuilder.columnMapping.waitingDescription',
    defaultMessage:
      'Select a node type and a data file to map the columns of the data file to attributes.',
    description:
      'Shown in place of the description of the section that maps the columns of a roster’s data file to attributes, while the stage has no node type or no data file yet.',
  },
  note: {
    id: 'protocolBuilder.columnMapping.note',
    defaultMessage:
      'Card display, Roster sorting and Roster search offer only the attributes that columns are mapped to. If you change the stage’s node type, the columns are mapped again for the new type.',
    description:
      'Note under the table that maps the columns of a roster’s data file to attributes. Card display, Roster sorting and Roster search are the headings of three other sections of the roster stage editor, and must match them.',
  },
});

/**
 * Which attribute of the stage's node type stores each column of a roster's
 * data file (design §8).
 *
 * When a file is chosen, each column whose heading is the name of an
 * attribute is mapped to it at once; the researcher maps the others, creates
 * an attribute for one, or leaves it out. Choosing another node type maps the
 * columns again for the new type, and choosing another file keeps the
 * mapping (`useMaintainedColumnMapping`). The card, sort and search sections
 * choose from the attributes mapped here.
 */
export default function ColumnMappingSection() {
  const intl = useAppIntl();
  const { readOnly, applyOwnCommands, storeApi } = useStageEditorForm();
  const rosterColumns = useRosterColumns();
  const dataSource = useStageValue(DATA_SOURCE);
  const resourceId =
    typeof dataSource === 'string' && dataSource !== ''
      ? dataSource
      : undefined;
  const mapping = useStageValue(COLUMN_MAPPING);
  const subject = useStageSubject('node');
  const protocolContext = useProtocolContext();
  const typeName = nodeTypeName(protocolContext, subject);

  const write = useCallback(
    (next: ColumnMappingEntry[]) => {
      // The document, and the form over it: a change of node type clears the
      // old mapping in the form, and a cleared path in the form outweighs the
      // document when the stage is saved.
      applyOwnCommands([{ op: 'set', key: COLUMN_MAPPING, value: next }]);
      storeApi.getState().setFieldValue(COLUMN_MAPPING, next);
    },
    [applyOwnCommands, storeApi],
  );
  const mappingIsCurrent = useMaintainedColumnMapping({
    resourceId,
    subject,
    columns: rosterColumns.columns,
    mapping,
    readOnly,
    write,
  });

  const [created, setCreated] = useState<ReadonlySet<string>>(() => new Set());
  const onCreated = useCallback((variableId: string) => {
    setCreated((held) => new Set([...held, variableId]));
  }, []);

  const mappingRule = useColumnMappingRule({
    resourceId,
    subject,
    columns: rosterColumns.columns,
    problem: rosterColumns.problem,
    mappingIsCurrent,
  });
  const validation = useMemo(
    () => ({ custom: messageRuleValidation([mappingRule]) }),
    [mappingRule],
  );
  const values = useMemo(() => ({ type: typeName ?? '' }), [typeName]);
  const shell = useColumnSectionShell(
    {
      ...rosterColumns,
      waiting: rosterColumns.waiting || typeName === undefined,
    },
    messages.description,
    messages.waitingDescription,
    values,
  );

  return (
    <BuilderSection
      sectionKey="data-file-columns"
      title={intl.formatMessage(messages.title)}
      description={shell.description}
      disabled={shell.disabled}
    >
      {/*
        Mounted in every state, including while the file is unread: the stage
        saves its registered fields, so a field that stopped mounting would
        lose the mapping that the stage has.
      */}
      <Field<typeof ColumnMappingField>
        name={COLUMN_MAPPING}
        label={intl.formatMessage(messages.title)}
        labelHidden
        component={ColumnMappingField}
        columns={rosterColumns.columns}
        subject={subject}
        created={created}
        onCreated={onCreated}
        note={intl.formatMessage(messages.note)}
        {...validation}
      />
    </BuilderSection>
  );
}
