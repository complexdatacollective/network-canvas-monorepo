'use client';

import {
  CirclePlay,
  FileInput,
  HardDrive,
  LayoutTemplate,
  Plus,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Pattern } from '@codaco/art';
import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { ProtocolCard } from '@codaco/fresco-ui/ProtocolCard';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import GuardedLink from '~/components/navigation/GuardedLink';
import { TEMPLATES_PATH } from '~/lib/protocol-editing/paths';
import type { Template } from '~/lib/protocol-templates/templates';

import ReasonButton from '../[lineageId]/_shell/ReasonButton';
import NewProtocolDialog from './NewProtocolDialog';
import { storageMessages } from './storageMessages';

const messages = defineMessages({
  create: {
    id: 'fresco.FirstRun.create',
    defaultMessage: 'Create a new protocol',
    description:
      'Heading of the first of four ways to add the first protocol to Fresco.',
  },
  createDescription: {
    id: 'fresco.FirstRun.createDescription',
    defaultMessage:
      'Choose a name and languages, then add stages one at a time. Participants cannot see the protocol until you publish it.',
    description: 'Describes how a researcher creates a new protocol.',
  },
  newProtocol: {
    id: 'fresco.FirstRun.newProtocol',
    defaultMessage: 'New protocol',
    description:
      'Button that opens the dialog to create the first protocol in Fresco.',
  },
  template: {
    id: 'fresco.FirstRun.template',
    defaultMessage: 'Start from a template',
    description:
      'Heading of the second of four ways to add the first protocol to Fresco.',
  },
  templateDescription: {
    id: 'fresco.FirstRun.templateDescription',
    defaultMessage:
      '{count, plural, one {# research template} other {# research templates}} that you can adapt, on topics such as caregiving and migration.',
    description:
      'Describes the templates from which a new protocol can be made. count is the number of templates.',
  },
  browse: {
    id: 'fresco.FirstRun.browse',
    defaultMessage: 'Browse templates',
    description:
      'Link or button that shows the templates from which a new protocol can be made.',
  },
  sample: {
    id: 'fresco.FirstRun.sample',
    defaultMessage: 'Explore the sample protocol',
    description:
      'Heading of the third of four ways to add the first protocol to Fresco. The sample protocol is an example that shows what Network Canvas can do.',
  },
  sampleDescription: {
    id: 'fresco.FirstRun.sampleDescription',
    defaultMessage:
      '{count, plural, one {# stage that introduces} other {# stages that introduce}} the main features of Network Canvas.',
    description:
      'Describes the sample protocol. count is the number of its stages.',
  },
  sampleButton: {
    id: 'fresco.FirstRun.useSample',
    defaultMessage: 'Use the sample protocol',
    description:
      'Button that opens the dialog to create a protocol that is a copy of the sample protocol.',
  },
  import: {
    id: 'fresco.FirstRun.import',
    defaultMessage: 'Import a protocol',
    description:
      'Heading of the last of four ways to add the first protocol to Fresco.',
  },
  importDescription: {
    id: 'fresco.FirstRun.importDescription',
    defaultMessage:
      'Open a .netcanvas file from your computer, or drop one anywhere on this page.',
    description:
      'Describes how a protocol file is imported. .netcanvas is the file extension of a protocol file, which is not translated.',
  },
  importButton: {
    id: 'fresco.FirstRun.importButton',
    defaultMessage: 'Import',
    description:
      'Button that opens the file chooser, to import a protocol file. A verb.',
  },
});

type FirstRunProps = Readonly<{
  storageReady: boolean;
  templates: readonly Template[];
  onCreated: (lineageId: string) => void;
  /** Opens the file chooser. */
  onImport: () => void;
  /** Without it, a link leads to the page with the templates. */
  onBrowseTemplates?: () => void;
}>;

