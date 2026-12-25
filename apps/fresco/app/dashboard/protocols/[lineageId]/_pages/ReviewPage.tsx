'use client';

import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

import ReviewControl from '../_review/ReviewControl';
import { useReviewSession } from '../_review/useReviewSession';
import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import OlderSchemaNotice from './OlderSchemaNotice';
import { usePageLeaveCheck } from './usePageLeaveCheck';

const messages = defineMessages({
  title: {
    id: 'fresco.ReviewPage.title',
    defaultMessage: 'Protocol review',
    description:
      'Title of the page where a language model of the researcher reviews a protocol.',
  },
  description: {
    id: 'fresco.ReviewPage.description',
    defaultMessage:
      'Your own model reads the protocol, lists the problems that it finds and suggests a fix for each one.',
    description:
      'Introduction below the title of the page where a language model of the researcher reviews a protocol. “Your own model” is a model that the researcher runs or that their institution provides.',
  },
  connection: {
    id: 'fresco.ReviewPage.connection',
    defaultMessage:
      'Your browser sends the protocol and the study details directly to the server of your model. The server must accept requests from the address of this Fresco, which is <address>{origin}</address>.',
    description:
      'Explains, on the page where a language model of the researcher reviews a protocol, how the server of the model must be set up. origin is the web address of this installation of Fresco, such as https://fresco.example.org.',
  },
  settings: {
    id: 'fresco.ReviewPage.settings',
    defaultMessage:
      'The settings of your model, with its API key, and the review are stored only in this browser.',
    description:
      'Explains, on the page where a language model of the researcher reviews a protocol, where the settings and the review are kept. An API key is a credential.',
  },
  turnedOff: {
    id: 'fresco.ReviewPage.turnedOff',
    defaultMessage:
      'Automated Protocol Review is turned off for this protocol. It is one of the <link>experimental features</link> of the protocol.',
    description:
      'Shown instead of the button that starts a review when the review is turned off for the protocol. The words in the link lead to the setting that turns it on. “Automated Protocol Review” is the name of the setting.',
  },
  back: {
    id: 'fresco.ReviewPage.back',
    defaultMessage: 'Back to the summary',
    description:
      'Link from the page where a protocol is reviewed to the Summary page of the protocol.',
  },
});

const LINK = 'focusable text-link rounded-xs underline underline-offset-2';

const renderAddress = (chunks: ReactNode[]) => (
  <code dir="ltr" className="wrap-anywhere">
    {chunks}
  </code>
);

function ExperimentsLink({ children }: Readonly<{ children: ReactNode }>) {
  const { summary, source } = useProtocol();
  return (
    <GuardedLink
      href={protocolPath(summary.lineageId, source, {
        page: 'details',
        part: 'experiments',
      })}
      className={LINK}
    >
      {children}
    </GuardedLink>
  );
}

const renderExperimentsLink = (chunks: ReactNode[]) => (
  <ExperimentsLink>{chunks}</ExperimentsLink>
);

export default function ReviewPage() {
  const { protocol } = useProtocol();
  usePageLeaveCheck();
  return protocol === null ? (
    <OlderSchemaNotice />
  ) : (
    <Review isTurnedOn={protocol.experiments?.protocolReview !== undefined} />
  );
}

function Review({ isTurnedOn }: Readonly<{ isTurnedOn: boolean }>) {
  const intl = useAppIntl();
  const { summary, source } = useProtocol();
  const session = useReviewSession();

  return (
    <ProtocolMain>
      <PageHeader
        className="max-w-5xl"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.description)}
        actions={
          isTurnedOn && session !== null && <ReviewControl session={session} />
        }
      />
      <div className="mt-10 max-w-3xl">
        {isTurnedOn ? (
          <>
            <Paragraph>
              {intl.formatMessage(messages.connection, {
                origin: window.location.origin,
                address: renderAddress,
              })}
            </Paragraph>
            <Paragraph>{intl.formatMessage(messages.settings)}</Paragraph>
          </>
        ) : (
          <Paragraph>
            {intl.formatMessage(messages.turnedOff, {
              link: renderExperimentsLink,
            })}
          </Paragraph>
        )}
        <GuardedLink
          href={protocolPath(summary.lineageId, source, { page: 'summary' })}
          className={LINK}
        >
          {intl.formatMessage(messages.back)}
        </GuardedLink>
      </div>
    </ProtocolMain>
  );
}
