import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import {
  codebookDefinitionValueContext,
  codebookTextOf,
  getLayoutsOfNodeType,
  type Variable,
} from '@codaco/protocol-validation';

import {
  dynamicAttributeEntries,
  nodeLabelNameMessages,
} from '../../codebook/components/DynamicAttributeList.tsx';
import { edgeTypeConnections } from '../../display/edgeTypeConnections.tsx';
import { VariablePill } from '../../fields/VariablePill.tsx';
import { summaryMessages } from '../summaryMessages.ts';
import DualLink from './DualLink.tsx';
import EntityBadge from './EntityBadge.tsx';
import LayoutName from './LayoutName.tsx';
import MiniTable from './MiniTable.tsx';
import PrintedPage from './PrintedPage.tsx';
import SummaryContext from './SummaryContext.tsx';
import {
  SummaryDynamicValuesContext,
  SummaryMarkdown,
} from './SummaryText.tsx';
import Variables from './Variables.tsx';
const messages = defineMessages({
  ego: {
    id: 'protocolBuilder.protocolSummary.entity.ego',
    defaultMessage: 'Ego',
    description:
      'Heading of the section of the printable protocol summary for the ego, the codebook entry for the interviewee, above the table of its variables.',
  },
  dynamicAttributes: {
    id: 'protocolBuilder.protocolSummary.entity.dynamicAttributes',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading of the table of a node type’s, edge type’s or the participant’s dynamic attributes in the printable protocol summary: values, such as a name or a short phrase, that the codebook defines and that can be shown in the text of any stage.',
  },
  layouts: {
    id: 'protocolBuilder.protocolSummary.entity.layouts',
    defaultMessage: 'Layouts',
    description:
      'Row label on the page for one node type in the printable protocol summary, read by the researcher and by anyone they share the printed summary with. The row lists the layouts (named sets of node positions) in which a stage places nodes of this type; each links to the page of the summary that describes the layout.',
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
  // A node type's Label is listed first, with its other dynamic attributes.
  const dynamicAttributes = [
    ...(entity === 'node' && label !== undefined
      ? [
          {
            id: 'label',
            name: intl.formatMessage(nodeLabelNameMessages.labelName),
            description: intl.formatMessage(
              nodeLabelNameMessages.labelDescription,
            ),
            text: codebookTextOf(label),
          },
        ]
      : []),
    ...dynamicAttributeEntries(definition, intl.locale).map((entry) => ({
      ...entry,
      text: codebookTextOf(
        isRecord(definition) && isRecord(definition.dynamicAttributes)
          ? definition.dynamicAttributes[entry.id]
          : undefined,
      ),
    })),
  ];

  const layouts =
    entity === 'node' && type ? getLayoutsOfNodeType(protocol, type) : [];
  const connections =
    entity === 'edge' && type
      ? edgeTypeConnections(codebook, type, intl)
      : undefined;
  const rows = [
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
            <Heading level="h2" margin="none" className="text-lg">
              {intl.formatMessage(messages.dynamicAttributes)}
            </Heading>
            <MiniTable
              wide
              rows={[
                [
                  intl.formatMessage(summaryMessages.name),
                  intl.formatMessage(summaryMessages.value),
                ],
                ...dynamicAttributes.map(({ id, name, description, text }) => [
                  <span
                    key={`name-${id}`}
                    id={`dynamic-attribute-${id}`}
                    className="inline-block max-w-[7cm]"
                  >
                    <VariablePill
                      name={name}
                      kind="dynamic"
                      description={description}
                    />
                  </span>,
                  <SummaryMarkdown key={`value-${id}`} value={text} />,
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
