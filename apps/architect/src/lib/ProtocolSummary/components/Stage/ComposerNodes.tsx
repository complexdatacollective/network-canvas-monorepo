import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { composerMessages } from '@codaco/protocol-builder/editors/network-composer/composerMessages';
import type { LocalizedString } from '@codaco/protocol-validation';
import { summaryMessages } from '~/lib/ProtocolSummary/summaryMessages';

import EntityBadge from '../EntityBadge';
import MiniTable from '../MiniTable';
import { SummaryText } from '../SummaryText';
import Variable from '../Variable';
import SectionFrame from './SectionFrame';

const messages = defineMessages({
  quickAdd: {
    id: 'architect.protocolSummary.stage.composerNodes.quickAdd',
    defaultMessage: 'Quick-add attribute',
    description:
      'Column heading in the table of node types of a Network Composer stage, in the printable protocol summary. Each value is the attribute that the name typed into the quick-add field is saved to.',
  },
  editableAttributes: {
    id: 'architect.protocolSummary.stage.composerNodes.editableAttributes',
    defaultMessage: 'Editable attributes',
    description:
      'Column heading in the table of node types of a Network Composer stage, in the printable protocol summary. Each value lists the attributes that the interviewer can set on a selected node of that type.',
  },
});

type ComposerNodesProps = {
  nodes:
    | {
        id: string;
        subject: { entity: 'node'; type: string };
        label: LocalizedString;
        quickAdd: string;
        form?: { fields?: { variable: string }[] };
      }[]
    | null;
};

/**
 * The node types a Network Composer stage lets the interviewer add, each with
 * the words on its add button, the attribute its quick-add field fills in and
 * the attributes its form sets.
 */
const ComposerNodes = ({ nodes }: ComposerNodesProps) => {
  const intl = useAppIntl();
  if (!nodes || nodes.length === 0) {
    return null;
  }

  return (
    <SectionFrame
      title={intl.formatMessage(composerMessages.nodeEntriesSectionTitle)}
    >
      <MiniTable
        wide
        rows={[
          [
            intl.formatMessage(summaryMessages.nodeType),
            intl.formatMessage(summaryMessages.label),
            intl.formatMessage(messages.quickAdd),
            intl.formatMessage(messages.editableAttributes),
          ],
          ...nodes.map(({ subject, label, quickAdd, form }) => [
            <EntityBadge
              key={`type-${subject.type}`}
              entity="node"
              type={subject.type}
              tiny
              link
            />,
            <SummaryText key={`label-${subject.type}`} value={label} />,
            <Variable key={`quick-add-${subject.type}`} id={quickAdd} />,
            <span key={`form-${subject.type}`} className="flex flex-wrap gap-1">
              {(form?.fields ?? []).map(({ variable }) => (
                <Variable key={variable} id={variable} />
              ))}
            </span>,
          ]),
        ]}
      />
    </SectionFrame>
  );
};

export default ComposerNodes;
