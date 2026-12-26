import { useMemo } from 'react';

import { defineMessages, isolateDirection } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { unreachableLayoutReadsOf } from '@codaco/protocol-builder-core/derived/issues';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { useEditorProtocol } from '../host/EditorHostProvider.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.unreachableLayoutsAlert.title',
    defaultMessage: 'No stage places some nodes in a layout',
    description:
      'Title of the warning in the Issues panel of the toolbar, read by the researcher, shown when a stage shows positions from a layout (a named set of node positions) in which no stage places nodes of some of its node types.',
  },
  description: {
    id: 'protocolBuilder.unreachableLayoutsAlert.description',
    defaultMessage:
      'These stages show positions from a layout, but no stage places nodes of some of their types in that layout. Those nodes are shown only if a roster gives them positions in the layout. Add a Sociogram or a Network Composer that places them in the layout, or choose another layout on the stage.',
    description:
      'Text of the warning in the Issues panel of the toolbar, read by the researcher, about stages that show positions from a layout in which no stage places some of their nodes. A Sociogram and a Network Composer are stage types in which participants place nodes. A roster is a data file of nodes that can give them positions. A list of the stages follows.',
  },
  entry: {
    id: 'protocolBuilder.unreachableLayoutsAlert.entry',
    defaultMessage:
      '{stage} shows the layout “{layout}”, in which no stage places {count, plural, one {{nodeTypes} nodes} other {nodes of the types {nodeTypes}}}.',
    description:
      'One item in the list of the warning in the Issues panel of the toolbar, read by the researcher, about layouts with no positions for some nodes. stage is the name of the stage; layout is the name of the layout; nodeTypes is the list of node type names, already joined; count is how many node types there are.',
  },
});

type StageLayoutRead = {
  stageId: string;
  layoutId: string;
  nodeTypes: readonly string[];
};

/**
 * One entry per stage and layout: a Narrative reads per preset, and two of
 * its presets that show one layout say the same thing.
 */
const groupByStageAndLayout = (
  reads: readonly StageLayoutRead[],
): StageLayoutRead[] => {
  const grouped = new Map<string, StageLayoutRead>();
  for (const { stageId, layoutId, nodeTypes } of reads) {
    const key = `${stageId}:${layoutId}`;
    const existing = grouped.get(key);
    grouped.set(key, {
      stageId,
      layoutId,
      nodeTypes: [...new Set([...(existing?.nodeTypes ?? []), ...nodeTypes])],
    });
  }
  return [...grouped.values()];
};

const stagesOf = ({ stages }: CurrentProtocol) => stages;
const codebookOf = ({ codebook }: CurrentProtocol) => codebook;

export const useUnreachableLayoutsAlertShown = () =>
  useEditorProtocol(unreachableLayoutReadsOf).length > 0;

/**
 * Warning in the Issues panel shown when a stage shows positions from a layout in which
 * no stage places nodes of some of its types. Advisory only: such a protocol
 * is valid. Renders nothing when there is no such stage.
 */
const UnreachableLayoutsAlert = () => {
  const intl = useAppIntl();
  const unreachable = useEditorProtocol(unreachableLayoutReadsOf);
  const reads = useMemo(
    () => groupByStageAndLayout(unreachable),
    [unreachable],
  );
  const stages = useEditorProtocol(stagesOf);
  const codebook = useEditorProtocol(codebookOf);

  if (reads.length === 0) {
    return null;
  }

  return (
    <Alert variant="warning">
      <AlertTitle>{intl.formatMessage(messages.title)}</AlertTitle>
      <AlertDescription>
        <span className="block">
          {intl.formatMessage(messages.description)}
        </span>
        <ul className="mt-2 list-disc ps-5">
          {reads.map((read) => {
            const names = read.nodeTypes.map(
              (type) => codebook.node?.[type]?.name ?? type,
            );
            const stageName =
              stages.find((stage) => stage.id === read.stageId)?.label ??
              read.stageId;
            const layoutName =
              codebook.layouts?.[read.layoutId]?.name ?? read.layoutId;
            // Each name is isolated in the direction that the message would
            // isolate it in as text, so a name such as "2024" reads right to
            // left in a right-to-left sentence.
            return (
              <li key={`${read.stageId}:${read.layoutId}`}>
                {intl.formatMessage(messages.entry, {
                  stage: (
                    <bdi dir={isolateDirection(stageName, intl.direction)}>
                      {stageName}
                    </bdi>
                  ),
                  layout: (
                    <bdi dir={isolateDirection(layoutName, intl.direction)}>
                      {layoutName}
                    </bdi>
                  ),
                  count: names.length,
                  nodeTypes: intl.formatList(names, { type: 'conjunction' }),
                })}
              </li>
            );
          })}
        </ul>
      </AlertDescription>
    </Alert>
  );
};

export default UnreachableLayoutsAlert;