/** The four ways to add the first protocol. */
export default function FirstRun({
  storageReady,
  templates,
  onCreated,
  onImport,
  onBrowseTemplates,
}: FirstRunProps) {
  const intl = useAppIntl();
  const [dialog, setDialog] = useState<{ open: boolean; template?: Template }>({
    open: false,
  });
  const sample = templates.find(({ kind }) => kind === 'sample');
  const noStorage =
    sample?.hasFiles && !storageReady
      ? intl.formatMessage(storageMessages.noStorage)
      : null;
  const browse = intl.formatMessage(messages.browse);

  return (
    <div className="@container">
      <div className="grid gap-8 @min-[64rem]:grid-cols-[5fr_6fr]">
        <ProtocolCard
          background={
            <Pattern
              seed="new-protocol"
              className="absolute inset-0 size-full"
            />
          }
        >
          <div className="relative flex h-full min-h-[20rem] flex-col justify-end p-6 @min-[64rem]:min-h-[27rem] @min-[64rem]:p-8">
            <Heading level="h2">{intl.formatMessage(messages.create)}</Heading>
            <Paragraph>
              {intl.formatMessage(messages.createDescription)}
            </Paragraph>
            <div>
              <Button
                color="primary"
                icon={<Plus aria-hidden />}
                onClick={() => setDialog({ open: true })}
              >
                {intl.formatMessage(messages.newProtocol)}
              </Button>
            </div>
          </div>
        </ProtocolCard>
        <Surface noContainer maxWidth="none" spacing="none" shadow="sm">
          <ul className="divide-outline flex h-full flex-col divide-y">
            <Choice
              icon={<LayoutTemplate />}
              title={intl.formatMessage(messages.template)}
              description={intl.formatMessage(messages.templateDescription, {
                count: templates.filter(({ kind }) => kind === 'template')
                  .length,
              })}
            >
              {onBrowseTemplates ? (
                <Button size="sm" onClick={onBrowseTemplates}>
                  {browse}
                </Button>
              ) : (
                <Button size="sm" asChild>
                  <GuardedLink href={TEMPLATES_PATH}>{browse}</GuardedLink>
                </Button>
              )}
            </Choice>
            {sample && (
              <Choice
                icon={<CirclePlay />}
                title={intl.formatMessage(messages.sample)}
                description={intl.formatMessage(messages.sampleDescription, {
                  count: sample.stages.length,
                })}
                note={noStorage}
              >
                <ReasonButton
                  size="sm"
                  unavailable={noStorage}
                  onClick={() => setDialog({ open: true, template: sample })}
                >
                  {intl.formatMessage(messages.sampleButton)}
                </ReasonButton>
              </Choice>
            )}
            <Choice
              icon={<FileInput />}
              title={intl.formatMessage(messages.import)}
              description={intl.formatMessage(messages.importDescription)}
            >
              <Button size="sm" onClick={onImport}>
                {intl.formatMessage(messages.importButton)}
              </Button>
            </Choice>
          </ul>
        </Surface>
      </div>
      <NewProtocolDialog
        open={dialog.open}
        template={dialog.template}
        onOpenChange={(open) => setDialog({ ...dialog, open })}
        onCreated={onCreated}
      />
    </div>
  );
}

const Choice = ({
  icon,
  title,
  description,
  note,
  children,
}: Readonly<{
  icon: ReactNode;
  title: string;
  description: string;
  note?: string | null;
  children: ReactNode;
}>) => (
  <li className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-4 px-6 py-6">
    <span
      aria-hidden
      className="bg-primary/10 text-primary flex size-12 shrink-0 items-center justify-center rounded-full [&>svg]:size-6"
    >
      {icon}
    </span>
    <div className="min-w-0 flex-1 basis-52">
      <Heading level="h3" margin="none" className="text-lg">
        {title}
      </Heading>
      <p className="text-text/75 text-sm">{description}</p>
      {note && (
        <p className="mt-2 flex items-start gap-2 text-sm">
          <HardDrive
            aria-hidden
            className="text-warning mt-0.5 size-4 shrink-0"
          />
          {note}
        </p>
      )}
    </div>
    {children}
  </li>
);
