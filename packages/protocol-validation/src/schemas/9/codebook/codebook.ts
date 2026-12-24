import { z } from 'zod';

import {
  CodebookNameSchema,
  findLayoutExportColumnConflicts,
  normalizeForComparison,
} from '@codaco/shared-consts';

import {
  type ExportedAttribute,
  exportedAttributes,
  type ExportedAttributesCodebook,
  type ExportedAttributesScope,
} from '../../../utils/exportedAttributes.ts';
import {
  findDuplicateName,
  getAllEntityNames,
} from '../../../utils/validation-helpers.ts';
import {
  codebookRecord,
  EntityTypeIdSchema,
  VariableIdSchema,
} from '../codebook-ids.ts';
import {
  type EdgeDefinition,
  EdgeDefinitionSchema,
  type EgoDefinition,
  EgoDefinitionSchema,
  type InterviewDefinition,
  InterviewDefinitionSchema,
  type NodeDefinition,
  NodeDefinitionSchema,
} from './definitions.ts';

/**
 * The name that a node's Label has in text (`<role>_label`) and in GraphML,
 * which no dynamic attribute of a node type may take.
 */
const LABEL_NAME = 'label';

/** Each owner of attributes, as a problem with a name refers to it. */
const OWNER_NAMES: Readonly<Record<ExportedAttribute['owner'], string>> = {
  node: 'this node type',
  edge: 'this edge type',
  ego: 'the participant',
  interview: 'the interview',
};

/** Where the dynamic attributes of an owner in `scope` are in the codebook. */
const dynamicAttributesPath = (
  scope: ExportedAttributesScope,
  owner: ExportedAttribute['owner'],
): (string | number)[] => [
  ...(scope.entity === 'ego' ? [owner] : [scope.entity, scope.type]),
  'dynamicAttributes',
];

/**
 * Refuses a dynamic attribute whose name another attribute or dynamic
 * attribute that is exported with it has (`exportedAttributes`: those of its
 * entity type, or of the participant and the interview together), or, on a
 * node type, the name of its Label. Names are compared as a researcher reads
 * them (NFC, ignoring case). Two ordinary attributes are compared exactly, by
 * their own check: protocols that contain both `gender` and `GENDER` exist,
 * and could not be migrated if this check refused them.
 */
const checkDynamicAttributeNames = (
  codebook: ExportedAttributesCodebook,
  scope: ExportedAttributesScope,
  ctx: z.RefinementCtx,
) => {
  const seen = new Map<string, ExportedAttribute>();
  for (const attribute of exportedAttributes(codebook, scope)) {
    const { id, name, owner, dynamic } = attribute;
    const key = normalizeForComparison(name);
    const other = seen.get(key);
    if (other === undefined) seen.set(key, attribute);
    if (!dynamic) continue;
    const reserved =
      scope.entity === 'node' && key === normalizeForComparison(LABEL_NAME);
    if (!reserved && other === undefined) continue;
    const owners =
      other === undefined || other.owner === owner
        ? OWNER_NAMES[owner]
        : `${OWNER_NAMES[other.owner]} or ${OWNER_NAMES[owner]}`;
    const named =
      other === undefined
        ? ''
        : `${
            !other.dynamic
              ? 'an attribute'
              : other.owner === owner
                ? 'another dynamic attribute'
                : 'a dynamic attribute'
          } of ${OWNER_NAMES[other.owner]}`;
    ctx.addIssue({
      code: 'custom',
      message: reserved
        ? `The name "${name}" is used for the label of the node type. Choose another name.`
        : `"${name}" is already the name of ${named}. Give the dynamic attribute a name that no attribute or other dynamic attribute of ${owners} has.`,
      path: [...dynamicAttributesPath(scope, owner), id, 'name'],
    });
  }
};

/**
 * A layout: positions on a canvas, which every node a stage places is given
 * under the layout's id. Shared by every node type such a stage includes.
 */
export const LayoutDefinitionSchema = z.strictObject({
  name: CodebookNameSchema,
});

export type LayoutDefinition = z.infer<typeof LayoutDefinitionSchema>;

