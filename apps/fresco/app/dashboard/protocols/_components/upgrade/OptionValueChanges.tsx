import { Database } from 'lucide-react';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { OptionValueChange } from '@codaco/protocol-validation';

import ChangeList from './ChangeList';

const messages = defineMessages({
  title: {
    id: 'fresco.OptionValueChanges.title',
    defaultMessage: 'Changes to the data that you collect',
    description:
      'Heading of the list of options, of categorical and ordinal attributes, whose stored values are different after a protocol is upgraded.',
  },
  ofType: {
    id: 'fresco.OptionValueChanges.ofType',
    defaultMessage: '{attribute}, {type}',
    description:
      'Name of an attribute and of the node type or edge type that has it, in the list of option values that change when a protocol is upgraded.',
  },
  change: {
    id: 'fresco.OptionValueChanges.change',
    defaultMessage:
      'The option value <old>“{from}”</old> becomes <new>“{to}”</new>.',
    description:
      'An option whose stored value changes when a protocol is upgraded. from is the old value and to is the new value. They can differ only in a space at the end, so each value is shown on a tinted background with its quotation marks.',
  },
});

const renderValueChunks = (chunks: ReactNode[]) => (
  <span className="bg-surface-1 text-surface-1-contrast rounded-xs px-1.5 py-0.5 break-words whitespace-pre-wrap">
    {chunks}
  </span>
);

/** The option values that are different in the data after an upgrade. */
export default function OptionValueChanges({
  changes,
}: Readonly<{ changes: readonly OptionValueChange[] }>) {
  const intl = useAppIntl();
  if (changes.length === 0) return null;
  return (
    <ChangeList
      icon={Database}
      title={intl.formatMessage(messages.title)}
      items={changes.map(({ owner, attribute, from, to }) => ({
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
      }))}
    />
  );
}
