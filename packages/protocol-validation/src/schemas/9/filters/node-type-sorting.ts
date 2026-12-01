import { NODE_TYPE_SORT_KEY, type NodeTypeSortRule } from './sort.ts';

type SortingIssue = { path: (string | number)[]; message: string };

/**
 * The problems with a stage's sort order over several node types: a rule
 * about an attribute must be about one of the stage's node types, and a rule
 * that sorts by node type may list only the stage's node types, each once.
 */
export const findNodeTypeSortingProblems = ({
  nodeTypeNames,
  nodeTypes,
  rules,
  rulesPath,
}: {
  nodeTypeNames: Readonly<Record<string, { name?: string } | undefined>>;
  nodeTypes: readonly string[];
  rules: readonly NodeTypeSortRule[] | undefined;
  rulesPath: readonly (string | number)[];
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
              message: `A sort rule is about node type "${nameOf(rule.type)}", which this stage does not show.`,
            },
          ];
    }
    if (rule.property !== NODE_TYPE_SORT_KEY) return [];
    const seen = new Set<string>();
    return rule.order.flatMap((type, typeIndex): SortingIssue[] => {
      const path = [...rulesPath, index, 'order', typeIndex];
      const repeated = seen.has(type);
      seen.add(type);
      if (!nodeTypes.includes(type)) {
        return [
          {
            path,
            message: `A sort rule lists node type "${nameOf(type)}", which this stage does not show.`,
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
