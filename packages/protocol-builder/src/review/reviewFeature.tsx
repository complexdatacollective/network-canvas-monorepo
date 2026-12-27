import { createElement, type ReactNode } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { parseProtocolReviewSettings } from '@codaco/protocol-builder-core/review/settings';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { documentationLinks } from '../display/documentationLinks.ts';
import ExternalLink from '../display/ExternalLink.tsx';

export const reviewFeatureMessages = defineMessages({
  title: {
    id: 'protocolBuilder.review.reviewFeature.title',
    defaultMessage: 'Experimental features',
    description:
      'Title of the page where a researcher turns on experimental features for their protocol.',
  },
  description: {
    id: 'protocolBuilder.review.reviewFeature.description',
    defaultMessage:
      'These are features that we are still evaluating and that we don’t think are ready for everyday use yet. They may change or be removed at short notice. If you use one of these experimental features, please give us feedback on the <forum>community forum</forum>.',
    description:
      'Introduction under the title of the experimental features page. The tag around "community forum" makes it a link to the Network Canvas community forum; keep the tag around the words that name the forum.',
  },
  notice: {
    id: 'protocolBuilder.review.reviewFeature.notice',
    defaultMessage:
      'The implementation of an experimental feature may change between versions of Architect, Interviewer, or Fresco, and is not subject to <versioning>protocol schema versioning</versioning>.',
    description:
      'Information notice on the experimental features page. The tag around "protocol schema versioning" makes it a link to the documentation about protocol schema versions; keep the tag around those words.',
  },
  reviewTitle: {
    id: 'protocolBuilder.review.reviewFeature.reviewTitle',
    defaultMessage: 'Automated Protocol Review',
    description:
      'Name of an experimental feature, shown as the heading of its card on the experimental features page and as the accessible name of the switch that turns it on or off.',
  },
  reviewDescription: {
    id: 'protocolBuilder.review.reviewFeature.reviewDescription',
    defaultMessage:
      'Provides automatically generated review feedback for your protocol, using an LLM. Looks for problems with structure, wording, and burden, and suggests fixes that you can choose to apply. Requires an internet connection.',
    description:
      'Description of the Automated Protocol Review experimental feature, under its heading on the experimental features page. "LLM" means a large language model, an AI text generator.',
  },
  noOthers: {
    id: 'protocolBuilder.review.reviewFeature.noOthers',
    defaultMessage: 'There are no other experimental features at the moment.',
    description:
      'Closing line at the bottom of the experimental features page, shown because the Automated Protocol Review card is the only experimental feature.',
  },
  turnOffTitle: {
    id: 'protocolBuilder.review.reviewFeature.turnOffTitle',
    defaultMessage: 'Turn off Automated Protocol Review?',
    description:
      'Title of the confirmation dialog shown when a researcher turns off Automated Protocol Review while study details are saved in their protocol.',
  },
  turnOffDescription: {
    id: 'protocolBuilder.review.reviewFeature.turnOffDescription',
    defaultMessage:
      'The study details saved in this protocol for Automated Protocol Review will be removed.',
    description:
      'Explanation in the confirmation dialog shown when a researcher turns off Automated Protocol Review. The study details are the research questions, population and other facts about the study that they gave the review.',
  },
  turnOffConfirm: {
    id: 'protocolBuilder.review.reviewFeature.turnOffConfirm',
    defaultMessage: 'Turn off and remove details',
    description:
      'Label of the button that confirms turning off Automated Protocol Review and removing the study details saved in the protocol.',
  },
});

export const renderForum = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.communityForum}>{chunks}</ExternalLink>
);

export const renderVersioning = (chunks: ReactNode[]) => (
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

/**
 * Turns the review of `protocol` on or off with `save`. The researcher is asked
 * first when that removes study details, and `save` can run much later then.
 */
export const useReviewFeatureSwitch = (
  protocol: CurrentProtocol,
  save: (enabled: boolean) => void | Promise<void>,
) => {
  const { confirm } = useDialog();
  return (enabled: boolean) => {
    if (enabled || !hasStudyDetails(protocol)) {
      void save(enabled);
      return;
    }
    void confirm({
      title: createElement(AppMessage, {
        message: reviewFeatureMessages.turnOffTitle,
      }),
      description: createElement(AppMessage, {
        message: reviewFeatureMessages.turnOffDescription,
      }),
      confirmLabel: createElement(AppMessage, {
        message: reviewFeatureMessages.turnOffConfirm,
      }),
      cancelLabel: createElement(AppMessage, {
        message: commonMessages.cancel,
      }),
      intent: 'warning',
      onConfirm: () => save(false),
    });
  };
};
