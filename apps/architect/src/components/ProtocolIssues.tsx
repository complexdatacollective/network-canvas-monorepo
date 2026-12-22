import {
  UnusedAssetsIssue,
  useUnusedAssetsIssueShown,
} from './AssetBrowser/UnusedAssetsAlert';
import DefaultLanguageTextAlert, {
  useDefaultLanguageTextAlertShown,
} from './DefaultLanguageTextAlert';
import LabelCollisionsAlert, {
  useLabelCollisionsAlertShown,
} from './LabelCollisionsAlert';
import LanguageChooserAlert, {
  useLanguageChooserAlertShown,
} from './Localization/LanguageChooserAlert';
import LocalizationAlert, {
  useLocalizationAlertShown,
} from './Localization/LocalizationAlert';
import TestingMapboxTokenAlert, {
  useTestingMapboxTokenAlertShown,
} from './TestingMapboxTokenAlert';
import UnreachableLayoutsAlert, {
  useUnreachableLayoutsAlertShown,
} from './UnreachableLayoutsAlert';
import VariableRoleConflictsAlert, {
  useVariableRoleConflictsAlertShown,
} from './VariableRoleConflictsAlert';

/**
 * How many notes about the protocol as a whole are showing. They are listed
 * under Issues in the toolbar, with the open stage's own problems.
 */
export const useProtocolIssueCount = () => {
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
  return shown.filter(Boolean).length;
};

/**
 * The notes about the protocol as a whole. Each renders nothing while it does
 * not apply. They stack in one block-level column, so their margins collapse
 * to the Alert's own gap between neighbours.
 */
export const ProtocolIssueList = () => (
  <div className="min-h-0 overflow-y-auto p-4">
    <DefaultLanguageTextAlert />
    <LabelCollisionsAlert />
    <TestingMapboxTokenAlert />
    <VariableRoleConflictsAlert />
    <UnreachableLayoutsAlert />
    <UnusedAssetsIssue />
    <LocalizationAlert />
    <LanguageChooserAlert />
  </div>
);
