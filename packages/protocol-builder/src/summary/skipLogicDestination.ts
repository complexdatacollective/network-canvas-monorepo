import type { ReactNode } from 'react';

import {
  createAppIntl,
  defineMessages,
  type IntlShape,
} from '@codaco/app-i18n/messages';
const defaultIntl = createAppIntl({ locale: 'en' });

import type { SkipLogicDestination } from '@codaco/protocol-validation';
const localeMessages = defineMessages({
  next: {
    id: 'protocolBuilder.skipDestination.next',
    defaultMessage: 'Next available stage',
    description:
      'Display of a skip-logic destination, preserving the authored stage label.',
  },
  finish: {
    id: 'protocolBuilder.skipDestination.finish',
    defaultMessage: 'End interview',
    description:
      'Display of a skip-logic destination, preserving the authored stage label.',
  },
  unknown: {
    id: 'protocolBuilder.skipDestination.unknown',
    defaultMessage: 'Unknown stage',
    description:
      'Display of a skip-logic destination, preserving the authored stage label.',
  },
  stage: {
    id: 'protocolBuilder.skipDestination.stage',
    defaultMessage: 'Stage {position, number} — {label}',
    description:
      'Display of a skip-logic destination, preserving the authored stage label.',
  },
  untitled: {
    id: 'protocolBuilder.skipDestination.untitled',
    defaultMessage: 'Untitled stage',
    description:
      'Display of a skip-logic destination, preserving the authored stage label.',
  },
});

type StageReference = {
  id: string;
  label: ReactNode;
};

export const getSkipLogicDestinationLabel = (
  stages: StageReference[],
  destination?: SkipLogicDestination,
  intl: IntlShape = defaultIntl,
  stageNumbers = true,
) => {
  if (!destination) {
    return intl.formatMessage(localeMessages.next);
  }

  if (destination.type === 'finish') {
    return intl.formatMessage(localeMessages.finish);
  }

  const targetIndex = stages.findIndex(
    (stage) => stage.id === destination.stageId,
  );
  const target = stages[targetIndex];

  if (!target) {
    return intl.formatMessage(localeMessages.unknown);
  }

  const label = target.label || intl.formatMessage(localeMessages.untitled);
  return stageNumbers
    ? intl.formatMessage(localeMessages.stage, {
        position: targetIndex + 1,
        label,
      })
    : label;
};
