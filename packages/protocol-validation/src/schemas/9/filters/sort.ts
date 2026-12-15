import { z } from 'zod';

import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { entityTypeReference } from '../entity-type-reference.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

/**
 * The magic sort property meaning "the order the entities were nominated in"
 * rather than any attribute. Legal in every prompt-level sort rule and in the
 * roster's stage-level sort order, so it is never a codebook reference.
 */
export const NOMINATION_ORDER_SORT_KEY = '*';

/**
 * The magic sort property meaning "the node's type" rather than any
 * attribute, legal in a sort order over several node types. Codebook
 * variable ids are UUIDs, so it can never name a variable.
 */
export const NODE_TYPE_SORT_KEY = '@type';

const SortDirectionSchema = z.enum(['asc', 'desc']);

/**
 * The option values of a categorical or ordinal attribute, in the order a
 * sort rule puts them. Values it does not list sort after the listed ones.
 */
const SortValueOrderSchema = z.array(z.union([z.string(), z.number()]));

/**
 * A sort key. Tagged as an entity-attribute reference so that a variable used
 * ONLY as a sort key is still discoverable as "in use" — before this tag the
 * sort key was the one variable path Architect had to collect by hand, in a
 * second key format its own usage display could not parse, which is how a
 * variable came to be undeletable with a blank "Used In" cell (#1392).
 *
 * `existence: 'unchecked'` because the interview runtime deliberately
 * tolerates a property with no matching variable definition (see
 * `processProtocolSortRule`). Collecting without existence-checking keeps
 * usage complete without making a protocol that has always worked newly
 * un-openable.
 */
const stageSubjectSortProperty = entityAttributeReference({
  subject: 'stageSubject',
  existence: 'unchecked',
  ignoreValues: [NOMINATION_ORDER_SORT_KEY],
});

/**
 * A sort rule over the nodes of one type: by an attribute (or the order of
 * nomination) in a direction, or by an attribute's values in an order the
 * researcher chose.
 */
export const SortRuleSchema = z.union(
  [
    z.strictObject({
      id: protocolObjectId('sortRule'),
      property: stageSubjectSortProperty,
      direction: SortDirectionSchema,
    }),
    z.strictObject({
      id: protocolObjectId('sortRule'),
      property: stageSubjectSortProperty,
      order: SortValueOrderSchema,
    }),
  ],
  {
    error:
      'A sort rule must name an attribute, and give either a direction ("asc" or "desc") or an order of values.',
  },
);

export type SortRule = z.infer<typeof SortRuleSchema>;

type SortOrderIssue = { path: (string | number)[]; message: string };

// A node type rule's repeated types are reported with the types' names, by
// `findNodeTypeSortingProblems`.
const duplicateOrderValues = (
  rules: readonly (
    | { property: string; order: readonly (string | number)[] }
    | { property: string }
  )[],
): SortOrderIssue[] =>
  rules.flatMap((rule, ruleIndex) => {
    if (!('order' in rule) || rule.property === NODE_TYPE_SORT_KEY) return [];
    const seen = new Set<string>();
    return rule.order.flatMap((value, index): SortOrderIssue[] => {
      const key = String(value);
      const repeated = seen.has(key);
      seen.add(key);
      return repeated
        ? [
            {
              path: [ruleIndex, 'order', index],
              message: `A sort rule lists "${key}" more than once.`,
            },
          ]
        : [];
    });
  });

const addIssues = (issues: SortOrderIssue[], ctx: z.RefinementCtx) => {
  for (const issue of issues) {
    ctx.addIssue({ code: 'custom' as const, ...issue });
  }
};

export const SortOrderSchema = z
  .array(SortRuleSchema)
  .superRefine((rules, ctx) => {
    addIssues(duplicateOrderValues(rules), ctx);
    rules.forEach((rule, index) => {
      if (rule.property !== NODE_TYPE_SORT_KEY) return;
      ctx.addIssue({
        code: 'custom' as const,
        path: [index, 'property'],
        message:
          'Only a stage that shows several node types can sort by node type.',
      });
    });
  });

export type SortOrder = z.infer<typeof SortOrderSchema>;

const typedSortProperty = entityAttributeReference({
  subject: { sibling: 'type', entity: 'node' },
  existence: 'unchecked',
  ignoreValues: [NOMINATION_ORDER_SORT_KEY, NODE_TYPE_SORT_KEY],
});

const sortRuleNodeType = entityTypeReference({ entity: 'node' });

/**
 * A sort rule on a stage that shows several node types. A rule about an
 * attribute names the node type the attribute belongs to, and gives an order
 * only to nodes of that type. Nomination order and node type order apply to
 * every node, so those rules name no type.
 */
export const NodeTypeSortRuleSchema = z.union(
  [
    z.strictObject({
      id: protocolObjectId('sortRule'),
      type: sortRuleNodeType,
      property: typedSortProperty,
      direction: SortDirectionSchema,
    }),
    z.strictObject({
      id: protocolObjectId('sortRule'),
      type: sortRuleNodeType,
      property: typedSortProperty,
      order: SortValueOrderSchema,
    }),
    z.strictObject({
      id: protocolObjectId('sortRule'),
      property: z.literal(NOMINATION_ORDER_SORT_KEY),
      direction: SortDirectionSchema,
    }),
    z.strictObject({
      id: protocolObjectId('sortRule'),
      property: z.literal(NODE_TYPE_SORT_KEY),
      order: z.array(entityTypeReference({ entity: 'node' })),
    }),
  ],
  {
    error:
      'A sort rule must name a node type and one of its attributes, and give either a direction ("asc" or "desc") or an order of values. A sort rule by nomination order names no node type and gives a direction. A sort rule by node type names no node type and gives an order of node types.',
  },
);

export type NodeTypeSortRule = z.infer<typeof NodeTypeSortRuleSchema>;

const isMagicSortKey = (property: string) =>
  property === NOMINATION_ORDER_SORT_KEY || property === NODE_TYPE_SORT_KEY;

export const NodeTypeSortOrderSchema = z
  .array(NodeTypeSortRuleSchema)
  .superRefine((rules, ctx) => {
    addIssues(duplicateOrderValues(rules), ctx);
    let nodeTypeRules = 0;
    rules.forEach((rule, index) => {
      if ('type' in rule && isMagicSortKey(rule.property)) {
        ctx.addIssue({
          code: 'custom' as const,
          path: [index, 'type'],
          message:
            'A sort rule by nomination order or by node type applies to every node, so it cannot name a node type.',
        });
      }
      if (rule.property !== NODE_TYPE_SORT_KEY) return;
      nodeTypeRules += 1;
      if (nodeTypeRules > 1) {
        ctx.addIssue({
          code: 'custom' as const,
          path: [index],
          message: 'A sort order can sort by node type only once.',
        });
      }
    });
  });

/**
 * The sort order of a Name Generator Roster's items. Each sort key is an
 * attribute of the stage's node type that a column of the data file is
 * mapped to (`findColumnMappingProblems` checks that it is mapped), or the
 * nomination order.
 */
export const RosterSortOrderSchema = z.array(
  z.strictObject({
    id: protocolObjectId('sortRule'),
    property: entityAttributeReference({
      subject: 'stageSubject',
      ignoreValues: [NOMINATION_ORDER_SORT_KEY],
    }),
    direction: SortDirectionSchema,
  }),
);
