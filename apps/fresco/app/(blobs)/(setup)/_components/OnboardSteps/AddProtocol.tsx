'use client';

import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { parseAsInteger, useQueryState } from 'nuqs';
import { useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import FirstRun from '~/app/dashboard/protocols/_components/FirstRun';
import ProtocolArt from '~/app/dashboard/protocols/_components/ProtocolArt';
import StatusBadge from '~/app/dashboard/protocols/_components/status/StatusBadge';
import TemplateGallery from '~/app/dashboard/protocols/templates/_components/TemplateGallery';
import ProtocolDropZone from '~/components/ProtocolImport/ProtocolDropZone';
import { useProtocolImport } from '~/hooks/useProtocolImport';
import type { Template } from '~/lib/protocol-templates/templates';
import type { ListedProtocol } from '~/queries/protocolSummary';

const messages = defineMessages({
  title: {
    id: 'fresco.AddProtocol.title',
    defaultMessage: 'Add a protocol',
    description:
      'Heading of the step of the setup in which a researcher can add the first protocol.',
  },
  lead: {
    id: 'fresco.AddProtocol.lead',
    defaultMessage:
      'A protocol defines the stages of an interview. You can also continue without one, and add protocols later from the dashboard.',
    description:
      'Introduction to the step of the setup in which a researcher can add the first protocol.',
  },
  added: {
    id: 'fresco.AddProtocol.added',
    defaultMessage: 'Protocols in Fresco',
    description:
      'Heading of the list of the protocols that were added during the setup.',
  },
  editLater: {
    id: 'fresco.AddProtocol.editLater',
    defaultMessage: 'You can edit it when setup is complete.',
    description:
      'Shown during the setup below the name of a protocol that is a draft.',
  },
  back: {
    id: 'fresco.AddProtocol.back',
    defaultMessage: 'Back',
    description:
      'Button during the setup that leads from the templates to the other ways to add a protocol.',
  },
});

/** The step of the setup that adds the first protocols. */
export default function AddProtocol({
  protocols,
  templates,
  storageReady,
}: Readonly<{
  protocols: readonly ListedProtocol[];
  templates: readonly Template[];
  storageReady: boolean;
}>) {
  const intl = useAppIntl();
  const router = useRouter();
  const [currentStep, setCurrentStep] = useQueryState(
    'step',
    parseAsInteger.withDefault(1),
  );
  const [isBrowsing, setIsBrowsing] = useState(false);
  const { importProtocols, dialogs } = useProtocolImport({ storageReady });

  const showCreated = () => {
    setIsBrowsing(false);
    router.refresh();
  };

  return (
    <ProtocolDropZone onFilesAccepted={importProtocols}>
      {(browse) => (
        <>
          <Heading level="h2">{intl.formatMessage(messages.title)}</Heading>
          <Paragraph>{intl.formatMessage(messages.lead)}</Paragraph>
          {protocols.length > 0 && (
            <section className="mb-8">
              <Heading level="h3">{intl.formatMessage(messages.added)}</Heading>
              <ul className="border-outline divide-outline divide-y rounded-sm border">
                {protocols.map(({ lineageId, name, live }) => (
                  <li
                    key={lineageId}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
                  >
                    <ProtocolArt name={name} className="h-10 w-14" />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="font-heading font-bold wrap-anywhere">
                        <bdi>{name}</bdi>
                      </p>
                      {live === null && (
                        <p className="text-text/75 text-sm">
                          {intl.formatMessage(messages.editLater)}
                        </p>
                      )}
                    </div>
                    <StatusBadge status={live === null ? 'draft' : 'live'} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {isBrowsing ? (
            <>
              <Button
                variant="text"
                className="mb-4"
                icon={<ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
                onClick={() => setIsBrowsing(false)}
              >
                {intl.formatMessage(messages.back)}
              </Button>
              <TemplateGallery
                templates={templates}
                storageReady={storageReady}
                onCreated={showCreated}
              />
            </>
          ) : (
            <FirstRun
              storageReady={storageReady}
              templates={templates}
              onCreated={showCreated}
              onImport={browse}
              onBrowseTemplates={() => setIsBrowsing(true)}
            />
          )}
          <div className="mt-6 flex justify-end">
            <Button
              color="primary"
              onClick={() => void setCurrentStep(currentStep + 1)}
            >
              {intl.formatMessage(commonMessages.continue)}
            </Button>
          </div>
          {dialogs}
        </>
      )}
    </ProtocolDropZone>
  );
}
