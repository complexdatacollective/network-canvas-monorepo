import { z } from 'zod';

import { isRecord } from '@codaco/shared-consts';

import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { entityTypeReference } from '../entity-type-reference.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

/**
 * The property by which schema 8 sorted nodes in the order in which they were
 * added. In schema 9 that order is the function "Existing order", so a rule
 * that names this property is refused. A property is otherwise any string, and
 * this one would be accepted as a deleted attribute.
 */
const REPLACED_SORT_KEY = '*';

const REPLACED_SORT_KEY_MESSAGE =
  'A sort rule cannot use "*". To sort by the order in which the nodes were added, or by the order of the rows in a data file, use the function "Existing order".';

/**
 * The magic sort property meaning "the node's type" rather than any
 * attribute, legal in a sort order over several node types. Codebook
 * variable ids are UUIDs, so it can never name a variable.
 */
export const NODE_TYPE_SORT_KEY = '@type';

const SortDirectionSchema = z.enum(['asc', 'desc']);

/**
 * A sort rule by the result of a function: a use of one that the stage
 * declares, named by its id, as in a filter rule. It names no node type,
 * because it applies to every node, and gives only a direction, because no
 * function returns an option. Which functions can be used is not decided here
 * (`SORT_SITES`).
 */
const FunctionSortRuleSchema = z.strictObject({
  id: protocolObjectId('sortRule'),
  /** The id of a use of a function of the stage (its `functions`). */
  function: z.uuid(),
  direction: SortDirectionSchema,
});

/** The problem of a sort rule that has none of the shapes that are allowed. */
const sortRuleError =
  (message: string) =>
  (issue: { input?: unknown }): string =>
    isRecord(issue.input) && issue.input.property === REPLACED_SORT_KEY
      ? REPLACED_SORT_KEY_MESSAGE
      : message;

/**
 * The option values of a categorical or ordinal attribute, in the order a
 * sort rule puts them. Values it does not list sort after the listed ones.
 */
const SortValueOrderSchema = z.array(z.union([z.string(), z.number()]));

/**
 * A sort key: an attribute or a dynamic attribute, whose ids are unique across
 * the codebook. Tagged as an entity-attribute reference so that a variable used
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
  dynamicAttributes: true,
});

/**
 * A sort rule over the nodes of one type: by an attribute, a dynamic attribute
 * or a function in a direction, or by the values of an attribute or a dynamic
 * attribute in an order the researcher chose.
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
    FunctionSortRuleSchema,
  ],
  {
    error: sortRuleError(
      'A sort rule must name an attribute or a dynamic attribute, and give either a direction ("asc" or "desc") or an order of values. A sort rule by a function names only the function and gives a direction.',
    ),
  },
);

export type SortRule = z.infer<typeof SortRuleSchema>;

type SortOrderIssue = { path: (string | number)[]; message: string };

/** Any sort rule, as the checks that every sort order shares read it. */
type AnySortRule = Readonly<{
  id: string;
  property?: string;
  order?: readonly (string | number)[];
}>;

/** Each rule that names the property that "Existing order" replaced. */
const replacedSortKeys = (rules: readonly AnySortRule[]): SortOrderIssue[] =>
  rules.flatMap((rule, index) =>
    rule.property === REPLACED_SORT_KEY
      ? [{ path: [index, 'property'], message: REPLACED_SORT_KEY_MESSAGE }]
      : [],
  );

// A node type rule's repeated types are reported with the types' names, by
// `findNodeTypeSortingProblems`.
const duplicateOrderValues = (
  rules: readonly AnySortRule[],
): SortOrderIssue[] =>
  rules.flatMap(({ property, order }, ruleIndex) => {
    if (order === undefined || property === NODE_TYPE_SORT_KEY) return [];
    const seen = new Set<string>();
    return order.flatMap((value, index): SortOrderIssue[] => {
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
    addIssues(
      [...replacedSortKeys(rules), ...duplicateOrderValues(rules)],
      ctx,
    );
    rules.forEach((rule, index) => {
      if (!('property' in rule) || rule.property !== NODE_TYPE_SORT_KEY) return;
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
  dynamicAttributes: true,
  ignoreValues: [NODE_TYPE_SORT_KEY],
});

const sortRuleNodeType = entityTypeReference({ entity: 'node' });

/**
 * A sort rule on a stage that shows several node types. A rule about an
 * attribute or a dynamic attribute names the node type that it belongs to, and
 * gives an order only to nodes of that type. A function and the order of node
 * types apply to every node, so those rules name no type.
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
    FunctionSortRuleSchema,
    z.strictObject({
      id: protocolObjectId('sortRule'),
      property: z.literal(NODE_TYPE_SORT_KEY),
      order: z.array(entityTypeReference({ entity: 'node' })),
    }),
  ],
  {
    error: sortRuleError(
      'A sort rule must name a node type and one of its attributes or dynamic attributes, and give either a direction ("asc" or "desc") or an order of values. A sort rule by a function names only the function and gives a direction. A sort rule by node type names no node type and gives an order of node types.',
    ),
  },
);

export type NodeTypeSortRule = z.infer<typeof NodeTypeSortRuleSchema>;

export const NodeTypeSortOrderSchema = z
  .array(NodeTypeSortRuleSchema)
  .superRefine((rules, ctx) => {
    addIssues(
      [...replacedSortKeys(rules), ...duplicateOrderValues(rules)],
      ctx,
    );
    let nodeTypeRules = 0;
    rules.forEach((rule, index) => {
      if (!('property' in rule) || rule.property !== NODE_TYPE_SORT_KEY) return;
      if ('type' in rule) {
        ctx.addIssue({
          code: 'custom' as const,
          path: [index, 'type'],
          message:
            'A sort rule by node type applies to every node, so it cannot name a node type.',
        });
      }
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
 * The sort order of a Name Generator Roster's items: the rows of its data file.
 * Each rule sorts by an attribute of the stage's node type that a column of the
 * data file is mapped to (`findColumnMappingProblems` checks that it is
 * mapped), or by the function "Existing order", which is the order of the rows
 * in the file. The reference marks a dynamic attribute as one, so that the
 * check of sort rules can say why it is refused (`validateSortRules`).
 */
export const RosterSortOrderSchema = z
  .array(
    z.union(
      [
        z.strictObject({
          id: protocolObjectId('sortRule'),
          property: entityAttributeReference({
            subject: 'stageSubject',
            dynamicAttributes: true,
          }),
          direction: SortDirectionSchema,
        }),
        FunctionSortRuleSchema,
      ],
      {
        error: sortRuleError(
          'A sort rule of a roster must name either an attribute or a function, and give a direction ("asc" or "desc").',
        ),
      },
    ),
  )
  .superRefine((rules, ctx) => addIssues(replacedSortKeys(rules), ctx));

/** A sort rule of any stage. */
export type StageSortRule =
  | SortRule
  | NodeTypeSortRule
  | z.infer<typeof RosterSortOrderSchema>[number];
