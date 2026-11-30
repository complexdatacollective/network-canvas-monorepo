import { z } from 'zod';

import { normalizeForComparison } from '@codaco/shared-consts';

import {
  findDuplicateName,
  getAllEntityNames,
} from '../../../utils/validation-helpers.ts';
import { codebookRecord, EntityTypeIdSchema } from '../codebook-ids.ts';
import {
  type CodebookDynamicAttributes,
  dynamicAttributeVersions,
  isInterfaceTextWording,
} from '../dynamic-attributes.ts';
import {
  type EdgeDefinition,
  EdgeDefinitionSchema,
  type EgoDefinition,
  EgoDefinitionSchema,
  type NodeDefinition,
  NodeDefinitionSchema,
} from './definitions.ts';

/** The name that every node type's Label has, which no other may take. */
const LABEL_NAME = 'Label';

type NamedEntityDefinition = Readonly<{
  variables?: Readonly<Record<string, Readonly<{ name: string }>>>;
  dynamicAttributes?: Readonly<Record<string, Readonly<{ name: string }>>>;
}>;

/**
 * Refuses a dynamic attribute whose name another attribute or dynamic
 * attribute of the same entity type has, or, on a node type, the name of its
 * Label. Names are compared as a researcher reads them (NFC, ignoring case):
 * text shows a dynamic attribute by its name, beside the type's attributes.
 * Attributes are named uniquely among themselves by their own check.
 */
const checkDynamicAttributeNames = (
  definition: NamedEntityDefinition,
  entity: 'node' | 'edge' | 'ego',
  path: readonly (string | number)[],
  ctx: z.RefinementCtx,
) => {
  const owner =
    entity === 'node'
      ? 'this node type'
      : entity === 'edge'
        ? 'this edge type'
        : 'the participant';
  const variableNames = new Set(
    Object.values(definition.variables ?? {}).map((variable) =>
      normalizeForComparison(variable.name),
    ),
  );
  const seen = new Set<string>();
  for (const [id, dynamicAttribute] of Object.entries(
    definition.dynamicAttributes ?? {},
  )) {
    const { name } = dynamicAttribute;
    const key = normalizeForComparison(name);
    const message =
      entity === 'node' && key === normalizeForComparison(LABEL_NAME)
        ? `A dynamic attribute cannot be called "${name}": every node type already has a dynamic attribute called ${LABEL_NAME}.`
        : variableNames.has(key)
          ? `"${name}" is already the name of an attribute of ${owner}. Give the dynamic attribute a name that no attribute or other dynamic attribute of ${owner} has.`
          : seen.has(key)
            ? `"${name}" is already the name of another dynamic attribute of ${owner}. Give the dynamic attribute a name that no attribute or other dynamic attribute of ${owner} has.`
            : undefined;
    seen.add(key);
    if (message !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message,
        path: [...path, 'dynamicAttributes', id, 'name'],
      });
    }
  }
};

/**
 * Refuses a version of an edge type's or the participant's dynamic attribute
 * that shows a node's number ("Node {number}"): only a node has one.
 */
const checkNodeNumberWording = (
  dynamicAttributes: CodebookDynamicAttributes | undefined,
  entity: 'edge' | 'ego',
  path: readonly (string | number)[],
  ctx: z.RefinementCtx,
) => {
  for (const [id, dynamicAttribute] of Object.entries(
    dynamicAttributes ?? {},
  )) {
    for (const version of dynamicAttributeVersions(dynamicAttribute)) {
      if (isInterfaceTextWording(version.wording)) {
        ctx.addIssue({
          code: 'custom',
          message: `Only a node type’s Label and dynamic attributes can show a node’s number, and ${
            entity === 'edge' ? 'an edge' : 'the participant'
          } has none. Give this version other wording.`,
          path: [...path, 'dynamicAttributes', id, ...version.path],
        });
      }
    }
  }
};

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
  })
  .superRefine((codebook, ctx) => {
    // Check for duplicate entity names across all entity types
    const entityNames = getAllEntityNames(codebook);
    const duplicateEntityName = findDuplicateName(entityNames);
    if (duplicateEntityName) {
      ctx.addIssue({
        code: 'custom' as const,
        message: `Duplicate entity name "${duplicateEntityName}"`,
        path: [],
      });
    }

    // Variable record keys must be unique across all entity types. The
    // interview flattens every entity's variables into a single key->variable
    // map, so a key reused under a different entity type silently overwrites the
    // other entity's definition and resolves to the wrong type at runtime.
    const seenRecordKeys = new Set<string>();
    const collectKeys = (variables?: Record<string, unknown>) => {
      if (!variables) {
        return;
      }
      for (const key of Object.keys(variables)) {
        if (seenRecordKeys.has(key)) {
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

    for (const [type, definition] of Object.entries(codebook.node ?? {})) {
      checkDynamicAttributeNames(definition, 'node', ['node', type], ctx);
    }
    for (const [type, definition] of Object.entries(codebook.edge ?? {})) {
      checkDynamicAttributeNames(definition, 'edge', ['edge', type], ctx);
      checkNodeNumberWording(
        definition.dynamicAttributes,
        'edge',
        ['edge', type],
        ctx,
      );
    }
    if (codebook.ego !== undefined) {
      checkDynamicAttributeNames(codebook.ego, 'ego', ['ego'], ctx);
      checkNodeNumberWording(
        codebook.ego.dynamicAttributes,
        'ego',
        ['ego'],
        ctx,
      );
    }
  });

export type Codebook = z.infer<typeof CodebookSchema>;

/**
 * A structural view of {@link Codebook} that relaxes each entity definition's
 * strict requirements (a node's `name`/`color`/`shape`, an edge's `name`).
 *
 * Consumers that assemble or receive a codebook before it is schema-validated —
 * e.g. synthetic network generation, which only ever reads each entity's
 * `variables` — need to accept these partially-populated codebooks. Deriving the
 * per-entity shapes from the canonical definitions with `Partial` (rather than
 * re-describing them structurally) keeps the `variables` typing in lock-step
 * with the schema.
 */
export type StructuralCodebook = {
  node?: Record<string, Partial<NodeDefinition>>;
  edge?: Record<string, Partial<EdgeDefinition>>;
  ego?: Partial<EgoDefinition>;
};
