'use client';

import { Split } from 'lucide-react';
import { Suspense, useId, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { StageBadge } from '@codaco/fresco-ui/stages/StageBadge';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { interfaceDisplayName } from '@codaco/protocol-builder/interfaces/interfaceNames';
import { getLocaleMetadata } from '@codaco/protocol-validation';
import type { Template } from '~/lib/protocol-templates/templates';

import ProtocolEditorProviders from '../../[lineageId]/_shell/ProtocolEditorProviders';
import ReasonButton from '../../[lineageId]/_shell/ReasonButton';
import NewProtocolDialog from '../../_components/NewProtocolDialog';
import ProtocolArt from '../../_components/ProtocolArt';
import { storageMessages } from '../../_components/storageMessages';

const messages = defineMessages({
  list: {
    id: 'fresco.TemplateGallery.list',
    defaultMessage: 'Templates',
    description:
      'Accessible name of the list of templates from which a new protocol can be made.',
  },
  stageCount: {
    id: 'fresco.TemplateGallery.stageCount',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description: 'Number of stages of a template. count is that number.',
  },
  use: {
    id: 'fresco.TemplateGallery.use',
    defaultMessage: 'Use this template',
    description:
      'Button that opens the dialog to create a protocol that is a copy of the template that is shown.',
  },
  languages: {
    id: 'fresco.TemplateGallery.languages',
    defaultMessage: 'Languages',
    description: 'Label of the languages of a template.',
  },
  nodeTypes: {
    id: 'fresco.TemplateGallery.nodeTypes',
    defaultMessage: 'Node types',
    description: 'Label of the names of the node types of a template.',
  },
  edgeTypes: {
    id: 'fresco.TemplateGallery.edgeTypes',
    defaultMessage: 'Edge types',
    description: 'Label of the names of the edge types of a template.',
  },
  none: {
    id: 'fresco.TemplateGallery.none',
    defaultMessage: 'None',
    description:
      'Shown in place of the names of the node types or of the edge types of a template that has none.',
  },
  stages: {
    id: 'fresco.TemplateGallery.stages',
    defaultMessage: 'Stages',
    description: 'Heading of the list of the stages of a template.',
  },
  skipLogic: {
    id: 'fresco.TemplateGallery.skipLogic',
    defaultMessage: 'This stage has skip logic',
    description:
      'Shown below a stage of a template that some participants do not see, because of a rule in the protocol.',
  },
});

type TemplateGalleryProps = Readonly<{
  templates: readonly Template[];
  storageReady: boolean;
  onCreated: (lineageId: string) => void;
}>;

/** The templates, and what the chosen one contains. */
export default function TemplateGallery(props: TemplateGalleryProps) {
  return (
    <Suspense fallback={null}>
      <ProtocolEditorProviders>
        <Gallery {...props} />
      </ProtocolEditorProviders>
    </Suspense>
  );
}

function Gallery({
  templates: templatesAndSample,
  storageReady,
  onCreated,
}: TemplateGalleryProps) {
  const intl = useAppIntl();
  const templates = templatesAndSample.filter(
    ({ kind }) => kind === 'template',
  );
  const headingId = useId();
  const [chosenId, setChosenId] = useState(templates[0]?.id);
  const [isCreating, setIsCreating] = useState(false);
  const chosen = templates.find(({ id }) => id === chosenId);
  if (!chosen) return null;

  const listOf = (names: readonly string[]) =>
    names.length === 0
      ? intl.formatMessage(messages.none)
      : intl.formatList(names, { type: 'unit' });
  const facts = [
    {
      label: messages.languages,
      value: listOf(
        chosen.locales.map(
          (locale) => getLocaleMetadata(locale, intl.locale).label,
        ),
      ),
    },
    { label: messages.nodeTypes, value: listOf(chosen.nodeTypes) },
    { label: messages.edgeTypes, value: listOf(chosen.edgeTypes) },
  ];

  return (
    <div className="@container">
      <Surface noContainer maxWidth="none" spacing="none" shadow="sm">
        <div className="grid grid-cols-[minmax(0,1fr)] @min-[48rem]:grid-cols-[17rem_minmax(0,1fr)] @min-[70rem]:grid-cols-[25rem_minmax(0,1fr)]">
          <ul
            aria-label={intl.formatMessage(messages.list)}
            className="border-outline divide-outline divide-y @max-[48rem]:max-h-72 @max-[48rem]:overflow-y-auto @max-[48rem]:border-b @min-[48rem]:border-e"
          >
            {templates.map(({ id, name, stages }) => (
              <li key={id}>
                <button
                  type="button"
                  aria-current={id === chosen.id || undefined}
                  onClick={() => setChosenId(id)}
                  className={cx(
                    'focusable flex w-full items-center gap-4 px-5 py-2.5 text-start focus-visible:-outline-offset-2',
                    id === chosen.id
                      ? 'bg-primary/10'
                      : 'hover:bg-surface-1 hover:text-surface-1-contrast',
                  )}
                >
                  <ProtocolArt name={name} className="h-10 w-14" />
                  <span className="min-w-0">
                    <span className="font-heading block leading-tight font-bold">
                      {name}
                    </span>
                    <span className="block text-sm opacity-75">
                      {intl.formatMessage(messages.stageCount, {
                        count: stages.length,
                      })}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <article
            aria-labelledby={headingId}
            className="min-w-0 px-6 pt-6 pb-5 @min-[70rem]:px-8"
          >
            <div className="mb-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <Heading
                id={headingId}
                level="h2"
                margin="none"
                className="min-w-0 flex-1 basis-60"
              >
                {chosen.name}
              </Heading>
              <ReasonButton
                color="primary"
                className="shrink-0"
                unavailable={
                  chosen.hasFiles && !storageReady
                    ? intl.formatMessage(storageMessages.noStorage)
                    : null
                }
                onClick={() => setIsCreating(true)}
              >
                {intl.formatMessage(messages.use)}
              </ReasonButton>
            </div>
            <Paragraph>{chosen.description}</Paragraph>
            <dl className="border-outline mb-5 grid gap-x-6 gap-y-3 border-y py-3 text-sm @min-[36rem]:grid-cols-3">
              {facts.map(({ label, value }) => (
                <div key={label.id}>
                  <dt className="text-text/75">{intl.formatMessage(label)}</dt>
                  <dd className="font-bold">{value}</dd>
                </div>
              ))}
            </dl>
            <Heading level="h3">{intl.formatMessage(messages.stages)}</Heading>
            <ol className="gap-x-8 @min-[70rem]:columns-2">
              {chosen.stages.map(({ id, label, type, hasSkipLogic }) => (
                <li
                  key={id}
                  className="flex min-w-0 break-inside-avoid items-center gap-3 pb-2.5"
                >
                  <StageBadge type={type} size={36} />
                  <span className="min-w-0 leading-tight">
                    <span className="font-heading block text-sm font-bold">
                      {label}
                    </span>
                    <span className="text-text/75 block text-xs">
                      {interfaceDisplayName(type, intl)}
                    </span>
                    {hasSkipLogic && (
                      <span className="mt-1 flex items-center gap-1.5 text-xs">
                        <Split
                          aria-hidden
                          className="size-3.5 shrink-0 rotate-90 rtl:-rotate-90"
                        />
                        <span>{intl.formatMessage(messages.skipLogic)}</span>
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </article>
        </div>
      </Surface>
      <NewProtocolDialog
        open={isCreating}
        template={chosen}
        onOpenChange={setIsCreating}
        onCreated={onCreated}
      />
    </div>
  );
}
