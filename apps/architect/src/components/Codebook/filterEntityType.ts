import type { IntlShape } from '@codaco/app-i18n/messages';
import {
  type DynamicAttributeMatches,
  hasDynamicAttributeMatch,
  matchingDynamicAttributes,
} from '@codaco/protocol-builder/codebook/components/DynamicAttributeList';

type FilterableVariable = { name: string; inUse: boolean };

export type EntityTypeFilter = {
  /** Free-text search term from the codebook search box. */
  search: string;
  /** Whether the "Show unused only" checkbox is active. */
  unusedOnly: boolean;
};

export type FilteredEntityType<T extends FilterableVariable> = {
  /** Whether the entity type should be displayed at all. */
  visible: boolean;
  /** The variables to display within the entity type. */
  variables: T[];
  /** The Label and dynamic attributes to display within the entity type. */
  dynamicAttributes: DynamicAttributeMatches;
};

/**
 * Applies the codebook's search / "Show unused only" filters to a single node
 * or edge type, or to the participant.
 *
 * The filters operate at the *variable* level (mirroring the ego section) so a
 * type is not hidden just because the type itself is used / its name doesn't
 * match — it stays visible when it contains matching variables or matching
 * dynamic attributes (`matchingDynamicAttributes`), and its lists are narrowed
 * to those matches.
 *
 * A type also stays visible on its own merits when it is itself a relevant
 * result: an unused type under "Show unused only", or a name match under
 * search. When the type's name matches the search, all of its variables and
 * dynamic attributes are kept (subject to "unused only"), so searching a type
 * name reveals the type with its contents rather than an empty shell. The
 * participant has no name to match: pass an empty one.
 */
export const filterEntityType = <T extends FilterableVariable>(
  variables: T[],
  {
    name,
    inUse,
    search,
    unusedOnly,
    entity,
    definition,
    intl,
  }: {
    name: string;
    inUse: boolean;
    entity: 'node' | 'edge' | 'ego';
    /** The type's codebook entry, whose Label and dynamic attributes are listed. */
    definition: unknown;
    intl: IntlShape;
  } & EntityTypeFilter,
): FilteredEntityType<T> => {
  const term = search.trim().toLowerCase();
  const typeNameMatches =
    term === '' || (name !== '' && name.toLowerCase().includes(term));

  const filteredVariables = variables.filter((variable) => {
    if (unusedOnly && variable.inUse) {
      return false;
    }
    if (
      term !== '' &&
      !typeNameMatches &&
      !variable.name.toLowerCase().includes(term)
    ) {
      return false;
    }
    return true;
  });

  const dynamicAttributes = matchingDynamicAttributes(definition, {
    entity,
    search: typeNameMatches ? '' : search,
    unusedOnly,
    intl,
  });

  const typeMatchesFilters = (!unusedOnly || !inUse) && typeNameMatches;

  return {
    visible:
      typeMatchesFilters ||
      filteredVariables.length > 0 ||
      hasDynamicAttributeMatch(dynamicAttributes),
    variables: filteredVariables,
    dynamicAttributes,
  };
};

/**
 * Whether the Codebook page lists a layout under its search and "Show unused
 * only" filters: by its own name and use, as a layout has no variables.
 */
export const layoutMatchesFilter = (
  layout: { name: string; inUse: boolean },
  { search, unusedOnly }: EntityTypeFilter,
): boolean => {
  const term = search.trim().toLowerCase();
  return (
    (!unusedOnly || !layout.inUse) &&
    (term === '' || layout.name.toLowerCase().includes(term))
  );
};
