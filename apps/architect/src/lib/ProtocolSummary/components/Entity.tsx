import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { nodeLabelNameMessages } from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';
import type { DynamicMessageSite } from '@codaco/protocol-builder/fields/dynamicText/messageSite';
import { VariablePill } from '@codaco/protocol-builder/fields/VariablePill';
import {
  getLayoutsOfNodeType,
  heldTranslations,
  labelValueContext,
  type Variable,
} from '@codaco/protocol-validation';
import { edgeTypeConnections } from '~/components/Codebook/edgeTypeConnections';

import DualLink from './DualLink';
import DynamicAttributes from './DynamicAttributes';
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
  interview: {
    id: 'architect.protocolSummary.entity.interview',
    defaultMessage: 'Interview',
    description:
      'Heading of the section of the printable protocol summary for the interview, above the table of its dynamic attributes: attributes about the interview as a whole whose values are worked out during it. Shown only when the interview has dynamic attributes.',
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
  entity: 'node' | 'edge' | 'ego' | 'interview';
  variables?: Record<string, Variable>;
  /** A node type's codebook entry, whose Label is printed. */
  definition?: unknown;
};

/**
 * The Label of a node type, read as its editor shows it: each language's text,
 * with the cases of its conditional text labelled and its values as pills.
 */
const NodeLabel = ({
  type,
  definition,
}: Readonly<{ type: string; definition: unknown }>) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const codebook = protocol.codebook;
  // The Label shows values of its own node, and reads the conditions and
  // functions of its node type; no stage's.
  const site = useMemo((): DynamicMessageSite => {
    const conditions = isRecord(definition) ? definition.conditions : undefined;
    return {
      context: labelValueContext({ codebook, type }),
      conditions: {
        values: isRecord(conditions) ? conditions : {},
        codebook,
        subject: { entity: 'node', type },
        allowEgoRules: false,
      },
    };
  }, [codebook, definition, type]);
  const label = isRecord(definition) ? definition.label : undefined;
  if (label === undefined) return null;
  return (
    <SummaryDynamicValuesContext value={site}>
      <div
        id={`label-${type}`}
        className="flex flex-wrap items-baseline gap-x-4 gap-y-2"
      >
        <VariablePill
          name={intl.formatMessage(nodeLabelNameMessages.labelName)}
          kind="label"
          lang={intl.locale}
          description={intl.formatMessage(
            nodeLabelNameMessages.labelDescription,
          )}
        />
        <div className="min-w-0 flex-1">
          <SummaryMarkdown value={heldTranslations(label)} />
        </div>
      </div>
    </SummaryDynamicValuesContext>
  );
};

/**
 * One entry of the codebook: its name, its Label (node types), the layouts
 * that a stage places its nodes in (node types), its direction and allowed
 * connections (edge types), its dynamic attributes, and its attributes. The
 * interview has only dynamic attributes.
 */
const Entity = ({ type, entity, variables, definition }: EntityProps) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const codebook = protocol.codebook;
  const typed = entity === 'node' || entity === 'edge';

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
    <PrintedPage id={typed ? `entity-${type ?? ''}` : entity}>
      {typed && type && (
        <EntityBadge type={type} entity={entity} iconSize="tiny" />
      )}

      {!typed && (
        <Heading level="h1">{intl.formatMessage(messages[entity])}</Heading>
      )}

      {entity === 'node' && type && (
        <NodeLabel type={type} definition={definition} />
      )}

      {rows.length > 0 && (
        <MiniTable rotated narrowLabels wide className="m-0" rows={rows} />
      )}

      {typed ? (
        type && <DynamicAttributes owner={{ entity, type }} />
      ) : (
        <DynamicAttributes owner={{ entity }} />
      )}

      {entity !== 'interview' && <Variables variables={variables} />}
    </PrintedPage>
  );
};
export default Entity;
