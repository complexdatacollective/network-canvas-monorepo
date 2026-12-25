'use client';

import { Eye, Lock, PencilLine, RotateCcw, X } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { sourceMessages } from '~/app/dashboard/protocols/[lineageId]/_shell/useSourceName';

import type { FrescoPreviewPayload } from './frescoPreviewPayload';

const messages = defineMessages({
  title: {
    id: 'fresco.PreviewHeader.title',
    defaultMessage: 'Preview',
    description:
      'Heading of the window in which a researcher tries out a protocol. A noun.',
  },
  exampleData: {
    id: 'fresco.PreviewHeader.exampleData',
    defaultMessage:
      'This preview uses example data. Nothing that you enter here is saved.',
    description:
      'Note at the top of the preview of a protocol. The answers of the interview are filled in with example data.',
  },
  notSaved: {
    id: 'fresco.PreviewHeader.notSaved',
    defaultMessage: 'Nothing that you enter here is saved.',
    description:
      'Note at the top of the preview of a protocol, when no example data is filled in.',
  },
  restart: {
    id: 'fresco.PreviewHeader.restart',
    defaultMessage: 'Start again',
    description:
      'Button at the top of the preview of a protocol. It starts the preview from the beginning.',
  },
  close: {
    id: 'fresco.PreviewHeader.close',
    defaultMessage: 'Close preview',
    description:
      'Button at the top of the preview of a protocol. It closes the window.',
  },
});

type PreviewHeaderProps = Readonly<{
  launch: FrescoPreviewPayload;
  onRestart: () => void;
}>;

/** Says what is previewed, so that a preview is never taken for an interview. */
export default function PreviewHeader({
  launch,
  onRestart,
}: PreviewHeaderProps) {
  const intl = useAppIntl();
  const isDraft = launch.source === 'draft';
  const hasExampleData =
    launch.useSyntheticData ||
    (launch.earlierStageData && launch.startStage > 0);

  return (
    <header
      className={cx(
        'bg-surface text-text tablet-portrait:px-6 z-10 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b-2 px-4 py-3',
        isDraft ? 'border-warning border-dashed' : 'border-outline',
      )}
    >
      <Heading
        level="h1"
        margin="none"
        className="flex items-center gap-2.5 text-lg font-extrabold"
      >
        <Eye aria-hidden className="text-primary size-5 shrink-0" />
        {intl.formatMessage(messages.title)}
      </Heading>
      <Badge
        tone={isDraft ? 'warning' : 'neutral'}
        appearance="outline"
        className={isDraft ? 'border-dashed' : undefined}
        icon={
          isDraft ? (
            <PencilLine aria-hidden className="size-3.5 shrink-0" />
          ) : (
            <Lock aria-hidden className="size-3.5 shrink-0" />
          )
        }
      >
        {intl.formatMessage(sourceMessages[isDraft ? 'draft' : 'version'], {
          version: launch.version,
        })}
      </Badge>
      <div className="min-w-0 flex-1 basis-64 text-sm">
        <p dir="auto" className="text-match-parent font-bold wrap-anywhere">
          {launch.protocol.name}
        </p>
        <p>
          {intl.formatMessage(
            hasExampleData ? messages.exampleData : messages.notSaved,
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={<RotateCcw />} onClick={onRestart}>
          {intl.formatMessage(messages.restart)}
        </Button>
        <Button size="sm" icon={<X />} onClick={() => window.close()}>
          {intl.formatMessage(messages.close)}
        </Button>
      </div>
    </header>
  );
}
