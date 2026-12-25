import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { codebookOwnerOf } from '@codaco/protocol-builder/codebook/codebookOwners';
import { dynamicAttributeEntries } from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';
import { definitionSummary } from '@codaco/protocol-builder/codebook/dynamicAttributes/describeDefinition';
import { dynamicAttributeUses } from '@codaco/protocol-builder/codebook/dynamicAttributeUses';
import { VariablePill } from '@codaco/protocol-builder/fields/VariablePill';
import { readOwnProperty } from '@codaco/shared-consts';
import type { OwnerRef } from '~/components/Codebook/codebookLinks';
import { describeDynamicAttributeUses } from '~/components/Codebook/helpers';
import { VARIABLE_TYPES } from '~/config/variables';
import { formatConfig } from '~/i18n/formatConfig';
import { summaryMessages } from '~/lib/ProtocolSummary/summaryMessages';

import { SummaryValue } from './helpers';
import MiniTable from './MiniTable';
import SummaryContext from './SummaryContext';
import { SummaryMarkdown } from './SummaryText';
import UsedIn from './UsedIn';

const messages = defineMessages({
  dynamicAttributes: {
    id: 'architect.protocolSummary.entity.dynamicAttributes',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading of the table of the dynamic attributes of a node type, an edge type, the participant or the interview in the printable protocol summary. A dynamic attribute is an attribute whose value is worked out during the interview.',
  },
  usedIn: {
    id: 'architect.protocolSummary.dynamicAttributes.usedIn',
    defaultMessage: 'Used In',
    description:
      'Column header in the table of dynamic attributes of the printable protocol summary; each row lists the stages and the parts of the codebook that use the dynamic attribute.',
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
  const { codebook, localization } = protocol;
  const uses = useMemo(() => dynamicAttributeUses(protocol), [protocol]);
  const stored = codebookOwnerOf(codebook, owner);
  const rows = dynamicAttributeEntries(stored, intl.locale).flatMap(
    ({ id, name, type, description }) => {
      const definition = readOwnProperty(stored?.dynamicAttributes, id);
      if (definition === undefined) return [];
      return [
        [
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
              <MiniTable
                className="mb-0 max-w-[7cm]"
                rows={[
                  [
                    intl.formatMessage(summaryMessages.value),
                    intl.formatMessage(summaryMessages.label),
                  ],
                  ...definition.options.map((option) => [
                    <SummaryValue key="value" value={option.value} />,
                    <SummaryMarkdown key="label" value={option.label} />,
                  ]),
                ]}
              />
            )}
          </div>,
          <span key={`value-${id}`} className="wrap-anywhere">
            {definitionSummary(intl, definition, {
              codebook,
              owner,
              localization,
            })}
          </span>,
          <UsedIn
            key={`uses-${id}`}
            usage={describeDynamicAttributeUses(
              uses.get(id) ?? [],
              codebook,
              intl,
            )}
          />,
        ],
      ];
    },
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
            intl.formatMessage(messages.usedIn),
          ],
          ...rows,
        ]}
      />
    </div>
  );
};

export default DynamicAttributes;
