const MATCHES = 'Matches the filter';
const DOES_NOT_MATCH = 'Does not match the filter';

/**
 * Says whether a template matches the filter, which a sighted researcher sees
 * in the colours of its card. `matches` is null without a filter.
 */
const FilterMatch = ({ matches }: { matches: boolean | null }) =>
  matches === null ? null : (
    <span className="sr-only" lang="en">
      {matches ? MATCHES : DOES_NOT_MATCH}
    </span>
  );

export default FilterMatch;