export const CodebookSchema = z
  .strictObject({
    node: codebookRecord(
      EntityTypeIdSchema,
      NodeDefinitionSchema,
      'node type',
    ).optional(),
    edge: codebookRecord(
      EntityTypeIdSchema,
      EdgeDefinitionSchema,
      'edge type',
    ).optional(),
    ego: EgoDefinitionSchema.optional(),
    // Stored only when it has content.
    interview: InterviewDefinitionSchema.optional(),
    // A layout id is a variable id: positions are stored on each node under it.
    layouts: codebookRecord(
      VariableIdSchema,
      LayoutDefinitionSchema,
      'layout',
    ).optional(),
  })
  .superRefine((codebook, ctx) => {
    // Check for duplicate entity names across all entity types
    const entityNames = getAllEntityNames(codebook);
    const duplicateEntityName = findDuplicateName(entityNames);
    if (duplicateEntityName) {
      ctx.addIssue({
        code: 'custom' as const,
        message: `Two node or edge types are called "${duplicateEntityName}". Each type needs a name of its own.`,
        path: [],
      });
    }

    // Variable record keys must be unique across all entity types. The
    // interview flattens every entity's variables into a single key->variable
    // map, so a key reused under a different entity type silently overwrites the
    // other entity's definition and resolves to the wrong type at runtime.
    // Layout ids join them, since positions are stored on nodes beside
    // their variables, under the layout's id; and so do the ids of dynamic
    // attributes, which rules name in the same way as an attribute's, and
    // whose values an export writes beside the attributes.
    const layoutKeys = new Set(Object.keys(codebook.layouts ?? {}));
    const seenRecordKeys = new Set<string>();
    const collectKeys = (variables?: Record<string, unknown>) => {
      if (!variables) {
        return;
      }
      for (const key of Object.keys(variables)) {
        if (layoutKeys.has(key)) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Attribute record key "${key}" is also the id of a layout`,
            path: [],
          });
        } else if (seenRecordKeys.has(key)) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `Attribute record key "${key}" is reused across entity types`,
            path: [],
          });
        }
        seenRecordKeys.add(key);
      }
    };

    Object.values(codebook.node ?? {}).forEach((entity) =>
      collectKeys(entity.variables),
    );
    Object.values(codebook.edge ?? {}).forEach((entity) =>
      collectKeys(entity.variables),
    );
    collectKeys(codebook.ego?.variables);

    const scopes: ExportedAttributesScope[] = [
      ...(['node', 'edge'] as const).flatMap((entity) =>
        Object.keys(codebook[entity] ?? {}).map((type) => ({ entity, type })),
      ),
      { entity: 'ego' },
    ];
    for (const scope of scopes) {
      for (const { id, name, owner, dynamic } of exportedAttributes(
        codebook,
        scope,
      )) {
        if (!dynamic) continue;
        if (layoutKeys.has(id) || seenRecordKeys.has(id)) {
          ctx.addIssue({
            code: 'custom' as const,
            message: `The id of the dynamic attribute "${name}" is also the id of ${layoutKeys.has(id) ? 'a layout' : 'another attribute or dynamic attribute'}. Every id in the codebook must be unique.`,
            path: [...dynamicAttributesPath(scope, owner), id],
          });
        }
        seenRecordKeys.add(id);
      }
      checkDynamicAttributeNames(codebook, scope, ctx);
    }

    findLayoutNameProblems(codebook, ctx);

    for (const [nodeType, definition] of Object.entries(codebook.node ?? {})) {
      for (const [name, layoutId] of Object.entries(
        definition.rosterLayoutNames ?? {},
      )) {
        if (layoutKeys.has(layoutId)) continue;
        ctx.addIssue({
          code: 'custom' as const,
          message: `Node type "${definition.name}" gives the roster name "${name}" to layout "${layoutId}", which is not defined in the codebook`,
          path: ['node', nodeType, 'rosterLayoutNames', name],
        });
      }
    }

    const nodeTypeName = (type: string) =>
      Object.hasOwn(codebook.node ?? {}, type)
        ? (codebook.node?.[type]?.name ?? type)
        : type;
    for (const [edgeType, definition] of Object.entries(codebook.edge ?? {})) {
      const seenRules = new Set<string>();
      definition.endpointRules?.forEach((rule, ruleIndex) => {
        for (const end of ['sourceType', 'targetType'] as const) {
          if (!Object.hasOwn(codebook.node ?? {}, rule[end])) {
            ctx.addIssue({
              code: 'custom' as const,
              message: `Edge type "${definition.name}" has a connection rule naming node type "${rule[end]}", which does not exist.`,
              path: ['edge', edgeType, 'endpointRules', ruleIndex, end],
            });
          }
        }
        const pair = [rule.sourceType, rule.targetType];
        const key = JSON.stringify(
          definition.directed ? pair : pair.toSorted(),
        );
        if (seenRules.has(key)) {
          const source = nodeTypeName(rule.sourceType);
          const target = nodeTypeName(rule.targetType);
          ctx.addIssue({
            code: 'custom' as const,
            message: definition.directed
              ? `Edge type "${definition.name}" allows connections from "${source}" to "${target}" more than once.`
              : `Edge type "${definition.name}" allows connections between "${source}" and "${target}" more than once.`,
            path: ['edge', edgeType, 'endpointRules', ruleIndex],
          });
        }
        seenRules.add(key);
      });
    }
  });

export type Codebook = z.infer<typeof CodebookSchema>;

/** An attribute of a node type, as a problem with a layout refers to it. */
const attributeKind = (attribute: ExportedAttribute | undefined): string =>
  attribute?.dynamic === true ? 'dynamic attribute' : 'attribute';

/**
 * A layout's name is unique among layouts and is never the name of a node
 * type's attribute or dynamic attribute, and none of the columns an export
 * writes for it (see `findLayoutExportColumnConflicts`) is a column that one
 * of those or another layout writes: a layout's positions are exported as
 * columns of every node type that has it.
 */
const findLayoutNameProblems = (
  codebook: Pick<z.infer<typeof CodebookSchema>, 'node' | 'layouts'>,
  ctx: z.RefinementCtx,
) => {
  const layouts = codebook.layouts ?? {};
  const nodeTypes = codebook.node ?? {};
  const attributesByType = Object.fromEntries(
    Object.keys(nodeTypes).map((type) => [
      type,
      Object.fromEntries(
        exportedAttributes(codebook, { entity: 'node', type }).map(
          (attribute) => [attribute.id, attribute],
        ),
      ),
    ]),
  );
  const seenNames = new Set<string>();
  for (const [layoutId, { name }] of Object.entries(layouts)) {
    const path = ['layouts', layoutId, 'name'];
    const comparable = normalizeForComparison(name);
    if (seenNames.has(comparable)) {
      ctx.addIssue({
        code: 'custom' as const,
        message: `Duplicate layout name "${name}"`,
        path,
      });
    }
    seenNames.add(comparable);
    for (const [type, definition] of Object.entries(nodeTypes)) {
      const attribute = Object.values(attributesByType[type] ?? {}).find(
        (candidate) => normalizeForComparison(candidate.name) === comparable,
      );
      if (attribute !== undefined) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Layout "${name}" has the name of the ${attributeKind(attribute)} "${attribute.name}" of node type "${definition.name}"`,
          path,
        });
      }
    }
  }
  for (const { layoutId, conflict } of findLayoutExportColumnConflicts(
    layouts,
    attributesByType,
  )) {
    const layoutName = layouts[layoutId]?.name ?? layoutId;
    const columnOf = (nodeType: string, attributeName: string) => {
      const attribute = Object.values(attributesByType[nodeType] ?? {}).find(
        ({ name }) => name === attributeName,
      );
      return `the ${attributeKind(attribute)} "${attributeName}" of node type "${nodeTypes[nodeType]?.name ?? nodeType}"`;
    };
    const clashesWith =
      conflict.kind === 'reserved'
        ? `the export's own column "${conflict.reservedColumn}"`
        : conflict.kind === 'own'
          ? `its own column "${conflict.otherColumn}"`
          : conflict.sibling.nodeType === undefined
            ? `the layout "${conflict.sibling.name}"`
            : columnOf(conflict.sibling.nodeType, conflict.sibling.name);
    ctx.addIssue({
      code: 'custom' as const,
      message: `Layout "${layoutName}" would be exported to a column called "${conflict.column}", which ${clashesWith} is also exported to`,
      path: ['layouts', layoutId, 'name'],
    });
  }
};

/**
 * A structural view of {@link Codebook} that relaxes each entity definition's
 * strict requirements (a node's `name`/`color`/`shape`, an edge's `name`).
 *
 * Consumers that assemble or receive a codebook before it is schema-validated,
 * such as synthetic network generation and the walk of what the codebook's
 * definitions read, need to accept these partially-populated codebooks.
 * Deriving the per-entity shapes from the canonical definitions with `Partial`
 * (rather than re-describing them structurally) keeps the `variables` typing in
 * lock-step with the schema.
 */
export type StructuralCodebook = {
  node?: Record<string, Partial<NodeDefinition>>;
  edge?: Record<string, Partial<EdgeDefinition>>;
  ego?: Partial<EgoDefinition>;
  interview?: InterviewDefinition;
  layouts?: Record<string, LayoutDefinition>;
};
