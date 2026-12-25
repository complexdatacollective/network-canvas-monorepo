'use client';

import {
  createElement,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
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
import { parseProtocolReviewSettings } from '@codaco/protocol-builder-core/review/settings';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import ReviewSparklesIcon from '@codaco/protocol-builder/review/ReviewSparklesIcon';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { useProtocol } from '../_shell/ProtocolContext';

const messages = defineMessages({
  title: {
    id: 'fresco.ExperimentalFeatures.title',
    defaultMessage: 'Experimental features',
    description:
      'Title of the section where a researcher turns on experimental features for a protocol.',
  },
  description: {
    id: 'fresco.ExperimentalFeatures.description',
    defaultMessage:
      'These are features that we are still evaluating and that we don’t think are ready for everyday use yet. They may change or be removed at short notice. If you use one of these experimental features, please give us feedback on the <forum>community forum</forum>.',
    description:
      'Introduction of the section with experimental features. The tag makes a link to the Network Canvas community forum; keep the tag around the words that name the forum.',
  },
  notice: {
    id: 'fresco.ExperimentalFeatures.notice',
    defaultMessage:
      'The implementation of an experimental feature may change between versions of Architect, Interviewer, or Fresco, and is not subject to <versioning>protocol schema versioning</versioning>.',
    description:
      'Information notice in the section with experimental features. The tag makes a link to the documentation about protocol schema versions; keep the tag around those words.',
  },
  reviewTitle: {
    id: 'fresco.ExperimentalFeatures.reviewTitle',
    defaultMessage: 'Automated Protocol Review',
    description:
      'Name of an experimental feature: its heading, and the accessible name of the switch that turns it on or off.',
  },
  reviewDescription: {
    id: 'fresco.ExperimentalFeatures.reviewDescription',
    defaultMessage:
      'Provides automatically generated review feedback for your protocol, using an LLM. Looks for problems with structure, wording, and burden, and suggests fixes that you can choose to apply. Requires an internet connection.',
    description:
      'Description of the Automated Protocol Review experimental feature. "LLM" means a large language model, an AI text generator.',
  },
  noOthers: {
    id: 'fresco.ExperimentalFeatures.noOthers',
    defaultMessage: 'There are no other experimental features at the moment.',
    description:
      'Closing line of the section with experimental features, because there is only one.',
  },
  turnOffTitle: {
    id: 'fresco.ExperimentalFeatures.turnOffTitle',
    defaultMessage: 'Turn off Automated Protocol Review?',
    description:
      'Title of the question asked when a researcher turns off Automated Protocol Review while study details are saved in the protocol.',
  },
  turnOffDescription: {
    id: 'fresco.ExperimentalFeatures.turnOffDescription',
    defaultMessage:
      'The study details saved in this protocol for Automated Protocol Review will be removed.',
    description:
      'Explanation in the question asked when a researcher turns off Automated Protocol Review. The study details are the research questions, population and other facts about the study that they gave the review.',
  },
  turnOffConfirm: {
    id: 'fresco.ExperimentalFeatures.turnOffConfirm',
    defaultMessage: 'Turn off and remove details',
    description:
      'Button that turns off Automated Protocol Review and removes the study details saved in the protocol.',
  },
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

const renderForum = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.communityForum}>{chunks}</ExternalLink>
);

const renderVersioning = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.protocolSchema}>{chunks}</ExternalLink>
);

// Any study details at all, finished or not, are lost when it is turned off.
const hasStudyDetails = ({ experiments }: CurrentProtocol) => {
  const { studyDetails } = parseProtocolReviewSettings(
    experiments?.protocolReview,
  );
  return (
    studyDetails.researchQuestions.length > 0 ||
    studyDetails.population !== '' ||
    studyDetails.administration !== null ||
    studyDetails.synopsis !== ''
  );
};

export default function ExperimentalFeatures({
  id,
  protocol,
}: Readonly<{ id: string; protocol: CurrentProtocol }>) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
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

  const change = (checked: boolean) => {
    if (checked || !hasStudyDetails(protocol)) {
      void save(checked);
      return;
    }
    void confirm({
      title: createElement(AppMessage, { message: messages.turnOffTitle }),
      description: createElement(AppMessage, {
        message: messages.turnOffDescription,
      }),
      confirmLabel: createElement(AppMessage, {
        message: messages.turnOffConfirm,
      }),
      cancelLabel: createElement(AppMessage, {
        message: commonMessages.cancel,
      }),
      intent: 'warning',
      onConfirm: () => save(false),
    });
  };

  return (
    <Section
      id={id}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, {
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
            {intl.formatMessage(messages.reviewTitle)}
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
            {intl.formatMessage(messages.reviewDescription)}
          </Paragraph>
          {readOnly && (
            <span id={reasonId} hidden>
              {readOnlyReason}
            </span>
          )}
        </div>
        <Alert variant="info" className="my-0">
          <AlertDescription>
            {intl.formatMessage(messages.notice, {
              versioning: renderVersioning,
            })}
          </AlertDescription>
        </Alert>
        <Paragraph margin="none" emphasis="muted">
          {intl.formatMessage(messages.noOthers)}
        </Paragraph>
      </div>
    </Section>
  );
}
