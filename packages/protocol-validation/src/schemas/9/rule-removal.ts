const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Removes the rules for which `isRemoved` is true from `owner.filter` (a
 * stage's, a side panel's or a Narrative preset's filter) or, with
 * `'skipLogic'`, from `owner.skipLogic.filter`. Every step of the migration to
 * schema 9 that removes rules does it through here, so they all follow one
 * rule:
 *
 * - Only those rules go. The other rules stay in their order, and the join
 *   stays as it was.
 * - A filter or skip logic left with no rules is removed, whatever its join,
 *   because schema 9 has no empty rule set. A removed filter no longer limits
 *   whom its stage or side panel shows, and removed skip logic no longer hides
 *   or skips its stage.
 *
 * Removing rules can therefore change what a participant sees. Under schema 8
 * a set of rules joined by OR, or with no join, matched nothing once none of
 * its rules could match, so a filter whose rules all went in this way showed
 * no one, and shows everyone once it is removed. This is accepted (21 Dec
 * 2026) rather than written as rules that never match, and the migration
 * notes say that an emptied filter or skip logic is removed.
 *
 * A filter that already had no rules is left for validation to report.
 */
export const removeRules = (
  owner: unknown,
  key: 'filter' | 'skipLogic',
  isRemoved: (rule: unknown) => boolean,
): void => {
  if (!isRecord(owner)) return;
  const container = owner[key];
  const filter =
    key === 'filter'
      ? container
      : isRecord(container)
        ? container.filter
        : undefined;
  if (!isRecord(filter) || !Array.isArray(filter.rules)) return;
  const rules = filter.rules.filter((rule: unknown) => !isRemoved(rule));
  if (rules.length === filter.rules.length) return;
  filter.rules = rules;
  if (rules.length === 0) Reflect.deleteProperty(owner, key);
};
