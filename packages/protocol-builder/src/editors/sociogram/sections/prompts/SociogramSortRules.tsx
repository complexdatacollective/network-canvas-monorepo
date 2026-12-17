import { useAppIntl } from '@codaco/app-i18n/react';

import type { RowEditorProps } from '../../../../form/rowDialog.tsx';
import SortRulesSection from '../../../../sections/prompts/SortRulesSection.tsx';
import { useStageNodeTypes } from '../../../../sections/useStageSubject.ts';
import { sociogramPromptMessages as messages } from './sociogramPromptMessages.ts';

/**
 * The rules that order the nodes that the participant has not placed yet, in
 * one list across every node type that the stage shows.
 */
export default function SociogramSortRules({
  item,
}: Readonly<{ item: RowEditorProps['item'] }>) {
  const intl = useAppIntl();
  const nodeTypes = useStageNodeTypes();

  return (
    <SortRulesSection
      name="sortOrder"
      title={intl.formatMessage(messages.promptSortTitle)}
      description={intl.formatMessage(messages.promptSortDescription)}
      label={intl.formatMessage(messages.promptSortLabel)}
      addButtonLabel={intl.formatMessage(messages.promptSortAddLabel)}
      emptyStateMessage={intl.formatMessage(messages.promptSortEmptyState)}
      nodeTypes={nodeTypes}
      typed
      committedRules={item.sortOrder}
    />
  );
}
