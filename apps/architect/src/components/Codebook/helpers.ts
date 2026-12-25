import {
  createAppIntl,
  defineMessages,
  type IntlShape,
} from '@codaco/app-i18n/messages';
const defaultIntl = createAppIntl({ locale: 'en' });
import { createSelector } from '@reduxjs/toolkit';

import {
  type DynamicAttributeEntry,
  dynamicAttributeEntries,
} from '@codaco/protocol-builder/codebook/dynamicAttributeEntries';
import { definitionSummary } from '@codaco/protocol-builder/codebook/dynamicAttributes/describeDefinition';
import {
  type DefinitionUse,
  definitionsUsing,
  type DynamicAttributeUse,
} from '@codaco/protocol-builder/codebook/dynamicAttributeUses';
import {
  type Codebook,
  type CodebookDynamicAttribute,
  type ColorReference,
  type CurrentProtocol,
  type EdgeDefinition,
  type EgoDefinition,
  type NodeDefinition,
  type NodeShapeReference,
  type Stage,
  type Variable,
  type Variables,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';
import type { RootState } from '~/ducks/store';
import { getAllVariablesByUUID, getType } from '~/selectors/codebook';
import { getIsUsed } from '~/selectors/codebook/isUsed';
import { getLayoutEntries } from '~/selectors/codebook/layouts';
import {
  getEntityTypeUsageHitsById,
  getVariableUsageHits,
  utils,
} from '~/selectors/indexes';
import { getCodebook, getProtocol } from '~/selectors/protocol';

import type { OwnerRef } from './codebookLinks';

const extraMessages = defineMessages({
  ego: {
    id: 'architect.codebook.entity.ego',
    defaultMessage: 'Ego',
    description:
      'The interviewee entity heading in the researcher codebook, not a persisted entity identifier.',
  },
  interview: {
    id: 'architect.codebook.entity.interview',
    defaultMessage: 'Interview',
    description:
      'Name of the section of the Codebook page of Architect that lists the dynamic attributes of the interview as a whole, in the table and in the list of sections beside it. Read by the researcher who designs the protocol.',
  },
  unknown: {
    id: 'architect.codebook.usage.unknown',
    defaultMessage: 'unknown',
    description:
      'Placeholder name shown in the Used In cell of the codebook when the variable or type that references this item cannot be found.',
  },
  validation: {
    id: 'architect.codebook.usage.validation',
    defaultMessage: 'Used as validation for “{name}”',
    description:
      "Entry in the Used In cell of a codebook variable: this variable is used by a validation rule of another variable. name is that other variable's name.",
  },
  shape: {
    id: 'architect.codebook.usage.shape',
    defaultMessage: 'Used in shape settings for “{name}”',
    description:
      "Entry in the Used In cell of a codebook node type or variable: it is used in the shape settings of a node type. name is that node type's name.",
  },
  label: {
    id: 'architect.codebook.usage.label',
    defaultMessage: 'Used in the label of “{type}”',
    description:
      "Entry in the Used In cell of a codebook attribute: the label of a node type shows the attribute, or has conditional text that depends on it. The label is the text shown on each node of the type during the interview. type is the node type's name.",
  },
  dynamicAttribute: {
    id: 'architect.codebook.usage.dynamicAttribute',
    defaultMessage: 'Used in the dynamic attribute “{name}” of “{type}”',
    description:
      "Entry in the Used In cell of a codebook attribute: the value of a dynamic attribute of a node type or edge type depends on the attribute. A dynamic attribute is an attribute whose value is worked out during the interview. name is the dynamic attribute's name; type is the name of the node type or edge type.",
  },
  egoDynamicAttribute: {
    id: 'architect.codebook.usage.egoDynamicAttribute',
    defaultMessage: 'Used in the ego’s dynamic attribute “{name}”',
    description:
      "Entry in the Used In cell of a codebook attribute: the value of a dynamic attribute of the participant (the person being interviewed) depends on the attribute. A dynamic attribute is an attribute whose value is worked out during the interview. name is the dynamic attribute's name.",
  },
  interviewDynamicAttribute: {
    id: 'architect.codebook.usage.interviewDynamicAttribute',
    defaultMessage: 'Used in the interview’s dynamic attribute “{name}”',
    description:
      "Entry in the Used In cell of a codebook attribute or type: the value of a dynamic attribute that belongs to the interview as a whole, such as the number of people that the participant has named, depends on it. name is the dynamic attribute's name.",
  },
  interfaceText: {
    id: 'architect.codebook.usage.interfaceText',
    defaultMessage: 'Used in the interview wording',
    description:
      'Entry in the Used In cell of a dynamic attribute on the Codebook page: the built-in wording that is shown during the interview, such as its buttons and messages, shows the dynamic attribute. The translation table has the same wording under the heading “Interview wording”.',
  },
  endpointRule: {
    id: 'architect.codebook.usage.endpointRule',
    defaultMessage: 'Used in the allowed connections of “{name}”',
    description:
      "Entry in the Used In cell of a codebook node type: an edge type lists this node type in its allowed connections (the pairs of node types that edges of that type may connect). name is that edge type's name. Read by the researcher.",
  },
  elsewhere: {
    id: 'architect.codebook.usage.elsewhere',
    defaultMessage: 'Used elsewhere in this protocol',
    description:
      'Entry in the Used In cell of the codebook when the item is referenced from a place that has no more specific description.',
  },
});

/** What the codebook calls the participant, which has no name of its own. */
export const egoName = (intl: IntlShape): string =>
  intl.formatMessage(extraMessages.ego);

type StageMeta = {
  label: string;
  id: string;
};

/**
 * Each stage's name and id, by its
 * index. What a "Used In" description names a stage by, wherever one is
 * drawn: the Codebook page and the printable summary.
 */
export const stageMetaOf = (
  protocol: Readonly<{
    stages: readonly Pick<Stage, 'label' | 'id'>[];
  }>,
): StageMeta[] =>
  protocol.stages.map(({ label, id }) => ({
    label,
    id,
  }));

/**
 * Extract basic stage meta by index from the app state
 * @param {Object} state Application state
 * @returns {Object[]} Stage meta sorted by index in state
 */
const getStageMetaByIndex = createSelector(
  [getProtocol],
  (protocol): StageMeta[] => (protocol ? stageMetaOf(protocol) : []),
);

const getVariableMetaByIndex = createSelector([getCodebook], (codebook) => {
  if (!codebook) return {};
  const variables = getAllVariablesByUUID(codebook);
  return variables;
});

export type UsageMeta = {
  label: string;
  id?: string;
};

/**
 * The one thing this display needs from a reference hit: WHERE in the protocol
 * the reference sits. Both `collectEntityAttributeReferences` (variables) and
 * `collectEntityTypeUses` (node/edge types) emit exactly this, so both
 * usage columns are described by one function.
 */
type UsageHit = {
  path: readonly (string | number)[];
};

/** What the codebook calls the interview, which has no name of its own. */
export const interviewName = (intl: IntlShape): string =>
  intl.formatMessage(extraMessages.interview);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const entryOf = (record: unknown, key: string): unknown =>
  isRecord(record) && Object.hasOwn(record, key) ? record[key] : undefined;

/** A use in the Label of a node type, or in a dynamic attribute, in words. */
const describeDefinitionUse = (
  use: DefinitionUse,
  codebook: Codebook,
  intl: IntlShape,
): string => {
  if (use.kind === 'label') {
    return intl.formatMessage(extraMessages.label, { type: use.name });
  }
  const { owner, name } = use;
  if (owner.entity === 'ego') {
    return intl.formatMessage(extraMessages.egoDynamicAttribute, { name });
  }
  if (owner.entity === 'interview') {
    return intl.formatMessage(extraMessages.interviewDynamicAttribute, {
      name,
    });
  }
  return intl.formatMessage(extraMessages.dynamicAttribute, {
    name,
    type:
      ownerDefinitionOf(codebook, owner)?.name ??
      intl.formatMessage(extraMessages.unknown),
  });
};

/**
 * What uses a dynamic attribute (`dynamicAttributeUses`), described as the
 * uses of an attribute are (`getUsageAsStageMeta`).
 */
const describeDynamicAttributeUses = (
  uses: readonly DynamicAttributeUse[],
  codebook: Codebook,
  intl: IntlShape,
): UsageMeta[] =>
  uses.map((use): UsageMeta => {
    if (use.kind === 'stage') return { id: use.id, label: use.label };
    return {
      label:
        use.kind === 'interfaceText'
          ? intl.formatMessage(extraMessages.interfaceText)
          : describeDefinitionUse(use, codebook, intl),
    };
  });

type DescribedDynamicAttribute = DynamicAttributeEntry &
  Readonly<{
    definition: CodebookDynamicAttribute;
    /** What its value is, in words, where that can be said. */
    value?: string;
    usage: UsageMeta[];
  }>;

/**
 * The dynamic attributes of a node type, an edge type, the participant or the
 * interview, by name, each with what its value is and what uses it in words.
 * `uses` is what `dynamicAttributeUses` finds in the protocol.
 */
export const describeDynamicAttributes = (
  {
    codebook,
    localization,
  }: Pick<CurrentProtocol, 'codebook' | 'localization'>,
  owner: OwnerRef,
  uses: ReadonlyMap<string, readonly DynamicAttributeUse[]>,
  intl: IntlShape,
): DescribedDynamicAttribute[] => {
  const stored = ownerDefinitionOf(codebook, owner);
  return dynamicAttributeEntries(stored, intl.locale).flatMap(
    (entry): DescribedDynamicAttribute[] => {
      const definition = readOwnProperty(stored?.dynamicAttributes, entry.id);
      if (definition === undefined) return [];
      const value = definitionSummary(intl, definition, {
        codebook,
        owner,
        localization,
      });
      return [
        {
          ...entry,
          definition,
          ...(value === undefined ? {} : { value }),
          usage: describeDynamicAttributeUses(
            uses.get(entry.id) ?? [],
            codebook,
            intl,
          ),
        },
      ];
    },
  );
};

/** Whether `part` of an entity type is, or is used by, its definitions. */
const isDefinitionPart = (part: unknown): boolean =>
  part === 'label' ||
  part === 'dynamicAttributes' ||
  part === 'conditions' ||
  part === 'functions';

/**
 * Describes where a set of reference hits sit, as the rows of the Codebook's
 * "Used In" cell (with duplicates removed). The printable summary's "Used In"
 * column is drawn from the same description.
 *
 * Reads the collector's own structured paths. It does NOT re-derive structure
 * from a joined string: segments arrive already separated, so a codebook
 * record key containing a dot (`/^[a-zA-Z0-9._:-]+$/` permits one) names its
 * variable or type correctly instead of degrading to "unknown", and a stage
 * index arrives as the number it is rather than something to re-parse.
 *
 * A definition of the codebook — a node type's Label, or a dynamic attribute
 * of any owner — is named by what it is, including when it reads an attribute
 * through a condition or a function of its owner (`definitionsUsing`).
 *
 * NEVER EMPTY by construction — which is the guarantee that matters, and is
 * narrower than "every hit contributes". A hit sitting somewhere this function
 * has no wording for (a schema that tags a reference at a new kind of location)
 * contributes the generic entry ONLY when nothing else resolved: the fallback
 * below is gated on every resolved bucket being empty, so an undescribable
 * hit sitting alongside a described one is dropped. That is harmless, because
 * the row is non-empty either way — and non-empty is the whole claim. An empty
 * result beside a disabled "In use — cannot be deleted" button is the exact
 * disagreement #1392 was filed for, and it must not be possible to reintroduce
 * by adding a reference site somewhere new.
 *
 * @param {Object[]} stageMetaByIndex Stage meta by index (as created by `stageMetaOf()`)
 * @param {Object[]} variableMetaByIndex Variable meta by index (as created by
 * `getVariableMetaByIndex()`)
 * @param {Object[]} hits Reference hits naming one variable or one entity type
 * @param {Object} codebook The protocol's codebook, which names the types,
 * Labels and dynamic attributes that hits within it sit in
 * @returns {Object[]} List of stage meta `{ label, id }`.
 */
export const getUsageAsStageMeta = (
  stageMetaByIndex: StageMeta[],
  variableMetaByIndex: Variables,
  hits: readonly UsageHit[],
  codebook?: Codebook,
  intl: IntlShape = defaultIntl,
): UsageMeta[] => {
  const codebookVariableNames = new Set<string>();
  const shapeMappingTypeNames = new Set<string>();
  // A Label or a dynamic attribute that reads an attribute in several places
  // is named once.
  const definitionUses = new Set<string>();
  const ruleEdgeTypeNames = new Set<string>();
  const stagesByIndex = new Map<number, StageMeta>();
  let hasUndescribableHit = false;

  const unknown = () => intl.formatMessage(extraMessages.unknown);

  for (const { path } of hits) {
    if (path[0] === 'stages') {
      const stageIndex = path[1];
      const stageMeta =
        typeof stageIndex === 'number'
          ? stageMetaByIndex[stageIndex]
          : undefined;
      if (typeof stageIndex === 'number' && stageMeta) {
        stagesByIndex.set(stageIndex, stageMeta);
        continue;
      }
      hasUndescribableHit = true;
      continue;
    }

    if (path[0] === 'codebook') {
      // What the codebook has of the participant (`ego`) and of the
      // `interview` has no type segment, so the reference sites are:
      //   codebook.ego.variables.<owner>.validation.<rule>
      //   codebook.<entity>.<typeId>.variables.<owner>.validation.<rule>
      //   codebook.node.<typeId>.shape.dynamic.variable
      //   codebook.node.<typeId>.label.<locale>
      //   codebook.<entity>[.<typeId>].dynamicAttributes.<id>.value.…
      //   codebook.<entity>[.<typeId>].conditions.<id>.…
      //   codebook.<entity>[.<typeId>].functions.<id>.…
      const entity = path[1];
      const typed = entity === 'node' || entity === 'edge';
      const entityDefinition =
        typed && typeof path[2] === 'string'
          ? entryOf(codebook?.[entity], path[2])
          : undefined;
      const [part, partId] = path.slice(typed ? 3 : 2);

      if (part === 'variables') {
        const owner =
          typeof partId === 'string' ? variableMetaByIndex[partId] : undefined;
        codebookVariableNames.add(owner?.name ?? unknown());
        continue;
      }

      if (part === 'shape') {
        const typeName = entryOf(entityDefinition, 'name');
        shapeMappingTypeNames.add(
          typeof typeName === 'string' ? typeName : unknown(),
        );
        continue;
      }

      if (isDefinitionPart(part)) {
        const uses =
          codebook === undefined
            ? []
            : definitionsUsing(codebook, path.slice(1)).map((use) =>
                describeDefinitionUse(use, codebook, intl),
              );
        for (const use of uses) definitionUses.add(use);
        if (uses.length === 0) hasUndescribableHit = true;
        continue;
      }

      // Apart from its definitions, described above, an edge type names a node
      // type only in its allowed connections.
      if (entity === 'edge') {
        const edgeTypeName = entryOf(entityDefinition, 'name');
        ruleEdgeTypeNames.add(
          typeof edgeTypeName === 'string' ? edgeTypeName : unknown(),
        );
        continue;
      }
    }

    hasUndescribableHit = true;
  }

  const stageVariablesWithMeta = [...stagesByIndex.values()];

  const codebookVariablesWithMeta: UsageMeta[] = [...codebookVariableNames].map(
    (name) => ({
      label: intl.formatMessage(extraMessages.validation, { name }),
    }),
  );

  const shapeMappingsWithMeta: UsageMeta[] = [...shapeMappingTypeNames].map(
    (name) => ({ label: intl.formatMessage(extraMessages.shape, { name }) }),
  );

  const definitionsWithMeta: UsageMeta[] = [...definitionUses].map((label) => ({
    label,
  }));

  const endpointRulesWithMeta: UsageMeta[] = [...ruleEdgeTypeNames].map(
    (name) => ({
      label: intl.formatMessage(extraMessages.endpointRule, { name }),
    }),
  );

  const fallbackWithMeta: UsageMeta[] =
    hasUndescribableHit &&
    stageVariablesWithMeta.length === 0 &&
    codebookVariablesWithMeta.length === 0 &&
    shapeMappingsWithMeta.length === 0 &&
    definitionsWithMeta.length === 0 &&
    endpointRulesWithMeta.length === 0
      ? [{ label: intl.formatMessage(extraMessages.elsewhere) }]
      : [];

  return [
    ...stageVariablesWithMeta,
    ...codebookVariablesWithMeta,
    ...shapeMappingsWithMeta,
    ...definitionsWithMeta,
    ...endpointRulesWithMeta,
    ...fallbackWithMeta,
  ];
};

/**
 * Helper function to be used with Array.sort. Sorts a collection of variable
 * definitions by the label property.
 *
 * The caller supplies the researcher's current application locale.
 */
export const sortByLabel = (
  a: UsageMeta,
  b: UsageMeta,
  intl: IntlShape = defaultIntl,
): number => a.label.localeCompare(b.label, intl.locale);

/**
 * Creates a selector that returns a function for getting entity usage data.
 *
 * `index` answers only "is this type referenced at all" — the gate on the
 * Delete control. Where it is referenced comes from the structured hits, so
 * the two cannot be derived from the same string by different rules.
 *
 * @param {unknown} index A joined type index (`getNodeIndex`/`getEdgeIndex`)
 * @param {Record<string, unknown>} mergeProps Props to merge with the result
 * @returns {function} Function that can be used in map operations
 */
export const makeGetEntityWithUsage = <
  MergeProps extends Record<string, unknown>,
>(
  index: Record<string, unknown>,
  mergeProps: MergeProps,
  intl: IntlShape = defaultIntl,
) =>
  createSelector(
    [
      getStageMetaByIndex,
      getVariableMetaByIndex,
      getCodebook,
      getEntityTypeUsageHitsById,
    ],
    (stageMetaByIndex, variableMetaByIndex, codebook, hitsByTypeId) => {
      const search = utils.buildSearch([index]);

      return (_: unknown, id: string) => {
        const inUse = search.has(id);
        const usage = inUse
          ? getUsageAsStageMeta(
              stageMetaByIndex,
              variableMetaByIndex,
              hitsByTypeId.get(id) ?? [],
              codebook ?? undefined,
              intl,
            )
          : [];

        return {
          ...mergeProps,
          type: id,
          inUse,
          usage,
        };
      };
    },
  );

export type LayoutWithUsage = {
  id: string;
  name: string;
  setBy: UsageMeta[];
  readBy: UsageMeta[];
  namedByRules: UsageMeta[];
  nodeTypes: { id: string; name: string }[];
  inUse: boolean;
};

/**
 * Creates a selector for the codebook's layouts, each with the stages that
 * set it, read it or name it in a rule, described as "Used In" rows are.
 */
export const makeGetLayoutsWithUsage = (intl: IntlShape = defaultIntl) =>
  createSelector(
    [
      getLayoutEntries,
      getProtocol,
      getStageMetaByIndex,
      getVariableMetaByIndex,
      getCodebook,
    ],
    (
      layouts,
      protocol,
      stageMetaByIndex,
      variableMetaByIndex,
      codebook,
    ): LayoutWithUsage[] => {
      const stageIndex = new Map<string, number>(
        (protocol?.stages ?? []).map((stage, index) => [stage.id, index]),
      );
      const describe = (stageIds: string[]) =>
        getUsageAsStageMeta(
          stageMetaByIndex,
          variableMetaByIndex,
          stageIds.flatMap((stageId) => {
            const index = stageIndex.get(stageId);
            return index === undefined ? [] : [{ path: ['stages', index] }];
          }),
          codebook ?? undefined,
          intl,
        );
      return layouts.map((layout) => ({
        id: layout.id,
        name: layout.name,
        setBy: describe(layout.setBy),
        readBy: describe(layout.readBy),
        namedByRules: describe(layout.namedByRules),
        nodeTypes: layout.nodeTypes.map((id) => ({
          id,
          name: codebook?.node?.[id]?.name ?? id,
        })),
        inUse: layout.inUse,
      }));
    },
  );

type EntityPropertiesParams = {
  entity: 'node' | 'edge' | 'ego';
  type?: string;
};

type VariableWithUsage = Variable & {
  id: string;
  inUse: boolean;
  usage?: UsageMeta[];
};

type EntityProperties = {
  name: string;
  color?: ColorReference;
  /** A node type's default shape, as stored; `EntityIcon` resolves it. */
  shape?: NodeShapeReference;
  customShapes?: NodeDefinition['customShapes'];
  variables: Record<string, VariableWithUsage>;
};

// Type guard to check if entityType has name and color (nodes and edges do, ego does not)
const hasNameAndColor = (
  def: NodeDefinition | EdgeDefinition | EgoDefinition,
): def is NodeDefinition | EdgeDefinition => {
  return 'name' in def && 'color' in def;
};

/**
 * Returns entity meta data for use in the codebook.
 * @param {*} state
 * @param {*} param1
 * @returns
 */
export const getEntityProperties = (
  state: RootState,
  { entity, type }: EntityPropertiesParams,
  intl: IntlShape = defaultIntl,
): EntityProperties | null => {
  const entityType = getType(state, { entity, type });

  if (!entityType) {
    return null;
  }

  const isEgo = entity === 'ego';
  const variables = entityType.variables;

  // For non-ego entities, we need name and color
  if (!isEgo && !hasNameAndColor(entityType)) {
    return null;
  }

  const name = hasNameAndColor(entityType) ? entityType.name : egoName(intl);
  const color = hasNameAndColor(entityType) ? entityType.color : undefined;
  const shape =
    entity === 'node' && 'shape' in entityType
      ? entityType.shape?.default
      : undefined;
  const customShapes =
    entity === 'node' && 'customShapes' in entityType
      ? entityType.customShapes
      : undefined;

  const variableMeta = getVariableMetaByIndex(state);
  const codebook = getCodebook(state) ?? undefined;
  const stageMetaByIndex = getStageMetaByIndex(state);
  const isUsedIndex = getIsUsed(state);

  const variablesWithUsage: Record<string, VariableWithUsage> = {};

  for (const [id, variable] of Object.entries(variables || {})) {
    // Indexed directly rather than through a path-style getter, so a variable
    // id containing a dot (`/^[a-zA-Z0-9._:-]+$/` permits one) needs no
    // reasoning about whether the getter treats it as a path or a key.
    const inUse = isUsedIndex[id] ?? false;

    const baseProperties: VariableWithUsage = {
      ...variable,
      id,
      inUse,
    };

    if (!inUse) {
      variablesWithUsage[id] = baseProperties;
      continue;
    }

    const usage = getUsageAsStageMeta(
      stageMetaByIndex,
      variableMeta,
      getVariableUsageHits(state, id),
      codebook,
      intl,
    ).toSorted((a, b) => sortByLabel(a, b, intl));

    variablesWithUsage[id] = {
      ...baseProperties,
      usage,
    };
  }

  return {
    name,
    color,
    shape,
    customShapes,
    variables: variablesWithUsage,
  };
};
