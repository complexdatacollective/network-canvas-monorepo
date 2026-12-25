import DefaultLanguageTextAlert from './DefaultLanguageTextAlert.tsx';
import LabelCollisionsAlert from './LabelCollisionsAlert.tsx';
import LanguageChooserAlert from './LanguageChooserAlert.tsx';
import LocalizationAlert from './LocalizationAlert.tsx';
import type { IssueNoteProps } from './PlaceLink.tsx';
import TestingMapboxTokenAlert from './TestingMapboxTokenAlert.tsx';
import UnreachableLayoutsAlert from './UnreachableLayoutsAlert.tsx';
import UnusedAssetsIssue from './UnusedAssetsIssue.tsx';
import VariableRoleConflictsAlert from './VariableRoleConflictsAlert.tsx';

/**
 * The notes about the protocol as a whole. Each renders nothing while it does
 * not apply. They stack in one block-level column, so their margins collapse
 * to the Alert's own gap between neighbours.
 */
export default function ProtocolIssueList({ onNavigate }: IssueNoteProps) {
  return (
    <div className="min-h-0 overflow-y-auto p-4">
      <DefaultLanguageTextAlert onNavigate={onNavigate} />
      <LabelCollisionsAlert onNavigate={onNavigate} />
      <TestingMapboxTokenAlert />
      <VariableRoleConflictsAlert />
      <UnreachableLayoutsAlert />
      <UnusedAssetsIssue onNavigate={onNavigate} />
      <LocalizationAlert onNavigate={onNavigate} />
      <LanguageChooserAlert />
    </div>
  );
}
