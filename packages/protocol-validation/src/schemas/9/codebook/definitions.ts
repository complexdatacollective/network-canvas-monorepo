import { z } from 'zod';

import { CodebookNameSchema } from '@codaco/shared-consts';

import { assetReference } from '../asset-reference.ts';
import {
  EdgeColorReferenceSchema,
  NodeColorReferenceSchema,
  type EdgeColorReference,
  type NodeColorReference,
} from '../color-reference.ts';
import { ConditionsSchema } from '../conditions.ts';
import { CodebookDynamicAttributesSchema } from '../dynamic-attributes.ts';
import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { entityTypeReference } from '../entity-type-reference.ts';
import { FunctionsSchema } from '../functions.ts';
import { layoutReference } from '../layout-reference.ts';
import {
  EdgeVariablesSchema,
  EgoVariablesSchema,
  VariablesSchema,
} from '../variables/index.ts';
import { CodebookTextSchema } from './label.ts';

export type NodeColor = NodeColorReference;

export const NodeShapes = ['circle', 'square', 'diamond'] as const;
export type NodeShape = (typeof NodeShapes)[number];

const CUSTOM_SHAPE_PREFIX = 'custom:';
const CustomShapeIdSchema = z.string().regex(/^[A-Za-z0-9_-]+$/, {
  message:
    'A custom shape id may contain only letters, digits, hyphens and underscores',
});

const NodeShapeReferenceSchema = z.union([
  z.enum(NodeShapes),
  z.templateLiteral([CUSTOM_SHAPE_PREFIX, CustomShapeIdSchema]),
]);
export type NodeShapeReference = z.infer<typeof NodeShapeReferenceSchema>;

export const isCustomShapeReference = (
  reference: NodeShapeReference,
): reference is `custom:${string}` => reference.startsWith(CUSTOM_SHAPE_PREFIX);

export const getCustomShapeId = (reference: `custom:${string}`) =>
  reference.slice(CUSTOM_SHAPE_PREFIX.length);

/** What a shape reference resolves to: a built-in shape, or the SVG text of a
 *  custom shape's drawing. */
export type ResolvedNodeShape = NodeShape | { svg: string };

/** Resolves a codebook shape reference. `customShapes` is the node type's
 *  codebook entries, each naming the asset that holds its drawing, and
 *  `shapeSvgs` maps those asset ids to the drawing's SVG text. A `custom:<id>`
 *  that the node type does not define, or whose drawing is not in `shapeSvgs`,
 *  falls back to 'circle'. */
export function resolveNodeShapeReference(
  reference: NodeShapeReference | undefined,
  customShapes: Readonly<Record<string, { asset: string }>> | undefined,
  shapeSvgs: Readonly<Record<string, string>>,
): ResolvedNodeShape {
  if (reference === undefined) return 'circle';
  if (!isCustomShapeReference(reference)) return reference;
  const id = getCustomShapeId(reference);
  // Own entries only: an id such as `constructor` must not reach the
  // prototype.
  const custom =
    customShapes && Object.hasOwn(customShapes, id)
      ? customShapes[id]
      : undefined;
  const svg =
    custom && Object.hasOwn(shapeSvgs, custom.asset)
      ? shapeSvgs[custom.asset]
      : undefined;
  return typeof svg === 'string' ? { svg } : 'circle';
}

const CustomNodeShapeSchema = z.strictObject({
  name: z.string().refine((value) => value.trim() !== '', {
    message: 'A custom shape name cannot be blank',
  }),
  asset: assetReference(),
});
export type CustomNodeShape = z.infer<typeof CustomNodeShapeSchema>;

const CustomShapesSchema = z
  .record(CustomShapeIdSchema, CustomNodeShapeSchema)
  .superRefine((shapes, ctx) => {
    const seen = new Set<string>();
    for (const [id, shape] of Object.entries(shapes)) {
      const key = shape.name.trim().toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          message: `Custom shape names must be unique within a node type, but "${shape.name.trim()}" is used more than once`,
          path: [id, 'name'],
        });
      }
      seen.add(key);
    }
  });

const DiscreteShapeMappingSchema = z.strictObject({
  variable: entityAttributeReference({ subject: 'owningVariable' }),
  type: z.literal('discrete'),
  map: z
    .array(
      z.strictObject({
        value: z.union([z.string(), z.number(), z.boolean()]),
        shape: NodeShapeReferenceSchema,
      }),
    )
    .refine(
      (items) => {
        const values = items.map((item) => JSON.stringify(item.value));
        return new Set(values).size === values.length;
      },
      { message: 'Each value can have only one shape.' },
    ),
});

const BreakpointShapeMappingSchema = z.strictObject({
  variable: entityAttributeReference({ subject: 'owningVariable' }),
  type: z.literal('breakpoints'),
  thresholds: z
    .array(
      z.strictObject({
        value: z.number(),
        shape: NodeShapeReferenceSchema,
      }),
    )
    .min(1)
    .max(2)
    .refine(
      (items) =>
        items.every(
          (item, i, arr) =>
            i === 0 ||
            item.value > (arr[i - 1]?.value ?? Number.NEGATIVE_INFINITY),
        ),
      {
        message:
          'The ranges of values for shapes must start at different values, in order from the smallest.',
      },
    ),
});

