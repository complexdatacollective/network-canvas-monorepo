import { useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import { NodeColors } from '@codaco/fresco-ui/Node';
import { getMarkdownLabelText } from '@codaco/fresco-ui/RenderMarkdown';
import Section from '@codaco/fresco-ui/Section';
import {
  NODE_TYPE_SORT_KEY,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import { shapeAssetIds } from '../../codebook/customShapes.ts';
import { useNodeShapeSvgs } from '../../codebook/useNodeShapeSvgs.ts';
import {
  sortAttributeOptions,
  sortRuleKey,
  sortRuleMessages,
  sortRulesIssue,
  type SortSubjectChoice,
  unusableSortAttributeOptions,
} from '../../fields/sortRules.ts';
import SortRulesField from '../../fields/SortRulesField.tsx';
import { useLocalizedText } from '../../localization/ProtocolLocalization.tsx';
import { variablesForSubject } from '../../protocol-context.ts';
import { codebookLabel } from '../../rules/ruleCodebook.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';

/**
 * The stage's node types, each with the attributes that a sort rule may sort
 * by, or `undefined` while the stage has no node type. A categorical or
 * ordinal attribute carries its options, in codebook order.
 */
function useSortSubjects(
  nodeTypes: readonly string[],
): readonly SortSubjectChoice[] | undefined {
  const protocolContext = useProtocolContext();
  const localize = useLocalizedText();
  const definitions = protocolContext.codebook.node;
  const shapeSvgs = useNodeShapeSvgs(
    nodeTypes.flatMap((type) =>
      shapeAssetIds(definitions?.[type]?.customShapes),
    ),
  );

  return useMemo(() => {
    if (nodeTypes.length === 0) return undefined;
    return nodeTypes.map((type): SortSubjectChoice => {
      const definition = definitions?.[type];
      const variables = variablesForSubject(protocolContext, {
        entity: 'node',
        type,
      });
      return {
        nodeType: {
          id: type,
          label: codebookLabel(definition?.name, type),
          color:
            NodeColors.find((color) => color === definition?.color) ??
            'node-color-seq-1',
          shape: resolveNodeShapeReference(
            definition?.shape.default,
            definition?.customShapes,
            shapeSvgs,
          ),
        },
        attributes: Object.entries(variables).map(([id, variable]) => ({
          id,
          label: codebookLabel(variable.name, id),
          type: variable.type,
          ...((variable.type === 'categorical' ||
            variable.type === 'ordinal') && {
            values: variable.options.map((option) => ({
              value: option.value,
              label: getMarkdownLabelText(localize(option.label).text).trim(),
            })),
          }),
        })),
      };
    });
  }, [definitions, localize, nodeTypes, protocolContext, shapeSvgs]);
}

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
 * A rule that names an attribute that has been deleted, or a node type that
 * the stage no longer shows, is shown as it is and refuses the save until the
 * researcher changes it or deletes it.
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
  const subjects = useSortSubjects(nodeTypes);
  const liveRules = useFormStore((state) => state.fields.get(name)?.value);

  const committed = useMemo(
    () => (Array.isArray(committedRules) ? committedRules : []),
    [committedRules],
  );
  const live = useMemo(
    () => (Array.isArray(liveRules) ? liveRules : undefined),
    [liveRules],
  );
  const rows = live ?? committed;
  const nodeTypeRuleExists = [...committed, ...rows].some(
    (rule) => sortRuleKey(rule, typed) === NODE_TYPE_SORT_KEY,
  );

  const offered = useMemo(
    () =>
      sortAttributeOptions({
        subjects: subjects ?? [],
        typed,
        nodeTypeRuleExists,
        intl,
      }),
    [intl, nodeTypeRuleExists, subjects, typed],
  );
  const unusable = useMemo(
    () =>
      subjects === undefined
        ? []
        : unusableSortAttributeOptions(
            [...committed, ...(live ?? [])],
            offered,
            typed,
            intl,
          ),
    [committed, intl, live, offered, subjects, typed],
  );
  const options = useMemo(() => [...offered, ...unusable], [offered, unusable]);
  const offersNodeTypeRule = offered.some(
    ({ key }) => key === NODE_TYPE_SORT_KEY,
  );
  const hints = [
    hint,
    offersNodeTypeRule
      ? intl.formatMessage(sortRuleMessages.nodeTypeRuleHint)
      : undefined,
  ].filter((text) => text !== undefined);
  const validation = useMemo(
    () => ({
      custom: messageRuleValidation([
        sortRulesIssue(typed, new Set(unusable.map(({ key }) => key))),
      ]),
    }),
    [typed, unusable],
  );

  // A rule that names an unusable choice takes a row without using up a
  // choice that can be made.
  const unusableKeys = new Set(unusable.map(({ key }) => key));
  const maxItems =
    offered.length +
    rows.filter((rule) => {
      const key = sortRuleKey(rule, typed);
      return key !== undefined && unusableKeys.has(key);
    }).length;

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
        typed={typed}
        options={options}
        maxItems={maxItems}
        {...validation}
      />
    </Section>
  );
}
