import { commonMessages } from '@codaco/app-i18n/common';
import {
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import Table from '@codaco/protocol-builder/resourcesPage/Table';

import { formatTimestamp } from './formatTimestamp';
import type { ResolveFocus } from './ProtocolRow';

const messages = defineMessages({
  property: {
    id: 'architect.home.libraryPanel.property',
    defaultMessage: 'Property',
    description: 'Column heading for protocol metadata property names.',
  },
  value: {
    id: 'architect.home.libraryPanel.value',
    defaultMessage: 'Value',
    description: 'Column heading for protocol metadata values.',
  },
  stages: {
    id: 'architect.home.libraryPanel.stages',
    defaultMessage: 'Stages',
    description:
      'Row label in the protocol info dialog, followed by the number of stages (interview screens) in the protocol.',
  },
  nodeTypes: {
    id: 'architect.home.libraryPanel.nodeTypes',
    defaultMessage: 'Node types',
    description:
      "Row label in the protocol info dialog, followed by the number of node types in the protocol's codebook.",
  },
  edgeTypes: {
    id: 'architect.home.libraryPanel.edgeTypes',
    defaultMessage: 'Edge types',
    description:
      "Row label in the protocol info dialog, followed by the number of edge types in the protocol's codebook.",
  },
  assets: {
    id: 'architect.home.libraryPanel.assets',
    defaultMessage: 'Assets',
    description:
      'Row label in the protocol info dialog, followed by the number of uploaded resource files (images, video, audio, data files) in the protocol.',
  },
  added: {
    id: 'architect.home.libraryPanel.added',
    defaultMessage: 'Added',
    description:
      'Row label in the protocol info dialog, followed by the date the protocol was created.',
  },
  edited: {
    id: 'architect.home.libraryPanel.edited',
    defaultMessage: 'Edited',
    description:
      'Row label in the protocol info dialog, followed by the date the protocol was last changed.',
  },
  thisProtocolHasNoDescription: {
    id: 'architect.chrome.home.libraryPanel.thisProtocolHasNoDescription',
    defaultMessage: 'This protocol has no description.',
    description:
      'Shown in the protocol info dialog in place of the description when the protocol has none.',
  },
});

/** What the dialog shows of a protocol, from either library. */
export type ProtocolInfo = {
  name: string;
  description?: string;
  stageCount: number;
  nodeTypeCount: number;
  edgeTypeCount: number;
  assetCount: number;
  createdAt: number;
  updatedAt: number;
};

type ProtocolInfoDialogProps = {
  open: boolean;
  /** Kept while the dialog closes, so that it does not empty on its way out. */
  info: ProtocolInfo | null;
  onClose: () => void;
  finalFocus: ResolveFocus;
};

const ProtocolInfoDialog = ({
  open,
  info,
  onClose,
  finalFocus,
}: ProtocolInfoDialogProps) => {
  const intl = useAppIntl();
  const count = (label: MessageDescriptor, value: number) => ({
    label: intl.formatMessage(label),
    value: intl.formatNumber(value),
  });
  const date = (label: MessageDescriptor, value: number) => ({
    label: intl.formatMessage(label),
    value: formatTimestamp(value, intl),
  });

  return (
    <Dialog
      open={open}
      closeDialog={onClose}
      title={info?.name ?? ''}
      size="readable"
      finalFocus={finalFocus}
      footer={
        <Button onClick={onClose}>
          {intl.formatMessage(commonMessages.close)}
        </Button>
      }
    >
      {info && (
        <div className="flex flex-col gap-5">
          <Paragraph className="whitespace-pre-wrap">
            {info.description?.trim() ||
              intl.formatMessage(messages.thisProtocolHasNoDescription)}
          </Paragraph>
          <div className="flex flex-col overflow-hidden rounded">
            <Table
              columns={[
                {
                  Header: intl.formatMessage(messages.property),
                  accessor: 'label',
                },
                {
                  Header: intl.formatMessage(messages.value),
                  accessor: 'value',
                },
              ]}
              data={[
                count(messages.stages, info.stageCount),
                count(messages.nodeTypes, info.nodeTypeCount),
                count(messages.edgeTypes, info.edgeTypeCount),
                count(messages.assets, info.assetCount),
                date(messages.added, info.createdAt),
                date(messages.edited, info.updatedAt),
              ]}
            />
          </div>
        </div>
      )}
    </Dialog>
  );
};

export default ProtocolInfoDialog;
