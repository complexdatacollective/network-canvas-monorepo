'use client';

import { Upload } from 'lucide-react';
import { parseAsInteger, useQueryState } from 'nuqs';
import type { ReactNode } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import ProtocolDropZone from '~/components/ProtocolImport/ProtocolDropZone';
import { PROTOCOL_EXTENSION } from '~/fresco.config';
import { useProtocolImport } from '~/hooks/useProtocolImport';

const messages = defineMessages({
  importProtocols: {
    id: 'fresco.OnboardSteps.UploadProtocol.importProtocols',
    defaultMessage: 'Import Protocols',
    description:
      'Heading of the setup wizard step where the researcher can upload interview protocol files. Import is an action here (adding files to the installation).',
  },
  ifYouHaveAlreadyCreatedANetwork: {
    id: 'fresco.OnboardSteps.UploadProtocol.ifYouHaveAlreadyCreatedANetwork',
    defaultMessage:
      'If you have already created a Network Canvas protocol ( <tag1>.netcanvas</tag1>) you can import it now.',
    description:
      'Paragraph in the protocol upload step of the setup wizard. tag1 wraps the file extension .netcanvas, shown in code style; keep the extension untranslated.',
  },
  ifYouDonAposTHaveA: {
    id: 'fresco.OnboardSteps.UploadProtocol.ifYouDonAposTHaveA',
    defaultMessage:
      "If you don't have a protocol yet, you can upload one later from the dashboard.",
    description:
      'Second paragraph in the protocol upload step of the setup wizard, reassuring a researcher without a protocol that they can upload one later from the dashboard.',
  },
  copyImportProtocols: {
    id: 'fresco.ProtocolImport.ProtocolImportDropzone.copyImportProtocols',
    defaultMessage: 'Import protocols',
    description:
      'Heading of the protocol upload area in the setup wizard when nothing is being dragged. Import is a verb: it uploads protocol files into this installation.',
  },
  dragDropFilesHere: {
    id: 'fresco.ProtocolImport.ProtocolImportDropzone.dragDropFilesHere',
    defaultMessage: 'Drag & drop <tag1>{value1}</tag1> files here',
    description:
      'Hint under the heading of the protocol upload area. value1 is the protocol file extension, shown in code style and not translated; tag1 wraps it.',
  },
  browseFiles: {
    id: 'fresco.ProtocolImport.ProtocolImportDropzone.browseFiles',
    defaultMessage: 'Browse files',
    description:
      "Button in the protocol upload area that opens the computer's file picker so the researcher can choose protocol files instead of dragging them.",
  },
});

const renderCodeChunks = (chunks: ReactNode[]) => <code>{chunks}</code>;

export default function UploadProtocol({
  storageReady,
}: Readonly<{ storageReady: boolean }>) {
  const intl = useAppIntl();
  const [currentStep, setCurrentStep] = useQueryState(
    'step',
    parseAsInteger.withDefault(1),
  );
  const { importProtocols } = useProtocolImport({ storageReady });

  return (
    <ProtocolDropZone onFilesAccepted={importProtocols}>
      {(browse) => (
        <div>
          <Heading level="h2">
            {intl.formatMessage(messages.importProtocols)}
          </Heading>
          <Paragraph>
            {intl.formatMessage(messages.ifYouHaveAlreadyCreatedANetwork, {
              tag1: renderCodeChunks,
            })}
          </Paragraph>
          <Paragraph>
            {intl.formatMessage(messages.ifYouDonAposTHaveA)}
          </Paragraph>
          <div className="flex flex-col items-center gap-3 rounded-sm border-2 border-dashed p-6 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-current/5">
              <Upload aria-hidden className="size-6" />
            </div>
            <div>
              <Heading level="h3" margin="none" className="text-lg">
                {intl.formatMessage(messages.copyImportProtocols)}
              </Heading>
              <Paragraph
                intent="smallText"
                margin="none"
                emphasis="muted"
                className="mt-1"
              >
                {intl.formatMessage(messages.dragDropFilesHere, {
                  value1: PROTOCOL_EXTENSION,
                  tag1: renderCodeChunks,
                })}
              </Paragraph>
            </div>
            <Button onClick={browse}>
              {intl.formatMessage(messages.browseFiles)}
            </Button>
          </div>
          <div className="mt-6 flex justify-end">
            <Button
              onClick={() => void setCurrentStep(currentStep + 1)}
              color="primary"
            >
              {intl.formatMessage(commonMessages.continue)}
            </Button>
          </div>
        </div>
      )}
    </ProtocolDropZone>
  );
}
