import { useCallback, useMemo } from 'react';

import { createMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import { NodeColors } from '@codaco/fresco-ui/Node';
import { getMarkdownLabelText } from '@codaco/fresco-ui/RenderMarkdown';
import {
  dynamicValueNameFor,
  encryptedAnswerReadBy,
  functionRolesRead,
  type Functions,
  NODE_TYPE_SORT_KEY,
  resolveNodeShapeReference,
  type SortSite,
  sortSiteAllowsFunction,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import { shapeAssetIds } from '../../codebook/customShapes.ts';
import { useNodeShapeSvgs } from '../../codebook/useNodeShapeSvgs.ts';
import { functionsOf } from '../../fields/dynamicText/functionCatalog.ts';
import {
  sortFunctionIdOf,
  sortRuleGroups,
  sortRuleKey,
  sortRuleMessages,
  type SortRuleOption,
  sortRulesIssue,
  type SortSubjectChoice,
  type UnofferedAttribute,
  unofferedSortOptions,
} from '../../fields/sortRules.ts';
import type { SortRulesFieldProps } from '../../fields/SortRulesField.tsx';
import { useStageEditorForm } from '../../form/stageEditorContext.ts';
import { useLocalizedText } from '../../localization/ProtocolLocalization.tsx';
import {
  codebookLabel,
  isDynamicRuleVariable,
  ruleVariables,
} from '../../rules/ruleCodebook.ts';
import { missingReferenceOf } from '../../rules/ruleCodebookSource.ts';
import { useStageFunctionRules } from '../../rules/stageFunctionRules.ts';
import { stageFieldsOf } from '../../stageDocument.ts';
import { useProtocolContext } from '../../state/protocolContext.ts';

const NO_FUNCTIONS: Functions = Object.freeze({});

/**
 * The node types, each with the attributes and dynamic attributes that a sort
 * rule may sort by. A categorical or ordinal one has its options, in codebook
 * order.
 */
function useSortSubjects(
  nodeTypes: readonly string[],
): readonly SortSubjectChoice[] {
  const { codebook } = useProtocolContext();
  const localize = useLocalizedText();
  const definitions = codebook.node;
  const shapeSvgs = useNodeShapeSvgs(
    nodeTypes.flatMap((type) =>
      shapeAssetIds(definitions?.[type]?.customShapes),
    ),
  );

  return useMemo(
    () =>
      nodeTypes.map((type): SortSubjectChoice => {
        const definition = definitions?.[type];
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
          attributes: Object.entries(ruleVariables(codebook, 'node', type)).map(
            ([id, variable]) => {
              const dynamic = isDynamicRuleVariable(variable);
              const description = readOwnProperty(
                definition?.dynamicAttributes,
                id,
              )?.description;
              return {
                id,
                label: codebookLabel(variable.name, id),
                type: variable.type,
                ...(dynamic && {
                  dynamic,
                  readsEncrypted: variable.encrypted === true,
                }),
                ...(description !== undefined && { description }),
                ...((variable.type === 'categorical' ||
                  variable.type === 'ordinal') && {
                  values: variable.options.map((option) => ({
                    value: option.value,
                    label: getMarkdownLabelText(
                      localize(option.label).text,
                    ).trim(),
                  })),
                }),
              };
            },
          ),
        };
      }),
    [codebook, definitions, localize, nodeTypes, shapeSvgs],
  );
}

export type SortRulesConfig = Readonly<{
  /** What the rules sort, which decides what they can sort by. */
  site: SortSite;
  /** The node types that are sorted. */
  nodeTypes: readonly string[];
  /** Whether each rule about an attribute names its node type. */
  typed: boolean;
  /**
   * Every rule that the list has or had: a choice that one of them names is
   * shown although it can never be made again.
   */
  rules: readonly unknown[];
  /**
   * For a data file: the ids of the attributes that the file provides, which are
   * all that its rows can be sorted by, or `undefined` while they are not known.
   */
  provided?: readonly string[] | undefined;
  /** What an attribute that is not offered is called, and why it is not. */
  attributeOf?: (id: string) => UnofferedAttribute;
}>;

/** What `SortRulesField` needs, and the field's validation. */
export type SortRulesControl = Required<
  Pick<SortRulesFieldProps, 'typed' | 'groups' | 'unoffered' | 'refusalOf'>
> &
  Pick<SortRulesFieldProps, 'source'> &
  Readonly<{
    validation: Readonly<{ custom: ReturnType<typeof messageRuleValidation> }>;
  }>;

/**
 * What one list of sort rules on the open stage can sort by, and what refuses to
 * save it, for `SortRulesField`: the lists of a prompt, and a roster's starting
 * order.
 *
 * A rule that names an attribute that has been deleted, or a node type that
 * the stage no longer shows, is shown as it is and refuses the save until the
 * researcher changes it or deletes it. Nothing is judged so while there is
 * nothing to judge it by: no node type, or an unknown list of `provided`
 * attributes.
 */
export function useSortRules({
  site,
  nodeTypes,
  typed,
  rules,
  provided,
  attributeOf,
}: SortRulesConfig): SortRulesControl {
  const intl = useAppIntl();
  const { codebook } = useProtocolContext();
  const { liveDraft } = useStageEditorForm();
  const source = useStageFunctionRules(site, nodeTypes);
  const functions = source?.functions ?? NO_FUNCTIONS;
  const every = useSortSubjects(nodeTypes);
  const isKnown =
    nodeTypes.length > 0 && (site !== 'dataFile' || provided !== undefined);

  const subjects = useMemo(() => {
    if (site !== 'dataFile') return every;
    // The rows of a file are sorted by its values in a direction: the editor
    // offers no order of options for them.
    return every.map(({ nodeType, attributes }) => ({
      nodeType,
      attributes: attributes
        .filter(
          ({ id, dynamic }) =>
            dynamic !== true && provided?.includes(id) === true,
        )
        .map(({ id, label, type }) => ({
          id,
          label,
          ...(type !== undefined && { type }),
        })),
    }));
  }, [every, provided, site]);

  const nodeTypeRuleExists = rules.some(
    (rule) => sortRuleKey(rule, typed, functions) === NODE_TYPE_SORT_KEY,
  );
  const groups = useMemo(
    () =>
      sortRuleGroups({
        site,
        subjects,
        source,
        typed,
        nodeTypeRuleExists,
        intl,
      }),
    [intl, nodeTypeRuleExists, site, source, subjects, typed],
  );
  const unoffered = useMemo(
    (): readonly SortRuleOption[] =>
      isKnown
        ? unofferedSortOptions({
            rules,
            offered: groups.flatMap(({ options }) => options),
            typed,
            functions,
            intl,
            ...(attributeOf !== undefined && { attributeOf }),
          })
        : [],
    [attributeOf, functions, groups, intl, isKnown, rules, typed],
  );

  const refusalOf = useCallback(
    (rule: unknown, current: Functions): string | undefined => {
      const id = sortFunctionIdOf(rule);
      const use = readOwnProperty(current, id);
      if (id === undefined || use === undefined) return undefined;
      if (
        !sortSiteAllowsFunction(
          site,
          use.function,
          functionRolesRead(id, current),
        )
      ) {
        return createMessageError(sortRuleMessages.functionWithoutNode);
      }
      const missing = missingReferenceOf(id, current, codebook);
      if (missing !== undefined) {
        return createMessageError(
          missing.kind === 'attribute'
            ? sortRuleMessages.missingPropertyRefusal
            : sortRuleMessages.missingFunctionType,
        );
      }
      // As the protocol is checked: the node can be of any type.
      return encryptedAnswerReadBy(
        dynamicValueNameFor({ kind: 'function', id }),
        { kind: 'stage', functions: current },
        codebook,
      ) === undefined
        ? undefined
        : createMessageError(sortRuleMessages.encryptedValue);
    },
    [codebook, site],
  );

  const validation = useMemo(() => {
    const refusals = new Map(
      [...groups.flatMap(({ options }) => options), ...unoffered].flatMap(
        ({ key, unusable }) =>
          unusable === undefined ? [] : [[key, unusable.refusal] as const],
      ),
    );
    return {
      custom: messageRuleValidation([
        sortRulesIssue(typed, {
          // Read from the stage as it is now: choosing a function writes it to
          // the stage in the same event as the rule that names it.
          functions: () => functionsOf(stageFieldsOf(liveDraft()).functions),
          refusalOf: (rule, current) => {
            const key = sortRuleKey(rule, typed, current);
            return (
              (key === undefined ? undefined : refusals.get(key)) ??
              refusalOf(rule, current)
            );
          },
        }),
      ]),
    };
  }, [groups, liveDraft, refusalOf, typed, unoffered]);

  return {
    typed,
    groups,
    unoffered,
    refusalOf,
    ...(source !== undefined && { source }),
    validation,
  };
}
