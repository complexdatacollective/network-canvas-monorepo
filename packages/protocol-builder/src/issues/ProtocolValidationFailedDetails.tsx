import { ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode, useId, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type {
  ProtocolValidationIssue,
  RefusedContentProblem,
} from '@codaco/protocol-validation';
import { protocolFileErrorMessages } from '@codaco/protocol-validation/messages';
import { COMMUNITY_FORUM_URL } from '@codaco/shared-consts';

import CopyButton from '../display/CopyButton.tsx';
import ExternalLink from '../display/ExternalLink.tsx';
import { useLanguageName } from '../display/useLanguageName.ts';
import {
  type DescribedPlace,
  describeProtocolProblems,
} from './describeProtocolProblems.ts';

/** Why a protocol was refused, as the “Protocol Validation Failed” dialog explains it. */
export type ProtocolValidationFailure =
  /** Validation found problems in `protocol`, whose names describe them. */
  | Readonly<{
      reason: 'issues';
      protocol: unknown;
      issues: readonly ProtocolValidationIssue[];
    }>
  /** The upgrade from an older schema refused what the protocol contains. */
  | Readonly<{
      reason: 'refused-content';
      problems: readonly RefusedContentProblem[];
    }>
  /** The protocol has a schema version that its source should never have. */
  | Readonly<{ reason: 'schema-version'; found: number; expected: number }>
  /** The check itself failed, so whether the protocol is valid is not known. */
  | Readonly<{ reason: 'check-failed' }>;

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.protocolValidationFailed.title',
    defaultMessage: 'Protocol Validation Failed',
    description:
      'Title of the dialog shown when a protocol file cannot be opened because it is not valid, and when the latest change made the open protocol invalid.',
  },
  openingIssues: {
    id: 'protocolBuilder.protocolValidationFailed.openingIssues',
    defaultMessage:
      'This protocol cannot be opened, because it has the following problems:',
    description:
      'Introduces the list of problems in the dialog titled Protocol Validation Failed, when the researcher tried to open a protocol.',
  },
  openingSchemaVersion: {
    id: 'protocolBuilder.protocolValidationFailed.openingSchemaVersion',
    defaultMessage:
      'This protocol cannot be opened, because it uses schema version {found, number} and {appName} expected schema version {expected, number}.',
    description:
      'Shown in the dialog titled Protocol Validation Failed. A schema version is the version of the protocol file format, not of the app. appName is the name of the application, for example Architect.',
  },
  editingIssues: {
    id: 'protocolBuilder.protocolValidationFailed.editingIssues',
    defaultMessage:
      'The latest change made this protocol invalid. Revert to the last valid state to continue editing, or return to the start screen. The change caused the following problems:',
    description:
      'Introduces the list of problems in the dialog titled Protocol Validation Failed, when an edit made the open protocol invalid. The dialog has two buttons: one reverts the protocol to its last valid state, the other returns to the start screen.',
  },
  checkFailed: {
    id: 'protocolBuilder.protocolValidationFailed.checkFailed',
    defaultMessage:
      '{appName} could not check whether this protocol is still valid after the latest change. Revert to the last valid state to continue editing, or return to the start screen.',
    description:
      'Shown in the dialog titled Protocol Validation Failed, when the check of an edit did not finish. The dialog has two buttons: one reverts the protocol to its last valid state, the other returns to the start screen. appName is the name of the application, for example Architect.',
  },
  copyTechnicalDetails: {
    id: 'protocolBuilder.protocolValidationFailed.copyTechnicalDetails',
    defaultMessage: 'Copy technical details',
    description:
      'Button in the dialog titled Protocol Validation Failed that copies the technical description of the problems, which is always in English, to the clipboard.',
  },
  support: {
    id: 'protocolBuilder.protocolValidationFailed.support',
    defaultMessage:
      'If you need help, copy the technical details and post them on our <ExternalLink>community website</ExternalLink>.',
    description:
      'Small print in the dialog titled Protocol Validation Failed. The <ExternalLink> tag wraps the words that link to the Network Canvas community website. “Copy technical details” is a button in the same dialog.',
  },
});

export const protocolValidationFailedTitle = messages.title;

/** For the dialog's content: the list of problems shrinks to fit the window. */
export const protocolValidationFailedContentClass = 'flex flex-col';

const renderForumLink = (chunks: ReactNode[]) => (
  <ExternalLink href={COMMUNITY_FORUM_URL}>{chunks}</ExternalLink>
);