const ShapeMappingSchema = z.union([
  DiscreteShapeMappingSchema,
  BreakpointShapeMappingSchema,
]);

const ShapeSchema = z.strictObject({
  default: NodeShapeReferenceSchema,
  dynamic: ShapeMappingSchema.optional(),
});

/**
 * The dynamic attributes of an owner (an entity type, the participant or the
 * interview), and what they, and a node type's own Label, name, by id: the
 * conditions that choose between cases of a value or versions of the Label
 * (see `conditions.ts`), and the uses of functions that they read (see
 * `functions.ts`). Those of an entity type are about the entity itself, named
 * by its role (`node`, `edge`, `ego`).
 */
const ownDefinitions = {
  dynamicAttributes: CodebookDynamicAttributesSchema.optional(),
  conditions: ConditionsSchema.optional(),
  functions: FunctionsSchema.optional(),
};

const NodeDefinitionSchema = z.strictObject({
  name: CodebookNameSchema,
  icon: z.string().optional(),
  variables: VariablesSchema.optional(),
  color: NodeColorReferenceSchema,
  customShapes: CustomShapesSchema.optional(),
  shape: ShapeSchema,
  /**
   * The Label: the translatable string that labels each node of this type,
   * wherever one is shown during the interview (see `label.ts`). Written with the starting Label when the type is created
   * (`withDefaultNodeLabel`, see `default-node-label.ts`), and never
   * removed.
   */
  label: CodebookTextSchema,
  ...ownDefinitions,
  /**
   * Names that a roster file of this node type may use for a layout, each
   * with the id of the layout it names, read before the layouts' own names.
   * The migration from schema 8 writes one for each layout variable of the
   * type that became a layout with another name, so a roster file written
   * for the schema 8 protocol still names the layout of its own node type.
   */
  rosterLayoutNames: z.record(z.string().min(1), layoutReference()).optional(),
});

export { NodeDefinitionSchema };
export type NodeDefinition = z.infer<typeof NodeDefinitionSchema>;

/**
 * A node type definition, as the codebook or a host's section stores it,
 * without the roster names that it gives the layout `layoutId`, which go with
 * the layout. The definition itself when it gives the layout none.
 */
export const withoutRosterLayoutNamesOf = <
  T extends Readonly<Record<string, unknown>>,
>(
  definition: T,
  layoutId: string,
): T | Omit<T, 'rosterLayoutNames'> => {
  const { rosterLayoutNames, ...rest } = definition;
  if (
    typeof rosterLayoutNames !== 'object' ||
    rosterLayoutNames === null ||
    Array.isArray(rosterLayoutNames)
  ) {
    return definition;
  }
  const names = Object.entries(rosterLayoutNames);
  const kept = names.filter(([, id]) => id !== layoutId);
  if (kept.length === names.length) return definition;
  return kept.length === 0
    ? rest
    : { ...rest, rosterLayoutNames: Object.fromEntries(kept) };
};

export type EdgeColor = EdgeColorReference;

/**
 * A pair of node types an edge type may connect: source then target for a
 * directed type, an unordered pair for an undirected one. The same type on
 * both ends allows two different nodes of that type.
 */
const EndpointRuleSchema = z.strictObject({
  sourceType: entityTypeReference({ entity: 'node' }),
  targetType: entityTypeReference({ entity: 'node' }),
});

export type EndpointRule = z.infer<typeof EndpointRuleSchema>;

const EdgeDefinitionSchema = z.strictObject({
  name: CodebookNameSchema,
  color: EdgeColorReferenceSchema.optional(),
  variables: EdgeVariablesSchema.optional(),
  ...ownDefinitions,
  // Stored only when true: an undirected type carries no `directed` key.
  directed: z.literal(true).optional(),
  // Absent means any two nodes may connect.
  endpointRules: z.array(EndpointRuleSchema).min(1).optional(),
});

export { EdgeDefinitionSchema };
export type EdgeDefinition = z.infer<typeof EdgeDefinitionSchema>;

const EgoDefinitionSchema = z.strictObject({
  variables: EgoVariablesSchema.optional(),
  ...ownDefinitions,
});

export { EgoDefinitionSchema };
export type EgoDefinition = z.infer<typeof EgoDefinitionSchema>;

/**
 * The interview's own dynamic attributes: values that belong to no one in it,
 * such as how many nodes there are. The interview is not an entity: it has no
 * attributes that a participant answers.
 */
export const InterviewDefinitionSchema = z.strictObject(ownDefinitions);
export type InterviewDefinition = z.infer<typeof InterviewDefinitionSchema>;

export const EntityDefinition = z.union([
  NodeDefinitionSchema,
  EdgeDefinitionSchema,
  EgoDefinitionSchema,
]);

export type EntityDefinition = z.infer<typeof EntityDefinition>;

type AllKeys<T> = T extends unknown ? keyof T : never;
export type NodeDefinitionKeys = AllKeys<NodeDefinition>;
export type EdgeDefinitionKeys = AllKeys<EdgeDefinition>;
export type EgoDefinitionKeys = AllKeys<EgoDefinition>;
export type EntityDefinitionKeys = AllKeys<EntityDefinition>;
