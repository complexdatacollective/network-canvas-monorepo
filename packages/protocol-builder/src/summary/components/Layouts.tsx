import { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { describeLayouts } from '@codaco/protocol-builder-core/derived/layouts';

import DualLink from './DualLink.tsx';
import EntityBadge from './EntityBadge.tsx';
import MiniTable from './MiniTable.tsx';
import PrintedPage from './PrintedPage.tsx';
import SummaryContext from './SummaryContext.tsx';

const messages = defineMessages({
  layouts: {
    id: 'protocolBuilder.protocolSummary.layouts.layouts',
    defaultMessage: 'Layouts',
    description:
      'Heading of the page of the printable protocol summary that lists the layouts of the codebook. A layout is a named set of node positions that participants create on a Sociogram or a Network Composer. Read by the researcher and by anyone they share the printed summary with.',
  },
  setBy: {
    id: 'protocolBuilder.protocolSummary.layouts.setBy',
    defaultMessage: 'Created on',
    description:
      'Row label in the table for one layout in the printable protocol summary. The row lists the stages on which participants or the automatic layout place nodes in the layout, so the layout is created there. Read by the researcher and by anyone they share the printed summary with.',
  },
  readBy: {
    id: 'protocolBuilder.protocolSummary.layouts.readBy',
    defaultMessage: 'Shown on',
    description:
      'Row label in the table for one layout in the printable protocol summary. The row lists the stages that show the node positions stored in the layout, such as a Narrative. Read by the researcher and by anyone they share the printed summary with.',
  },
  nodeTypes: {
    id: 'protocolBuilder.protocolSummary.layouts.nodeTypes',
    defaultMessage: 'Applied to',
    description:
      'Row label in the table for one layout in the printable protocol summary. The row lists the node types that the layout is applied to: nodes of these types have positions in the layout. Read by the researcher and by anyone they share the printed summary with.',
  },
  namedByRules: {
    id: 'protocolBuilder.protocolSummary.layouts.namedByRules',
    defaultMessage: 'Named in rules on',
    description:
      'Row label in the table for one layout in the printable protocol summary. The row lists the stages with a rule (a filter, skip logic or a condition) that checks whether a node has a position in the layout. Read by the researcher and by anyone they share the printed summary with.',
  },
  notInUse: {
    id: 'protocolBuilder.protocolSummary.layouts.notInUse',
    defaultMessage: 'Not in use',
    description:
      'Text in the table for one layout in the printable protocol summary, shown when no stage and no rule uses the layout. Read by the researcher and by anyone they share the printed summary with.',
  },
});

/**
 * The codebook's layouts, each with the stages that place nodes in it, show
 * its positions or name it in a rule, and the node types that have positions
 * in it.
 */
const Layouts = () => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const layouts = describeLayouts(protocol);

  if (layouts.length === 0) return null;

  const stageLinks = (stageIds: string[]) =>
    stageIds.flatMap((stageId) => {
      const stage = protocol.stages.find(({ id }) => id === stageId);
      if (!stage) return [];
      return [
        <div key={stageId}>
          <DualLink to={`#stage-${stageId}`}>
            <bdi className="wrap-anywhere">{stage.label}</bdi>
          </DualLink>
        </div>,
      ];
    });

  return (
    <PrintedPage id="layouts">
      <Heading level="h1">{intl.formatMessage(messages.layouts)}</Heading>
      {layouts.map((layout) => {
        const rows = [
          { label: messages.setBy, cells: stageLinks(layout.setBy) },
          { label: messages.readBy, cells: stageLinks(layout.readBy) },
          {
            label: messages.nodeTypes,
            cells: layout.nodeTypes.map((type) => (
              <EntityBadge key={type} type={type} entity="node" link tiny />
            )),
          },
          {
            label: messages.namedByRules,
            cells: stageLinks(layout.namedByRules),
          },
        ].filter(({ cells }) => cells.length > 0);
        return (
          <div key={layout.id} id={`layout-${layout.id}`}>
            <Heading level="h2">
              <bdi>{layout.name}</bdi>
            </Heading>
            {layout.inUse ? (
              <MiniTable
                rotated
                rows={rows.map(({ label, cells }) => [
                  intl.formatMessage(label),
                  cells,
                ])}
              />
            ) : (
              <p>{intl.formatMessage(messages.notInUse)}</p>
            )}
          </div>
        );
      })}
    </PrintedPage>
  );
};

export default Layouts;
