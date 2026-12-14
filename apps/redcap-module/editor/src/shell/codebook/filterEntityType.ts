type FilterableVariable = Readonly<{
  name: string;
  inUse: boolean;
  fields: readonly string[];
}>;

export type EntityTypeFilter = Readonly<{
  search: string;
  unusedOnly: boolean;
}>;

export function filterEntityType<T extends FilterableVariable>(
  variables: readonly T[],
  {
    names,
    inUse,
    search,
    unusedOnly,
  }: Readonly<{ names: readonly string[]; inUse: boolean }> & EntityTypeFilter,
): Readonly<{ visible: boolean; variables: readonly T[] }> {
  const term = search.trim().toLowerCase();
  const matches = (candidates: readonly string[]) =>
    term === '' ||
    candidates.some((candidate) => candidate.toLowerCase().includes(term));
  const typeMatches = matches(names);
  const kept = variables.filter(
    (variable) =>
      !(unusedOnly && variable.inUse) &&
      (typeMatches || matches([variable.name, ...variable.fields])),
  );
  return {
    visible: ((!unusedOnly || !inUse) && typeMatches) || kept.length > 0,
    variables: kept,
  };
}
