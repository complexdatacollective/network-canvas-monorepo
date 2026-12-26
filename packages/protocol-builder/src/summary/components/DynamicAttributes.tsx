import { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { dynamicAttributeUsesOf } from '@codaco/protocol-builder-core/derived/dynamicAttributes';

import { DefinitionSummary } from '../../codebook/dynamicAttributes/DefinitionValue.tsx';
import { variableTypeLabel } from '../../codebook/variableTypeLabels.ts';
import type { OwnerRef } from '../../display/codebookLinks.ts';
import { describeDynamicAttributes } from '../../display/codebookUsage.ts';
import { VariablePill } from '../../fields/VariablePill.tsx';
import { summaryMessages } from '../summaryMessages.ts';
import MiniTable from './MiniTable.tsx';
import OptionsTable from './OptionsTable.tsx';
import SummaryContext from './SummaryContext.tsx';
import UsedIn from './UsedIn.tsx';

const messages = defineMessages({
  dynamicAttributes: {
    id: 'protocolBuilder.protocolSummary.entity.dynamicAttributes',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading of the table of the dynamic attributes of a node type, an edge type, the participant or the interview in the printable protocol summary. A dynamic attribute is an attribute whose value is worked out during the interview.',
  },
});

/**
 * The dynamic attributes of a node type, an edge type, the participant or the
 * interview: the name and description of each, its type with the options of
 * one of type Categorical, what its value is in words, and what uses it.
 * Nothing for an owner that has none.
 */
const DynamicAttributes = ({ owner }: Readonly<{ owner: OwnerRef }>) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const uses = dynamicAttributeUsesOf(protocol);
  const rows = describeDynamicAttributes(protocol, owner, uses, intl).map(
    ({ id, name, type, description, definition, value, usage }) => {
      const typeLabel = variableTypeLabel(type);
      return [
        <span
          key={`name-${id}`}
          id={`dynamic-attribute-${id}`}
          className="inline-block max-w-[7cm]"
        >
          <VariablePill
            name={name}
            kind={type}
            dynamic
            describeKind
            {...(description === undefined ? {} : { description })}
          />
        </span>,
        <div key={`type-${id}`}>
          {typeLabel ? intl.formatMessage(typeLabel) : type}
          {definition.type === 'categorical' && (
            <OptionsTable
              className="mb-0 max-w-[7cm]"
              options={definition.options}
            />
          )}
        </div>,
        <span key={`value-${id}`} className="wrap-anywhere">
          {value !== undefined && (
            <DefinitionSummary
              definition={definition}
              context={{
                codebook: protocol.codebook,
                owner,
                localization: protocol.localization,
              }}
            />
          )}
        </span>,
        <UsedIn key={`uses-${id}`} usage={usage} />,
      ];
    },
  );
  if (rows.length === 0) return null;
  return (
    <div className="[&_a]:text-neon-coral">
      <Heading level="h2" margin="none" className="text-lg">
        {intl.formatMessage(messages.dynamicAttributes)}
      </Heading>
      <MiniTable
        wide
        rows={[
          [
            intl.formatMessage(summaryMessages.name),
            intl.formatMessage(summaryMessages.type),
            intl.formatMessage(summaryMessages.value),
            intl.formatMessage(summaryMessages.usedIn),
          ],
          ...rows,
        ]}
      />
    </div>
  );
};

export default DynamicAttributes;
