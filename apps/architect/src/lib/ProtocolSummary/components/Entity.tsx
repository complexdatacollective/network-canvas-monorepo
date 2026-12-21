import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  defaultLabelMessages,
  dynamicAttributeEntries,
} from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';
import { VariablePill } from '@codaco/protocol-builder/fields/VariablePill';
import {
  codebookDefinitionValueContext,
  codebookTextOf,
  getLayoutsOfNodeType,
  isDefaultNodeLabel,
  type Variable,
} from '@codaco/protocol-validation';
import { edgeTypeConnections } from '~/components/Codebook/edgeTypeConnections';
import { summaryMessages } from '~/lib/ProtocolSummary/summaryMessages';

import DualLink from './DualLink';
import EntityBadge from './EntityBadge';
import LayoutName from './LayoutName';
import MiniTable from './MiniTable';
import PrintedPage from './PrintedPage';
import SummaryContext from './SummaryContext';
import { SummaryDynamicValuesContext, SummaryMarkdown } from './SummaryText';
import Variables from './Variables';
const messages = defineMessages({
  ego: {
    id: 'architect.protocolSummary.entity.ego',
    defaultMessage: 'Ego',
    description:
      'Heading of the section of the printable protocol summary for the ego, the codebook entry for the interviewee, above the table of its variables.',
  },
  dynamicAttributes: {
    id: 'architect.protocolSummary.entity.dynamicAttributes',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading of the table of a node type’s, edge type’s or the participant’s dynamic attributes in the printable protocol summary: values, such as a name or a short phrase, that the codebook defines and that can be shown in the text of any stage.',
  },
  layouts: {
    id: 'architect.protocolSummary.entity.layouts',
    defaultMessage: 'Layouts',
    description:
      'Row label on the page for one node type in the printable protocol summary of Architect, read by the researcher and by anyone they share the printed summary with. The row lists the layouts (named sets of node positions) in which a stage places nodes of this type; each links to the page of the summary that describes the layout.',
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

type EntityProps = {
  type?: string;
  entity: 'node' | 'edge' | 'ego';
  variables?: Record<string, Variable>;
  /** The type's codebook entry, whose Label and dynamic attributes are printed. */
  definition?: unknown;
};

/**
 * One codebook entity type: its name, its Label (node types), the layouts
 * that a stage places its nodes in (node types), its direction and allowed
 * connections (edge types), its dynamic attributes, and its attributes. The
 * Label and the dynamic attributes are read as the editor shows them: each
 * language's text, with its inline logic as labelled versions and its values
 * as pills.
 */
const Entity = ({ type, entity, variables, definition }: EntityProps) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const codebook = protocol.codebook;

  // What the type's own text can show: the type's attributes, its Label and
  // dynamic attributes, and its own conditions and functions; no stage.
  const site = useMemo(() => {
    const conditions = isRecord(definition) ? definition.conditions : undefined;
    return {
      context: codebookDefinitionValueContext({
        codebook,
        entity,
        ...(type === undefined ? {} : { type }),
      }),
      conditions: {
        values: isRecord(conditions) ? conditions : {},
        codebook,
        subject:
          entity === 'ego' || type === undefined ? undefined : { entity, type },
        allowEgoRules: entity === 'ego',
      },
    };
  }, [codebook, definition, entity, type]);

  const label = isRecord(definition) ? definition.label : undefined;
  const dynamicAttributes = dynamicAttributeEntries(definition, intl.locale);
  const dynamicAttributeText = (id: string) =>
    codebookTextOf(
      isRecord(definition) && isRecord(definition.dynamicAttributes)
        ? definition.dynamicAttributes[id]
        : undefined,
    );

  const layouts =
    entity === 'node' && type ? getLayoutsOfNodeType(protocol, type) : [];
  const connections =
    entity === 'edge' && type
      ? edgeTypeConnections(codebook, type, intl)
      : undefined;
  const rows = [
    ...(entity === 'node' && label !== undefined
      ? [
          [
            intl.formatMessage(summaryMessages.label),
            isDefaultNodeLabel(definition) ? (
              <div key="label" className="flex flex-col items-start gap-2">
                <Badge tone="success" appearance="outline" size="sm">
                  {intl.formatMessage(defaultLabelMessages.defaultLabel)}
                </Badge>
                <Paragraph margin="none">
                  {intl.formatMessage(defaultLabelMessages.defaultExplanation)}
                </Paragraph>
              </div>
            ) : (
              <SummaryMarkdown key="label" value={codebookTextOf(label)} />
            ),
          ],
        ]
      : []),
    ...(layouts.length > 0
      ? [
          [
            intl.formatMessage(messages.layouts),
            layouts.map((layoutId) => (
              <div key={layoutId}>
                <DualLink to={`#layout-${layoutId}`}>
                  <span className="wrap-anywhere">
                    <LayoutName id={layoutId} />
                  </span>
                </DualLink>
              </div>
            )),
          ],
        ]
      : []),
    ...(connections
      ? [
          [connections.directionLabel, connections.direction],
          [connections.connectionsLabel, connections.connections],
        ]
      : []),
  ];

  return (
    <PrintedPage id={entity === 'ego' ? 'ego' : `entity-${type ?? ''}`}>
      {entity !== 'ego' && type && (
        <EntityBadge type={type} entity={entity} iconSize="tiny" />
      )}

      {entity === 'ego' && (
        <Heading level="h1">{intl.formatMessage(messages.ego)}</Heading>
      )}

      <SummaryDynamicValuesContext value={site}>
        {rows.length > 0 && (
          <MiniTable rotated narrowLabels wide className="m-0" rows={rows} />
        )}

        {dynamicAttributes.length > 0 && (
          <div>
            <Heading level="h4" margin="none">
              {intl.formatMessage(messages.dynamicAttributes)}
            </Heading>
            <MiniTable
              wide
              rows={[
                [
                  intl.formatMessage(summaryMessages.name),
                  intl.formatMessage(summaryMessages.value),
                ],
                ...dynamicAttributes.map(({ id, name }) => [
                  <span
                    key={`name-${id}`}
                    id={`dynamic-attribute-${id}`}
                    className="inline-block max-w-[7cm]"
                  >
                    <VariablePill name={name} kind="dynamic" />
                  </span>,
                  <SummaryMarkdown
                    key={`value-${id}`}
                    value={dynamicAttributeText(id)}
                  />,
                ]),
              ]}
            />
          </div>
        )}
      </SummaryDynamicValuesContext>

      <Variables variables={variables} />
    </PrintedPage>
  );
};
export default Entity;
