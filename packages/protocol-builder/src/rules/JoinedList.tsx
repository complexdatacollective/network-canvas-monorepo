import { defineMessages } from '@codaco/app-i18n/messages';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import ArrayField, {
  type ArrayFieldProps,
} from '@codaco/fresco-ui/form/fields/ArrayField/ArrayField';
import { useSurfaceSeries } from '@codaco/fresco-ui/layout/Surface';
import SegmentedSwitcherField from '@codaco/fresco-ui/SegmentedSwitcherField';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { joinOptions, type RuleSetJoin } from './ruleSet.ts';

const JOIN_WORDS = defineMessages({
  AND: {
    id: 'protocolBuilder.ruleSet.joinWordAll',
    defaultMessage: 'and',
    description:
      'Small label between each two rules of a list in which every rule must match. It stands alone between two sentences, such as “person where age is greater than 65” and “knows exists”, and is not part of either.',
  },
  OR: {
    id: 'protocolBuilder.ruleSet.joinWordAny',
    defaultMessage: 'or',
    description:
      'Small label between each two rules of a list in which it is enough that one rule matches. It stands alone between two sentences, such as “person where age is greater than 65” and “knows exists”, and is not part of either.',
  },
}) satisfies Record<RuleSetJoin, MessageDescriptor>;

/**
 * What a screen reader calls the list, as it does not read the labels between
 * the items. English, as all text that only a screen reader reads.
 */
const listName = (join: RuleSetJoin | undefined, isOne: boolean) => {
  if (isOne) return undefined;
  if (join === 'AND') return 'All of these rules must match';
  if (join === 'OR') return 'Any of these rules can match';
  return 'You have not chosen how these rules are combined';
};

/**
 * The label between two items, which starts where their text does.
 *
 * "And" is on the seam of a block, over the two items that it joins, and "or"
 * is in the gap between two cards, in a dashed line. Both are drawn on the
 * color of the surface behind the list, whatever that is.
 */
function JoinLabel({
  join,
  hasHandle,
}: Readonly<{ join: RuleSetJoin; hasHandle: boolean }>) {
  const word = useAppIntl().formatMessage(JOIN_WORDS[join]);
  if (join === 'AND') {
    return (
      <div className="h-px bg-current/30">
        <span
          data-rule-join={join}
          className={cx(
            'border-outline absolute top-1/2 z-1 -translate-y-1/2 rounded-full border bg-(--published-bg) px-2 text-sm leading-5 font-bold',
            hasHandle ? 'start-11.5' : 'start-3.5',
          )}
        >
          {word}
        </span>
      </div>
    );
  }
  return (
    <div className="flex h-8 items-center gap-2">
      <span
        className={cx(
          'border-t-2 border-dashed border-current/60',
          hasHandle ? 'w-9.5' : 'w-1.5',
        )}
      />
      <span data-rule-join={join} className="text-sm font-bold">
        {word}
      </span>
      <span className="grow border-t-2 border-dashed border-current/60" />
    </div>
  );
}

type JoinedListProps<T extends Record<string, unknown>> = Omit<
  ArrayFieldProps<T>,
  'density' | 'joined' | 'separator' | 'rowSeries' | 'aria-label'
> &
  Readonly<{
    /** How the items combine; `undefined` where that is not chosen. */
    join: RuleSetJoin | undefined;
    onJoinChange: (join: RuleSetJoin) => void;
  }>;

/**
 * A list whose items combine: all of them must match, or any of them can.
 *
 * The switch above the list says which, and the list is drawn to show it. Items
 * that must all match are one block, with "and" on each seam. Items of which
 * any can match are separate cards, with "or" on a dashed line in each gap.
 * Where neither is chosen, the items are separate and nothing is between them.
 * One item combines with nothing, so it has no switch and no labels.
 *
 * It takes any item, and knows neither what an item is nor where the list
 * itself is. An item can therefore be another `JoinedList`, with a join and a
 * switch of its own, to any depth: it is then one row of the list that it is
 * in. A list in the row of another takes the other of the two surface colors,
 * so that its items stand out from the row at every depth.
 */
export default function JoinedList<T extends Record<string, unknown>>({
  join,
  onJoinChange,
  itemClasses,
  ...list
}: JoinedListProps<T>) {
  const intl = useAppIntl();
  const { value = [], sortable = false, disabled, readOnly } = list;
  const isOne = value.length < 2;
  const isOnAccent = useSurfaceSeries() === 'accent';
  const hasHandle = sortable && disabled !== true && readOnly !== true;
  return (
    <div className="w-full min-w-0">
      {!isOne && (
        <SegmentedSwitcherField<RuleSetJoin>
          aria-label="Rule matching"
          size="sm"
          className={cx(
            'mb-3',
            // The outline has the color of an accent surface.
            isOnAccent && 'border-current/20',
          )}
          options={[...joinOptions(intl)]}
          value={join}
          onChange={(next) => {
            if (next !== undefined) onJoinChange(next);
          }}
          disabled={disabled}
          readOnly={readOnly}
        />
      )}
      <ArrayField<T>
        {...list}
        density="compact"
        rowSeries={isOnAccent ? 'default' : 'accent'}
        joined={!isOne && join === 'AND'}
        {...(!isOne &&
          join !== undefined && {
            separator: <JoinLabel join={join} hasHandle={hasHandle} />,
          })}
        aria-label={listName(join, isOne)}
        itemClasses={(item, isBeingEdited) =>
          cx(
            // Room for the label on a seam above and below the text, and for a
            // border that shows an error.
            'border-2 border-transparent py-2.5',
            typeof itemClasses === 'function'
              ? itemClasses(item, isBeingEdited)
              : itemClasses,
          )
        }
      />
    </div>
  );
}
