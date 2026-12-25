import { NODE_TYPE_SORT_KEY, type NodeTypeSortRule } from './sort.ts';

type SortingIssue = { path: (string | number)[]; message: string };

/**
 * The problems with a sort order over several node types: a rule about an
 * attribute must be about one of `nodeTypes`, and a rule that sorts by node
 * type may list only `nodeTypes`, each once. A rule by a function names no node
 * type. `nodeTypes` are the stage's node
 * types unless `notAmong` says what they are instead: the clause that follows
 * "which" in a message about a type outside them.
 */
export const findNodeTypeSortingProblems = ({
  nodeTypeNames,
  nodeTypes,
  rules,
  rulesPath,
  notAmong = 'this stage does not show',
}: {
  nodeTypeNames: Readonly<Record<string, { name?: string } | undefined>>;
  nodeTypes: readonly string[];
  rules: readonly NodeTypeSortRule[] | undefined;
  rulesPath: readonly (string | number)[];
  notAmong?: string;
}): SortingIssue[] => {
  const nameOf = (type: string) =>
    Object.hasOwn(nodeTypeNames, type)
      ? (nodeTypeNames[type]?.name ?? type)
      : type;
  return (rules ?? []).flatMap((rule, index): SortingIssue[] => {
    if ('type' in rule) {
      return nodeTypes.includes(rule.type)
        ? []
        : [
            {
              path: [...rulesPath, index, 'type'],
              message: `A sort rule is about node type "${nameOf(rule.type)}", which ${notAmong}.`,
            },
          ];
    }
    if ('function' in rule || rule.property !== NODE_TYPE_SORT_KEY) return [];
    const seen = new Set<string>();
    return rule.order.flatMap((type, typeIndex): SortingIssue[] => {
      const path = [...rulesPath, index, 'order', typeIndex];
      const repeated = seen.has(type);
      seen.add(type);
      if (!nodeTypes.includes(type)) {
        return [
          {
            path,
            message: `A sort rule lists node type "${nameOf(type)}", which ${notAmong}.`,
          },
        ];
      }
      return repeated
        ? [
            {
              path,
              message: `A sort rule lists node type "${nameOf(type)}" more than once.`,
            },
          ]
        : [];
    });
  });
};
