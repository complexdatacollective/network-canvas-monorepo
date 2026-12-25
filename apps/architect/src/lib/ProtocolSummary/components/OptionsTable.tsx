import { useAppIntl } from '@codaco/app-i18n/react';
import type { Variable } from '@codaco/protocol-validation';
import { summaryMessages } from '~/lib/ProtocolSummary/summaryMessages';

import { SummaryValue } from './helpers';
import MiniTable from './MiniTable';
import { SummaryMarkdown } from './SummaryText';

type OptionsTableProps = Readonly<{
  options: Extract<Variable, { options?: unknown }>['options'];
  className: string;
}>;

/**
 * The options of an attribute, or of a dynamic attribute of type Categorical:
 * the value and the label of each. Nothing where there are none.
 */
const OptionsTable = ({ options, className }: OptionsTableProps) => {
  const intl = useAppIntl();
  if (options === undefined || options.length === 0) return null;
  return (
    <MiniTable
      className={className}
      rows={[
        [
          intl.formatMessage(summaryMessages.value),
          intl.formatMessage(summaryMessages.label),
        ],
        ...options.map(({ value, label }) => [
          <SummaryValue key="value" value={value} />,
          <SummaryMarkdown key="label" value={label} />,
        ]),
      ]}
    />
  );
};

export default OptionsTable;
