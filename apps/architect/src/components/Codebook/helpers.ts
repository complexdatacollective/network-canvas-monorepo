import {
  createAppIntl,
  defineMessages,
  type IntlShape,
} from '@codaco/app-i18n/messages';
const defaultIntl = createAppIntl({ locale: 'en' });
import { createSelector } from '@reduxjs/toolkit';

import {
  type Codebook,
  codebookDefinitionsOf,
  type ColorReference,
  dynamicAttributeValueNames,
  type EdgeDefinition,
  type EgoDefinition,
  LABEL_DEFINITION_KEY,
  type NodeDefinition,
  type NodeShapeReference,
  parseDynamicValueName,
  type Stage,
  type Variable,
  type Variables,
} from '@codaco/protocol-validation';
import type { RootState } from '~/ducks/store';
import { getAllVariablesByUUID, getType } from '~/selectors/codebook';
import { getIsUsed } from '~/selectors/codebook/isUsed';
import { getLayoutEntries } from '~/selectors/codebook/layouts';
import {
  getEntityTypeUsageHitsById,
  getEntityAttributeHits,
  getVariableUsageHits,
  utils,
} from '~/selectors/indexes';
import { getCodebook, getProtocol } from '~/selectors/protocol';
const extraMessages = defineMessages({
  ego: {
    id: 'architect.codebook.entity.ego',
    defaultMessage: 'Ego',
    description:
      'The interviewee entity heading in the researcher codebook, not a persisted entity identifier.',
  },
  unknown: {
    id: 'architect.codebook.usage.unknown',
    defaultMessage: 'unknown',
    description:
      'Placeholder name shown in the Used In cell of the codebook when the variable or type that references this item cannot be found.',
  },
  validation: {
    id: 'architect.codebook.usage.validation',
    defaultMessage: 'Used as validation for "{name}"',
    description:
      "Entry in the Used In cell of a codebook variable: this variable is used by a validation rule of another variable. name is that other variable's name.",
  },
  shape: {
    id: 'architect.codebook.usage.shape',
    defaultMessage: 'Used in shape settings for "{name}"',
    description:
      "Entry in the Used In cell of a codebook node type or variable: it is used in the shape settings of a node type. name is that node type's name.",
  },
  label: {
    id: 'architect.codebook.usage.label',
    defaultMessage: 'Used in the label of "{type}"',
    description:
      "Entry in the Used In cell of a codebook attribute: the label of a node type shows the attribute, or uses it to choose between versions of its wording. The label is the dynamic attribute that labels each node of the type. type is the node type's name.",
  },
  dynamicAttribute: {
    id: 'architect.codebook.usage.dynamicAttribute',
    defaultMessage: 'Used in the dynamic attribute "{name}" of "{type}"',
    description:
      "Entry in the Used In cell of a codebook attribute: a dynamic attribute of a node type or edge type shows the attribute, or uses it to choose between versions of its wording. A dynamic attribute is a value, such as a nickname, that the codebook defines for a type. name is the dynamic attribute's name; type is the name of the node type or edge type.",
  },
  egoDynamicAttribute: {
    id: 'architect.codebook.usage.egoDynamicAttribute',
    defaultMessage: 'Used in the participant’s dynamic attribute "{name}"',
    description:
      "Entry in the Used In cell of a codebook attribute: a dynamic attribute of the participant (the person being interviewed) shows the attribute, or uses it to choose between versions of its wording. A dynamic attribute is a value, such as a greeting, that the codebook defines for the participant. name is the dynamic attribute's name.",
  },
  endpointRule: {
    id: 'architect.codebook.usage.endpointRule',
    defaultMessage: 'Used in the allowed connections of "{name}"',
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
 * `collectEntityTypeReferences` (node/edge types) emit exactly this, so both
 * usage columns are described by one function.
 */
type UsageHit = {
  path: readonly (string | number)[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const entryOf = (record: unknown, key: string): unknown =>
  isRecord(record) && Object.hasOwn(record, key) ? record[key] : undefined;

/**
 * The keys of an entity type's definitions (`codebookDefinitionsOf`: its
 * Label, then its dynamic attributes by id) whose text reads the condition or
 * the use of a function `id` of the type: directly, through a condition's
 * function rule, or through a function that reads another function's result.
 * Read leniently.
 */
const definitionsReading = (
  entityDefinition: unknown,
  part: 'conditions' | 'functions',
  id: string,
): string[] => {
  const conditions = entryOf(entityDefinition, 'conditions');
  const functions = entryOf(entityDefinition, 'functions');

  const reads = (definition: unknown): boolean => {
    const seenConditions = new Set<string>();
    const seenFunctions = new Set<string>();
    const readFunction = (functionId: string): boolean => {
      if (seenFunctions.has(functionId)) return false;
      seenFunctions.add(functionId);
      if (part === 'functions' && functionId === id) return true;
      const input = entryOf(entryOf(functions, functionId), 'value');
      return typeof input === 'string' && readName(input);
    };
    const readCondition = (conditionId: string): boolean => {
      if (seenConditions.has(conditionId)) return false;
      seenConditions.add(conditionId);
      if (part === 'conditions' && conditionId === id) return true;
      const rules = entryOf(entryOf(conditions, conditionId), 'rules');
      return (Array.isArray(rules) ? rules : []).some((rule) => {
        if (entryOf(rule, 'type') !== 'function') return false;
        const functionId = entryOf(entryOf(rule, 'options'), 'function');
        return typeof functionId === 'string' && readFunction(functionId);
      });
    };
    const readName = (name: string): boolean => {
      const parsed = parseDynamicValueName(name);
      if (parsed?.kind === 'condition') {
        return readCondition(parsed.conditionId);
      }
      if (parsed?.kind === 'function') return readFunction(parsed.id);
      return false;
    };
    return dynamicAttributeValueNames(definition).some(readName);
  };

  return Object.entries(codebookDefinitionsOf(entityDefinition)).flatMap(
    ([key, definition]) => (reads(definition) ? [key] : []),
  );
};

/**
 * The keys of the definitions (a Label, a dynamic attribute) of an entity
 * type that a reference within the type belongs to: the definition that it is
 * written in, or every one that reads the condition or the use of a function
 * that it is written in. None for a reference anywhere else in the type.
 */
const definitionKeysAt = (
  entityDefinition: unknown,
  part: string | number | undefined,
  partId: string | number | undefined,
): string[] => {
  if (part === 'label') return [LABEL_DEFINITION_KEY];
  if (typeof partId !== 'string') return [];
  if (part === 'dynamicAttributes') return [partId];
  return part === 'conditions' || part === 'functions'
    ? definitionsReading(entityDefinition, part, partId)
    : [];
};

/**
 * The names of the attributes that each Label and dynamic attribute reads: in
 * its text, or through a condition or the use of a function in it. Keyed by
 * the entity type (`ego`, or `<entity>-<type id>`) and the definition's key,
 * separated by a null character.
 */
export const getDefinitionAttributes = createSelector(
  [getCodebook, getEntityAttributeHits],
  (codebook, hits): ReadonlyMap<string, ReadonlySet<string>> => {
    const read = new Map<string, Set<string>>();
    if (!codebook) return read;
    const variables = getAllVariablesByUUID(codebook);
    for (const { path, variableId } of hits) {
      if (path[0] !== 'codebook') continue;
      const entity = path[1];
      if (entity !== 'ego' && entity !== 'node' && entity !== 'edge') continue;
      const typeId = entity === 'ego' ? undefined : String(path[2]);
      const [part, partId] = path.slice(entity === 'ego' ? 2 : 3);
      const definition =
        entity === 'ego'
          ? codebook.ego
          : entryOf(codebook[entity], typeId ?? '');
      const owner = typeId === undefined ? entity : `${entity}-${typeId}`;
      for (const key of definitionKeysAt(definition, part, partId)) {
        const names = read.get(`${owner}\u0000${key}`) ?? new Set();
        names.add(variables[variableId]?.name ?? variableId);
        read.set(`${owner}\u0000${key}`, names);
      }
    }
    return read;
  },
);

/** The wording for a use in a Label or dynamic attribute of an entity type. */
export const describeDefinition = (
  entity: string,
  entityDefinition: unknown,
  key: string,
  intl: IntlShape,
): string => {
  const unknown = () => intl.formatMessage(extraMessages.unknown);
  const typeName = entryOf(entityDefinition, 'name');
  const type = typeof typeName === 'string' ? typeName : unknown();
  if (key === LABEL_DEFINITION_KEY) {
    return intl.formatMessage(extraMessages.label, { type });
  }
  const dynamicAttributeName = entryOf(
    entryOf(entryOf(entityDefinition, 'dynamicAttributes'), key),
    'name',
  );
  const name =
    typeof dynamicAttributeName === 'string' ? dynamicAttributeName : unknown();
  return entity === 'ego'
    ? intl.formatMessage(extraMessages.egoDynamicAttribute, { name })
    : intl.formatMessage(extraMessages.dynamicAttribute, { name, type });
};

/** The parts of an entity type's definition that are its own text. */
const isCodebookTextPart = (part: unknown): boolean =>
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
 * A codebook entity type's own text — a node type's Label and each dynamic
 * attribute — is named by what it is, including when it reads an attribute
 * through one of the type's conditions or uses of a function.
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
  // By entity, type and definition key, so one Label or dynamic attribute
  // that reads an attribute in several places is named once.
  const codebookTextUses = new Map<string, string>();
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
      // An ego definition has no type segment, so the reference sites are:
      //   codebook.ego.variables.<owner>.validation.<rule>
      //   codebook.<entity>.<typeId>.variables.<owner>.validation.<rule>
      //   codebook.node.<typeId>.shape.dynamic.variable
      //   codebook.node.<typeId>.label.<locale>
      //   codebook.<entity>[.<typeId>].dynamicAttributes.<id>.text.<locale>
      //   codebook.<entity>[.<typeId>].conditions.<id>.…
      //   codebook.<entity>[.<typeId>].functions.<id>.value
      const entity = path[1];
      const isEgo = entity === 'ego';
      const typeId =
        !isEgo && typeof path[2] === 'string' ? path[2] : undefined;
      const withinDefinition = isEgo ? path.slice(2) : path.slice(3);
      const entityDefinition = isEgo
        ? codebook?.ego
        : entity === 'node' || entity === 'edge'
          ? entryOf(codebook?.[entity], typeId ?? '')
          : undefined;
      const part = withinDefinition[0];
      const partId = withinDefinition[1];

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

      const keys = definitionKeysAt(entityDefinition, part, partId);
      if (keys.length > 0 && typeof entity === 'string') {
        for (const key of keys) {
          codebookTextUses.set(
            `${entity}\u0000${typeId ?? ''}\u0000${key}`,
            describeDefinition(entity, entityDefinition, key, intl),
          );
        }
        continue;
      }

      // Apart from its own text (its dynamic attributes, conditions and
      // functions, described above), an edge type names a node type only in
      // its allowed connections.
      if (entity === 'edge' && !isCodebookTextPart(part)) {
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

  const codebookTextWithMeta: UsageMeta[] = [
    ...new Set(codebookTextUses.values()),
  ].map((label) => ({ label }));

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
    codebookTextWithMeta.length === 0 &&
    endpointRulesWithMeta.length === 0
      ? [{ label: intl.formatMessage(extraMessages.elsewhere) }]
      : [];

  return [
    ...stageVariablesWithMeta,
    ...codebookVariablesWithMeta,
    ...shapeMappingsWithMeta,
    ...codebookTextWithMeta,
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
  /** The type's codebook entry, whose Label and dynamic attributes are listed. */
  definition: NodeDefinition | EdgeDefinition | EgoDefinition;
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
    definition: entityType,
  };
};
