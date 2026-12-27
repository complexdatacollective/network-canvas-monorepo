import { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import {
  type Codebook,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  type Functions,
  type LocaleTag,
  RULE_SITES,
  type RuleSite,
  SORT_SITES,
  type SortSite,
} from '@codaco/protocol-validation';

import {
  type EditorOwner,
  EditorOwnerContext,
  type FunctionRuleSource,
} from '../fields/dynamicText/editorEnvironment.ts';
import { functionsOf } from '../fields/dynamicText/functionCatalog.ts';
import { entitiesInContext } from '../fields/dynamicText/useEditorEnvironment.ts';
import { namingFor } from '../fields/dynamicText/valueNaming.ts';
import {
  type DynamicValueChoice,
  dynamicValueChoices,
} from '../localization/dynamicValueCatalog.ts';
import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import { codebookLabel } from './ruleCodebook.ts';
import {
  functionRuleReadingOf,
  useRuleCodebook,
} from './ruleCodebookSource.ts';
import type { FunctionRuleReading } from './ruleDescription.ts';

const messages = defineMessages({
  ofNodeType: {
    id: 'protocolBuilder.stageFunctionRules.ofNodeType',
    defaultMessage: 'Node type: {type}',
    description:
      'Shown under an attribute in the list of values that a function in a rule can read, where the rule filters nodes of several types, or is a sort rule that sorts nodes of several types: the node type that the attribute belongs to. type is the name that the researcher gave the node type.',
  },
  ofEdgeType: {
    id: 'protocolBuilder.stageFunctionRules.ofEdgeType',
    defaultMessage: 'Edge type: {type}',
    description:
      'Shown under an attribute in the list of values that a function in a rule can read, where the rule filters edges of several types: the edge type that the attribute belongs to. type is the name that the researcher gave the edge type.',
  },
});

const isSortSite = (site: RuleSite | SortSite): site is SortSite =>
  Object.hasOwn(SORT_SITES, site);

/**
 * The entities that the functions at a site can read: the ego alone where the
 * rules are not asked of one node or edge, and otherwise the node or the edge
 * that is filtered, or the node that is sorted, too.
 */
const rolesAt = (site: RuleSite | SortSite): ReadonlySet<DynamicValueRole> => {
  if (isSortSite(site)) return new Set<DynamicValueRole>(['node', 'ego']);
  const allowed = RULE_SITES[site].function;
  switch (allowed) {
    case 'none':
      return new Set<DynamicValueRole>();
    case 'interview':
      return new Set<DynamicValueRole>(['ego']);
    case 'entity':
      return new Set<DynamicValueRole>(['node', 'edge', 'ego']);
    case 'any':
      return new Set<DynamicValueRole>(['node', 'ego']);
    default: {
      const unhandled: never = allowed;
      throw new Error('Unhandled rule site', { cause: unhandled });
    }
  }
};

const isTyped = (role: DynamicValueRole): role is 'node' | 'edge' =>
  role === 'node' || role === 'edge';

/** What the codebook has for one entity: its attributes and dynamic attributes. */
type EntityAttributes = Pick<
  NonNullable<Codebook['ego']>,
  'variables' | 'dynamicAttributes'
>;

/** The attributes and dynamic attributes of all of `types`, by id. */
const asOneType = (
  types: Codebook['node'] | Codebook['edge'],
): EntityAttributes => {
  const definitions: EntityAttributes[] = Object.values(types ?? {});
  return {
    variables: Object.assign({}, ...definitions.map((each) => each.variables)),
    dynamicAttributes: Object.assign(
      {},
      ...definitions.map((each) => each.dynamicAttributes),
    ),
  };
};

/**
 * What the functions in the rules at `site` can read. The node or the edge that
 * is filtered can be of any type, so the attributes of every type are there: a
 * function that reads one has no result for an entity of another type.
 */
const siteContext = (
  site: RuleSite | SortSite,
  codebook: Readonly<Codebook>,
  functions: Functions,
): DynamicValueSiteContext => {
  const attributes: Partial<
    Record<DynamicValueRole, EntityAttributes | undefined>
  > = {
    node: asOneType(codebook.node),
    edge: asOneType(codebook.edge),
    ego: codebook.ego,
  };
  const interview = codebook.interview?.dynamicAttributes;
  return {
    roles: rolesAt(site),
    functions,
    variablesFor: (role) => attributes[role]?.variables,
    dynamicAttributesFor: (role) => attributes[role]?.dynamicAttributes,
    ...(interview !== undefined && { interviewDynamicAttributes: interview }),
    entityTypeOf: (role) => {
      const types = isTyped(role) ? Object.keys(codebook[role] ?? {}) : [];
      return types.length === 1 ? types[0] : undefined;
    },
  };
};

/**
 * `choice` with the type that it belongs to, where the entity can be of several
 * types and two of them could have an attribute of the same name.
 */
const withItsType = (
  choice: DynamicValueChoice,
  codebook: Readonly<Codebook>,
  intl: IntlShape,
): DynamicValueChoice => {
  if (choice.role === undefined || !isTyped(choice.role)) return choice;
  if (choice.kind !== 'attribute' && choice.kind !== 'dynamicAttribute') {
    return choice;
  }
  const types = Object.entries(codebook[choice.role] ?? {});
  if (types.length < 2) return choice;
  const owner = types.find(
    ([, definition]) =>
      Object.hasOwn(definition.variables ?? {}, choice.variableId) ||
      Object.hasOwn(definition.dynamicAttributes ?? {}, choice.variableId),
  );
  if (owner === undefined) return choice;
  const [type, { name }] = owner;
  return {
    ...choice,
    description: intl.formatMessage(
      choice.role === 'node' ? messages.ofNodeType : messages.ofEdgeType,
      { type: codebookLabel(name, type) },
    ),
  };
};

/** `codebook` with only the node types in `nodeTypes`. */
const withNodeTypes = (
  codebook: Readonly<Codebook>,
  nodeTypes: readonly string[],
): Readonly<Codebook> => ({
  ...codebook,
  node: Object.fromEntries(
    Object.entries(codebook.node ?? {}).filter(([type]) =>
      nodeTypes.includes(type),
    ),
  ),
});

/**
 * What the rules at `site` need to compare a function's result, or to sort by
 * it, from the functions that `owner` declares: the stage, for every site there
 * is. Where `nodeTypes` is given, as for sort rules, the node is of one of
 * those types, so the parameters offer only their attributes. A value of
 * another type that a parameter already reads keeps its name.
 */
const stageFunctionRules = (
  site: RuleSite | SortSite,
  nodeTypes: readonly string[] | undefined,
  owner: Pick<EditorOwner, 'definitions' | 'writeDefinitions'>,
  codebook: Readonly<Codebook>,
  intl: IntlShape,
  direction: 'ltr' | 'rtl',
  languages: readonly LocaleTag[] | undefined,
): FunctionRuleSource | undefined => {
  if (!isSortSite(site) && RULE_SITES[site].function === 'none') {
    return undefined;
  }
  const functions = functionsOf(owner.definitions.functions);
  const context = siteContext(site, codebook, functions);
  const offeredCodebook =
    nodeTypes === undefined ? codebook : withNodeTypes(codebook, nodeTypes);
  const offered =
    nodeTypes === undefined
      ? context
      : siteContext(site, offeredCodebook, functions);
  const { writeDefinitions } = owner;
  return {
    naming: namingFor(intl, {
      context,
      codebook,
      interfaceLanguage: { lang: intl.locale, dir: direction },
    }),
    choices: dynamicValueChoices(offered).map((choice) =>
      withItsType(choice, offeredCodebook, intl),
    ),
    entities: entitiesInContext(offered),
    codebook,
    functions,
    ...(!isSortSite(site) && { site }),
    ...(languages !== undefined && { languages }),
    ...(writeDefinitions !== undefined && {
      add: (uses: Functions) =>
        writeDefinitions((current) => ({
          ...current,
          functions: { ...current.functions, ...uses },
        })),
    }),
  };
};

/**
 * `stageFunctionRules` for the open stage (`EditorOwnerContext`); undefined
 * where no function can be compared, or where nothing owns the rules.
 */
export function useStageFunctionRules(
  site: RuleSite | SortSite,
  nodeTypes?: readonly string[],
): FunctionRuleSource | undefined {
  const owner = useContext(EditorOwnerContext);
  const codebook = useRuleCodebook();
  const intl = useAppIntl();
  const direction = useAppDirection();
  const languages = useProtocolLocalization()?.locales;
  return useMemo(
    () =>
      owner === null
        ? undefined
        : stageFunctionRules(
            site,
            nodeTypes,
            owner,
            codebook,
            intl,
            direction,
            languages,
          ),
    [site, nodeTypes, owner, codebook, intl, direction, languages],
  );
}

/** How what is wrong with the function rules at `site` is read. */
export function useStageFunctionRuleReading(
  site: RuleSite,
): FunctionRuleReading | undefined {
  const source = useStageFunctionRules(site);
  return useMemo(
    () => (source === undefined ? undefined : functionRuleReadingOf(source)),
    [source],
  );
}
