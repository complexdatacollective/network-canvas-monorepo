import { useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';

import type { RowValues } from '../../../form/rowDialog.tsx';
import type { AttributeSubject } from '../../../protocol-context.ts';
import SortRulesSection from '../../../sections/prompts/SortRulesSection.tsx';
import { censusMessages } from '../../dyad-census/sections/censusMessages.ts';
import { binMessages } from './binMessages.ts';

export type BinSortOrdersProps = Readonly<{
  subject: AttributeSubject | undefined;
  /** The prompt as the dialog opened on it, for the rules each group holds. */
  item: RowValues;
  /**
   * Until the attribute is chosen there are no bins, so there is nothing for
   * either order to be an order OF.
   */
  disabled: boolean;
}>;

/**
 * The two orders a bin prompt holds: the people still to be sorted, and the
 * people already dropped into a bin.
 *
 * Shared by the two bins because both draw bins and both order them the same
 * way, and living here because the Ordinal Bin lands first.
 *
 * Both sort by the STAGE subject's attributes. A sort rule READS an attribute
 * rather than writing it, so it sits outside the writer-exclusivity rule
 * entirely — every attribute of the type is offered, including ones a form
 * elsewhere collects and the one this prompt's bins are.
 */
export default function BinSortOrders({
  subject,
  item,
  disabled,
}: BinSortOrdersProps) {
  const intl = useAppIntl();
  const nodeTypes = useMemo(
    () => (subject?.entity === 'node' ? [subject.type] : []),
    [subject],
  );

  return (
    <>
      <SortRulesSection
        name="bucketSortOrder"
        title={intl.formatMessage(binMessages.bucketOrderTitle)}
        description={intl.formatMessage(binMessages.bucketOrderDescription)}
        label={intl.formatMessage(binMessages.bucketOrderLabel)}
        hint={intl.formatMessage(censusMessages.sortRulesAddedHint)}
        addButtonLabel={intl.formatMessage(binMessages.bucketOrderAddLabel)}
        emptyStateMessage={intl.formatMessage(
          binMessages.bucketOrderEmptyState,
        )}
        nodeTypes={nodeTypes}
        typed={false}
        disabled={disabled}
        committedRules={item.bucketSortOrder}
      />
      <SortRulesSection
        name="binSortOrder"
        title={intl.formatMessage(binMessages.binOrderTitle)}
        description={intl.formatMessage(binMessages.binOrderDescription)}
        label={intl.formatMessage(binMessages.binOrderLabel)}
        hint={intl.formatMessage(binMessages.sortRulesDroppedHint)}
        addButtonLabel={intl.formatMessage(binMessages.binOrderAddLabel)}
        emptyStateMessage={intl.formatMessage(binMessages.binOrderEmptyState)}
        nodeTypes={nodeTypes}
        typed={false}
        disabled={disabled}
        committedRules={item.binSortOrder}
      />
    </>
  );
}
