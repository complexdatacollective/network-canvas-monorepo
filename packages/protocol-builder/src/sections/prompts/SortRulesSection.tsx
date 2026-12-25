import { useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import Section from '@codaco/fresco-ui/Section';
import { NODE_TYPE_SORT_KEY } from '@codaco/protocol-validation';

import { sortRuleMessages } from '../../fields/sortRules.ts';
import SortRulesField from '../../fields/SortRulesField.tsx';
import { useSortRules } from './useSortRules.ts';

type SortRulesSectionProps = Readonly<{
  /** The prompt key that the rules are saved at. */
  name: 'binSortOrder' | 'bucketSortOrder' | 'sortOrder';
  title: string;
  description: string;
  label: string;
  hint?: string;
  addButtonLabel: string;
  emptyStateMessage: string;
  /** The node types that the stage shows. */
  nodeTypes: readonly string[];
  /** Whether each rule about an attribute names its node type. */
  typed: boolean;
  disabled?: boolean;
  /**
   * The rules that the prompt had when its dialog opened. They decide whether
   * the section starts open, and keep a choice that can never be chosen again
   * disabled after a rule moves off it.
   */
  committedRules?: unknown;
}>;

/**
 * One list of sort rules inside a prompt, in a section that the researcher
 * can close. A prompt with no sort rules sorts by nothing in particular, and
 * closing the section clears its rules, so the key leaves the saved prompt.
 *
 * What the rules can sort by, and what refuses to save them, is `useSortRules`.
 * There is no limit on how many rules a list has: a function with parameters
 * can be chosen in several of them.
 */
export default function SortRulesSection({
  name,
  title,
  description,
  label,
  hint,
  addButtonLabel,
  emptyStateMessage,
  nodeTypes,
  typed,
  disabled = false,
  committedRules,
}: SortRulesSectionProps) {
  const intl = useAppIntl();
  const liveRules = useFormStore((state) => state.fields.get(name)?.value);

  const committed = useMemo(
    (): readonly unknown[] =>
      Array.isArray(committedRules) ? committedRules : [],
    [committedRules],
  );
  const rules = useMemo(
    () => [...committed, ...(Array.isArray(liveRules) ? liveRules : [])],
    [committed, liveRules],
  );
  const { validation, ...control } = useSortRules({
    site: 'nodes',
    nodeTypes,
    typed,
    rules,
  });
  const offersNodeTypeRule = control.groups.some(({ options }) =>
    options.some(({ key }) => key === NODE_TYPE_SORT_KEY),
  );
  const hints = [
    hint,
    offersNodeTypeRule
      ? intl.formatMessage(sortRuleMessages.nodeTypeRuleHint)
      : undefined,
  ].filter((text) => text !== undefined);

  return (
    <Section
      title={title}
      description={description}
      toggleable
      disabled={disabled}
      defaultOpen={committed.length > 0}
    >
      <Field<typeof SortRulesField>
        name={name}
        label={label}
        hint={hints.length === 0 ? undefined : hints.join(' ')}
        component={SortRulesField}
        addButtonLabel={addButtonLabel}
        emptyStateMessage={emptyStateMessage}
        {...control}
        {...validation}
      />
    </Section>
  );
}
