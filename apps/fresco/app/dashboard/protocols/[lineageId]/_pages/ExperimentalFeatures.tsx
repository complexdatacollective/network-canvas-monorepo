'use client';

import { createElement, useId, useLayoutEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import Section from '@codaco/fresco-ui/Section';
import { useToast } from '@codaco/fresco-ui/Toast';
import Toggle from '@codaco/fresco-ui/Toggle';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  renderForum,
  renderVersioning,
  reviewFeatureMessages,
  useReviewFeatureSwitch,
} from '@codaco/protocol-builder/review/reviewFeature';
import ReviewSparklesIcon from '@codaco/protocol-builder/review/ReviewSparklesIcon';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { useProtocol } from '../_shell/ProtocolContext';

const messages = defineMessages({
  notChanged: {
    id: 'fresco.ExperimentalFeatures.notChanged',
    defaultMessage: 'The setting was not changed',
    description:
      'Title of the message shown when an experimental feature could not be turned on or off.',
  },
  notSaved: {
    id: 'fresco.ExperimentalFeatures.notSaved',
    defaultMessage: 'The change could not be saved. Try again.',
    description:
      'Explains why an experimental feature could not be turned on or off.',
  },
});

export default function ExperimentalFeatures({
  id,
  protocol,
}: Readonly<{ id: string; protocol: CurrentProtocol }>) {
  const intl = useAppIntl();
  const { add: addToast } = useToast();
  const { edit } = useEditorHost();
  const { readOnly, readOnlyReason } = useProtocol();
  const headingId = useId();
  const reasonId = useId();

  // Another person can start to edit while the question is open.
  const latest = useRef({ edit, readOnly });
  useLayoutEffect(() => {
    latest.current = { edit, readOnly };
  });

  const save = async (checked: boolean) => {
    if (latest.current.readOnly) return;
    const outcome = await latest.current.edit({
      type: checked ? 'enableProtocolReview' : 'disableProtocolReview',
    });
    if (outcome.status === 'saved' || outcome.status === 'unchanged') return;
    addToast({
      title: intl.formatMessage(messages.notChanged),
      description: intl.formatMessage(messages.notSaved),
      variant: 'destructive',
    });
  };

  const change = useReviewFeatureSwitch(protocol, save);

  return (
    <Section
      id={id}
      title={intl.formatMessage(reviewFeatureMessages.title)}
      description={intl.formatMessage(reviewFeatureMessages.description, {
        forum: renderForum,
      })}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2">
          <ReviewSparklesIcon className="size-7" aria-hidden="true" />
          <Heading
            level="h4"
            render={createElement('h3')}
            id={headingId}
            margin="none"
          >
            {intl.formatMessage(reviewFeatureMessages.reviewTitle)}
          </Heading>
          <Tooltip disabled={!readOnly}>
            <TooltipTrigger
              render={
                <Toggle
                  size="md"
                  aria-labelledby={headingId}
                  aria-describedby={readOnly ? reasonId : undefined}
                  readOnly={readOnly}
                  checked={protocol.experiments?.protocolReview !== undefined}
                  onCheckedChange={change}
                />
              }
            />
            <TooltipContent>{readOnlyReason}</TooltipContent>
          </Tooltip>
          <Paragraph
            margin="none"
            className="tablet-portrait:col-span-1 tablet-portrait:col-start-2 col-span-full"
          >
            {intl.formatMessage(reviewFeatureMessages.reviewDescription)}
          </Paragraph>
          {readOnly && (
            <span id={reasonId} hidden>
              {readOnlyReason}
            </span>
          )}
        </div>
        <Alert variant="info" className="my-0">
          <AlertDescription>
            {intl.formatMessage(reviewFeatureMessages.notice, {
              versioning: renderVersioning,
            })}
          </AlertDescription>
        </Alert>
        <Paragraph margin="none" emphasis="muted">
          {intl.formatMessage(reviewFeatureMessages.noOthers)}
        </Paragraph>
      </div>
    </Section>
  );
}
