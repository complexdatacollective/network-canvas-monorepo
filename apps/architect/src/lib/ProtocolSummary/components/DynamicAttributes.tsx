import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { DefinitionSummary } from '@codaco/protocol-builder/codebook/dynamicAttributes/DefinitionValue';
import { dynamicAttributeUses } from '@codaco/protocol-builder/codebook/dynamicAttributeUses';
import { VariablePill } from '@codaco/protocol-builder/fields/VariablePill';
import type { OwnerRef } from '~/components/Codebook/codebookLinks';
import { describeDynamicAttributes } from '~/components/Codebook/helpers';
import { VARIABLE_TYPES } from '~/config/variables';
import { formatConfig } from '~/i18n/formatConfig';
import { summaryMessages } from '~/lib/ProtocolSummary/summaryMessages';

import MiniTable from './MiniTable';
import OptionsTable from './OptionsTable';
import SummaryContext from './SummaryContext';
import UsedIn from './UsedIn';

const messages = defineMessages({
  dynamicAttributes: {
    id: 'architect.protocolSummary.entity.dynamicAttributes',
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
  const uses = useMemo(() => dynamicAttributeUses(protocol), [protocol]);
  const rows = describeDynamicAttributes(protocol, owner, uses, intl).map(
    ({ id, name, type, description, definition, value, usage }) => [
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
        {formatConfig(VARIABLE_TYPES[type], intl)?.label ?? type}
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
    ],
  );
  if (rows.length === 0) return null;
  return (
    <div className="[&_a]:text-neon-coral">
      <Heading level="h4" margin="none">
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
