import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import ArrayField, {
  type ArrayFieldProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { isRuleSetJoin, type RuleSetJoin } from './ruleSet.ts';

const JOIN_WORDS = defineMessages({
  AND: {
    id: 'protocolBuilder.joinedList.all',
    defaultMessage: 'all',
    description:
      'Choice in a small menu that is part of a sentence above a list of rules, such as “Show this stage if all of these are true:”. Every rule must match. The menu takes the place of {choice} in that sentence.',
  },
  OR: {
    id: 'protocolBuilder.joinedList.any',
    defaultMessage: 'any',
    description:
      'Choice in a small menu that is part of a sentence above a list of rules, such as “Show this stage if any of these is true:”. It is enough that one rule matches. The menu takes the place of {choice} in that sentence.',
  },
}) satisfies Record<RuleSetJoin, MessageDescriptor>;

const messages = defineMessages({
  chooseJoin: {
    id: 'protocolBuilder.joinedList.choose',
    defaultMessage: 'all or any',
    description:
      'Shown in a small menu that is part of a sentence above a list of rules, such as “Show this stage if all or any of these are true:”, while the researcher has not yet chosen “all” or “any”.',
  },
});

/**
 * What a screen reader calls the list. English, as all text that only a screen
 * reader reads.
 */
const listName = (join: RuleSetJoin | undefined) => {
  if (join === 'AND') return 'All of these rules must match';
  if (join === 'OR') return 'Any of these rules can match';
  return 'You have not chosen how these rules are combined';
};

type JoinedListProps<T extends Record<string, unknown>> = Omit<
  ArrayFieldProps<T>,
  'density' | 'plainRows' | 'aria-label'
> &
  Readonly<{
    /** How the items combine; `undefined` where that is not chosen. */
    join: RuleSetJoin | undefined;
    onJoinChange: (join: RuleSetJoin) => void;
    /**
     * The sentence that introduces the items, with the menu that says how they
     * combine as one of its words.
     */
    sentence: (choice: ReactNode) => ReactNode;
    /** Drawn after the items and the button that adds one, beside the line. */
    children?: ReactNode;
  }>;

/**
 * A list whose items combine: all of them must match, or any of them can.
 *
 * It is written out as an outline. A sentence says how the items combine, and
 * the word for it in that sentence is the menu that changes it. The items
 * follow the sentence as lines of text, beside a line that is solid where all
 * of them must match and dotted where any of them can. One item combines with
 * nothing, so it has no sentence and no line.
 *
 * It takes any item, and knows neither what an item is nor where the list
 * itself is. An item can therefore be another `JoinedList`, with a sentence of
 * its own, to any depth: it is then a line of the outline with lines under it.
 */
export default function JoinedList<T extends Record<string, unknown>>({
  join,
  onJoinChange,
  sentence,
  children,
  ...list
}: JoinedListProps<T>) {
  const intl = useAppIntl();
  const { value = [], disabled, readOnly } = list;
  const isOne = value.length < 2;
  return (
    <div className="w-full min-w-0">
      {!isOne && (
        <p className="font-heading mb-2 leading-10 font-bold">
          {sentence(
            <span key="choice" className="inline-block align-middle">
              <SelectField
                aria-label="Rule matching"
                size="sm"
                className="w-auto"
                placeholder={intl.formatMessage(messages.chooseJoin)}
                options={(['AND', 'OR'] as const).map((option) => ({
                  value: option,
                  label: intl.formatMessage(JOIN_WORDS[option]),
                }))}
                value={join}
                onChange={(next) => {
                  if (isRuleSetJoin(next)) onJoinChange(next);
                }}
                disabled={disabled}
                readOnly={readOnly}
              />
            </span>,
          )}
        </p>
      )}
      <div
        data-rule-join={isOne ? undefined : join}
        className={cx(
          !isOne && 'ms-2 border-s-3 ps-3',
          !isOne && join === undefined && 'border-outline',
          !isOne && join === 'AND' && 'border-accent',
          !isOne && join === 'OR' && 'border-primary-ink border-dotted',
        )}
      >
        <ArrayField<T>
          {...list}
          density="compact"
          plainRows
          aria-label={isOne ? undefined : listName(join)}
        />
        {children}
      </div>
    </div>
  );
}
