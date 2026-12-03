import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import {
  findUnreachableLayoutReads,
  type Stage,
} from '@codaco/protocol-validation';

import { useProtocolContext } from '../state/protocolContext.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.unreachableLayout.title',
    defaultMessage: 'No stage places some nodes in this layout',
    description:
      'Title of the warning in the stage editor of Architect, read by the researcher, shown under the layout chosen for a stage that shows positions without placing nodes: a Narrative preset, or a Sociogram stage in Manual mode whose prompts do not let participants position nodes. It says that no stage places nodes of some node types in that layout, so those nodes have positions there only if a roster supplies them.',
  },
  description: {
    id: 'protocolBuilder.unreachableLayout.description',
    defaultMessage:
      'No stage places {count, plural, one {{nodeTypes} nodes} other {nodes of the types {nodeTypes}}} in the layout “{layout}”, so they are shown here only if a roster gives them positions in this layout. Add a Sociogram or a Network Composer that places them in this layout, or choose another layout.',
    description:
      'Text of the warning in the stage editor of Architect, read by the researcher, shown under the layout chosen for a preset of a Narrative stage when some of the node types of that Narrative stage are not placed in the layout by any stage. nodeTypes is the list of those node type names, already joined; count is how many there are; layout is the name of the layout. A Sociogram and a Network Composer are stage types in which participants place nodes. A roster is a data file of nodes that can give them positions.',
  },
  sociogramDescription: {
    id: 'protocolBuilder.unreachableLayout.sociogramDescription',
    defaultMessage:
      'No stage places {count, plural, one {{nodeTypes} nodes} other {nodes of the types {nodeTypes}}} in the layout “{layout}”, so they are shown here only if a roster gives them positions in this layout. Let participants position nodes during a prompt of this stage, choose Automatic mode under Layout mode, or add an earlier stage that places them in this layout.',
    description:
      'Text of the warning in the Layout section of a Sociogram stage in the stage editor of Architect, read by the researcher. It is shown when the stage is in Manual mode, none of its prompts lets participants position nodes, and some of the node types of this stage are not placed in the layout chosen for it by any stage. nodeTypes is the list of those node type names, already joined; count is how many there are; layout is the name of the layout. To position nodes is to drag them onto the canvas and move them. Automatic mode is a choice of the Layout mode control under this warning, which places nodes without the participant. A roster is a data file of nodes that can give them positions.',
  },
});

/**
 * The node types for which `draft`, a stage as it is being edited, reads a
 * layout that no other stage places them in. `presetId` picks the preset of
 * a stage that reads a layout per preset.
 */
export function useUnreachableLayoutTypes(
  draft: Stage | undefined,
  presetId?: string,
): readonly string[] {
  const { codebook, orderedStages } = useProtocolContext();
  return useMemo(() => {
    if (draft === undefined) return [];
    const stages = [
      ...orderedStages.filter((stage) => stage.id !== draft.id),
      draft,
    ];
    return (
      findUnreachableLayoutReads({ codebook, stages }).find(
        (read) => read.stageId === draft.id && read.presetId === presetId,
      )?.nodeTypes ?? []
    );
  }, [codebook, draft, orderedStages, presetId]);
}

type UnreachableLayoutAlertProps = Readonly<{
  layoutId: string;
  nodeTypes: readonly string[];
  stageType: Extract<Stage['type'], 'Sociogram' | 'Narrative'>;
}>;

/**
 * Warns that a stage shows positions from a layout in which no stage places
 * nodes of some of its types. Advisory only: such a protocol is valid.
 * `stageType` picks the remedy, as a Sociogram can place the nodes itself.
 */
export default function UnreachableLayoutAlert({
  layoutId,
  nodeTypes,
  stageType,
}: UnreachableLayoutAlertProps) {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  if (nodeTypes.length === 0) return null;
  const names = nodeTypes.map((type) => codebook.node?.[type]?.name ?? type);
  return (
    <Alert variant="warning">
      <AlertTitle>{intl.formatMessage(messages.title)}</AlertTitle>
      <AlertDescription>
        {intl.formatMessage(
          stageType === 'Sociogram'
            ? messages.sociogramDescription
            : messages.description,
          {
            count: names.length,
            nodeTypes: intl.formatList(names, { type: 'conjunction' }),
            layout: codebook.layouts?.[layoutId]?.name ?? layoutId,
          },
        )}
      </AlertDescription>
    </Alert>
  );
}