const ProblemList = ({
  places,
  namesInEnglish,
  copyButton,
}: {
  places: readonly DescribedPlace[];
  /** The names of the places are the validator's own, which are English. */
  namesInEnglish: boolean;
  copyButton: ReactNode;
}) => {
  const id = useId();
  return (
    <div className="bg-surface-1 text-surface-1-contrast publish-colors mb-4 flex min-h-32 flex-col rounded-sm">
      <ScrollArea
        aria-label="Problems found in the protocol"
        nameWhenScrollableOnly
        className="h-auto max-h-80 flex-initial"
        viewportClassName="rounded-t-sm px-5 py-4 [scrollbar-color:color-mix(in_oklab,currentColor_40%,transparent)_transparent]"
      >
        <ul className="m-0 flex list-none flex-col gap-5 p-0">
          {places.map((place, index) => (
            <li key={place.key} className="m-0 p-0">
              <Heading
                id={`${id}-${index}`}
                level="h3"
                margin="none"
                dir="auto"
                lang={namesInEnglish ? 'en' : undefined}
                className="text-match-parent text-lg"
              >
                {place.name}
              </Heading>
              <ul
                aria-labelledby={`${id}-${index}`}
                className="mt-2 mb-0 flex list-disc flex-col gap-2 ps-5"
              >
                {place.problems.map((problem) => (
                  <li key={problem.key} className="m-0 p-0">
                    {problem.steps.length > 0 && (
                      <span className="flex flex-wrap items-center gap-1 text-sm font-semibold">
                        {problem.steps.map((step, position) => (
                          <Fragment key={`${position}-${step}`}>
                            {position > 0 && (
                              <ChevronRight
                                aria-hidden="true"
                                className="size-3.5 shrink-0 rtl:-scale-x-100"
                              />
                            )}
                            <bdi>{step}</bdi>
                          </Fragment>
                        ))}
                      </span>
                    )}
                    <span
                      dir="auto"
                      lang={problem.inEnglish ? 'en' : undefined}
                      className="text-match-parent block"
                    >
                      {problem.sentence}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </ScrollArea>
      <div className="border-outline flex shrink-0 justify-end border-t px-2 py-1.5">
        {copyButton}
      </div>
    </div>
  );
};

/** The refused content's own places and sentences, which are English. */
const refusedPlaces = (
  problems: readonly RefusedContentProblem[],
): DescribedPlace[] => {
  const sentences = new Map<string, Set<string>>();
  for (const { place, message } of problems) {
    sentences.set(place, (sentences.get(place) ?? new Set()).add(message));
  }
  return [...sentences].map(([place, inPlace]) => ({
    key: place,
    name: place,
    problems: [...inPlace].map((sentence) => ({
      key: sentence,
      steps: [],
      sentence,
      inEnglish: true,
    })),
  }));
};

type ProtocolValidationFailedDetailsProps = {
  failure: ProtocolValidationFailure;
  /** What validation reported, in English, for the researcher to copy. */
  technicalDetails: string;
  /** What the researcher was doing: it decides what they can do next. */
  context: 'editing' | 'opening';
  /** The dialog is also shown while no protocol, and so no host, is open. */
  appName: string;
  onCopyError: (error: Error) => void;
};

/**
 * What the “Protocol Validation Failed” dialog says, whether an edit or a file
 * caused it: the problems in the researcher's own terms, and the technical
 * details to copy for support.
 */
export default function ProtocolValidationFailedDetails({
  failure,
  technicalDetails,
  context,
  appName,
  onCopyError,
}: ProtocolValidationFailedDetailsProps) {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const places = useMemo(() => {
    if (failure.reason === 'issues') {
      return describeProtocolProblems(
        failure.protocol,
        failure.issues,
        intl,
        languageName,
        appName,
      );
    }
    return failure.reason === 'refused-content'
      ? refusedPlaces(failure.problems)
      : [];
  }, [failure, intl, languageName, appName]);

  const explanation = (): string => {
    switch (failure.reason) {
      case 'issues':
        return intl.formatMessage(
          context === 'editing'
            ? messages.editingIssues
            : messages.openingIssues,
        );
      case 'refused-content':
        return intl.formatMessage(
          protocolFileErrorMessages.upgradeRefusedContent,
        );
      case 'schema-version':
        return intl.formatMessage(messages.openingSchemaVersion, {
          found: failure.found,
          expected: failure.expected,
          appName,
        });
      case 'check-failed':
        return intl.formatMessage(messages.checkFailed, { appName });
    }
    return '';
  };

  const copyLabel = intl.formatMessage(messages.copyTechnicalDetails);

  return (
    <>
      <Paragraph>{explanation()}</Paragraph>
      {places.length > 0 && (
        <ProblemList
          places={places}
          namesInEnglish={failure.reason === 'refused-content'}
          copyButton={
            <CopyButton
              size="sm"
              variant="text"
              value={technicalDetails}
              label={copyLabel}
              onCopyError={onCopyError}
            />
          }
        />
      )}
      <Paragraph intent="smallText">
        {intl.formatMessage(messages.support, {
          ExternalLink: renderForumLink,
        })}
      </Paragraph>
      {places.length === 0 && (
        <div>
          <CopyButton
            size="sm"
            value={technicalDetails}
            label={copyLabel}
            onCopyError={onCopyError}
          />
        </div>
      )}
    </>
  );
}
