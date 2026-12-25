import { Database } from 'lucide-react';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { OptionValueChange } from '@codaco/protocol-validation';
import type { DataFileAttributes } from '~/lib/protocol-draft/dataFileAttributes';

import ChangeList from './ChangeList';

const messages = defineMessages({
  title: {
    id: 'fresco.DataChanges.title',
    defaultMessage: 'Changes to the data that you collect',
    description:
      'Heading of the list of changes to the attributes of a protocol after it is upgraded: options whose stored values are different, and columns of data files that become attributes.',
  },
  ofType: {
    id: 'fresco.DataChanges.ofType',
    defaultMessage: '{attribute}, {type}',
    description:
      'Name of an attribute and of the node type or edge type that has it, in the list of option values that change when a protocol is upgraded.',
  },
  change: {
    id: 'fresco.DataChanges.change',
    defaultMessage:
      'The option value <old>“{from}”</old> becomes <new>“{to}”</new>.',
    description:
      'An option whose stored value changes when a protocol is upgraded. from is the old value and to is the new value. They can differ only in a space at the end, so each value is shown on a tinted background with its quotation marks.',
  },
  columns: {
    id: 'fresco.DataChanges.columns',
    defaultMessage:
      '{count, plural, one {Its column {columns} becomes an attribute of “{type}”.} other {Its columns {columns} become attributes of “{type}”.}}',
    description:
      'What the upgrade of a protocol does with the columns of one data file, such as a roster. The name of the file is shown beside this sentence. columns is the list of the headings of the columns, each in quotation marks; count is their number. type is the name of a node type.',
  },
  column: {
    id: 'fresco.DataChanges.column',
    defaultMessage: '“{column}”',
    description:
      'The heading of a column of a data file in quotation marks, as one item of a list of headings within a sentence.',
  },
});

const renderValueChunks = (chunks: ReactNode[]) => (
  <span className="bg-surface-1 text-surface-1-contrast rounded-xs px-1.5 py-0.5 break-words whitespace-pre-wrap">
    {chunks}
  </span>
);

/** The option values and the attributes that are different after an upgrade. */
export default function DataChanges({
  optionValues,
  dataFiles,
}: Readonly<{
  optionValues: readonly OptionValueChange[];
  dataFiles: readonly DataFileAttributes[];
}>) {
  const intl = useAppIntl();
  if (optionValues.length === 0 && dataFiles.length === 0) return null;
  return (
    <ChangeList
      icon={Database}
      title={intl.formatMessage(messages.title)}
      items={[
        ...optionValues.map(({ owner, attribute, from, to }) => ({
          key: JSON.stringify([owner, attribute, from]),
          name:
            owner === null
              ? attribute
              : intl.formatMessage(messages.ofType, { attribute, type: owner }),
          content: intl.formatMessage(messages.change, {
            from: String(from),
            to: String(to),
            old: renderValueChunks,
            new: renderValueChunks,
          }),
        })),
        ...dataFiles.map(({ file, type, columns }, index) => ({
          key: `file ${String(index)}`,
          name: file,
          content: intl.formatMessage(messages.columns, {
            count: columns.length,
            columns: intl.formatList(
              columns.map((column) =>
                intl.formatMessage(messages.column, { column }),
              ),
            ),
            type,
          }),
        })),
      ]}
    />
  );
}
