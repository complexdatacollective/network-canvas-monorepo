import { z } from 'zod';

import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

/**
 * The magic sort property meaning "the order the entities were nominated in"
 * rather than any attribute. Legal in every prompt-level sort rule and in the
 * roster's stage-level sort order, so it is never a codebook reference.
 */
export const NOMINATION_ORDER_SORT_KEY = '*';

const sortRuleWith = <Property extends z.ZodType>(property: Property) =>
  z.strictObject({
    id: protocolObjectId('sortRule'),
    property,
    direction: z.enum(['asc', 'desc']),
  });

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
export const SortRuleSchema = sortRuleWith(
  entityAttributeReference({
    subject: 'stageSubject',
    existence: 'unchecked',
    ignoreValues: [NOMINATION_ORDER_SORT_KEY],
  }),
);

export type SortRule = z.infer<typeof SortRuleSchema>;

export const SortOrderSchema = z.array(SortRuleSchema);

export type SortOrder = z.infer<typeof SortOrderSchema>;

/**
 * The sort order of a Name Generator Roster's items. Each sort key is an
 * attribute of the stage's node type that a column of the data file is
 * mapped to (`findColumnMappingProblems` checks that it is mapped), or the
 * nomination order.
 */
export const RosterSortOrderSchema = z.array(
  sortRuleWith(
    entityAttributeReference({
      subject: 'stageSubject',
      ignoreValues: [NOMINATION_ORDER_SORT_KEY],
    }),
  ),
);
