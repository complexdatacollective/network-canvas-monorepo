import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useDefaultLanguageTextAlertShown } from './DefaultLanguageTextAlert.tsx';
import { useLabelCollisionsAlertShown } from './LabelCollisionsAlert.tsx';
import { useLanguageChooserAlertShown } from './LanguageChooserAlert.tsx';
import { useLocalizationAlertShown } from './LocalizationAlert.tsx';
import { useTestingMapboxTokenAlertShown } from './TestingMapboxTokenAlert.tsx';
import { useUnreachableLayoutsAlertShown } from './UnreachableLayoutsAlert.tsx';
import { useUnusedAssetsIssueShown } from './UnusedAssetsIssue.tsx';
import { useVariableRoleConflictsAlertShown } from './VariableRoleConflictsAlert.tsx';

const messages = defineMessages({
  issues: {
    id: 'protocolBuilder.issues.issueCount',
    defaultMessage: '{issueCount, plural, one {# issue} other {# issues}}',
    description:
      'Label of the button at the end of the toolbar that opens a list of issues, and heading of that list. The list contains the problems that must be fixed in the open stage and the notes about the protocol as a whole. issueCount is how many items the list contains.',
  },
});

/** The words for `issueCount` issues, for the panel and the button that opens it. */
export const useIssuesLabel = (issueCount: number): string =>
  useAppIntl().formatMessage(messages.issues, { issueCount });

/**
 * How many notes about the protocol as a whole are showing. They are listed
 * under Issues, with the open stage's own problems.
 */
export const useProtocolIssues = (): Readonly<{ count: number }> => {
  const shown = [
    useDefaultLanguageTextAlertShown(),
    useLabelCollisionsAlertShown(),
    useTestingMapboxTokenAlertShown(),
    useVariableRoleConflictsAlertShown(),
    useUnreachableLayoutsAlertShown(),
    useUnusedAssetsIssueShown(),
    useLocalizationAlertShown(),
    useLanguageChooserAlertShown(),
  ];
  return { count: shown.filter(Boolean).length };
};
