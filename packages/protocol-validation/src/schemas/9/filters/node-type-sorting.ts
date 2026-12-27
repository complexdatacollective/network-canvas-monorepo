import { contextualSortRefusal } from '../sort-sites.ts';
import type { NodeTypeSortRule } from './sort.ts';

type SortingIssue = { path: (string | number)[]; message: string };

/**
 * The problems with a sort order over several node types: a rule about an
 * attribute must be about one of `nodeTypes`, and a rule that sorts by node
 * type may list only `nodeTypes`, each once. A rule by a function, by the node
 * number or by the existing order names no node type. `nodeTypes` are the
 * stage's node types unless `notAmong` says what they are instead: the clause that follows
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
    if (!('contextual' in rule) || rule.contextual !== 'nodeType') return [];
    if (
      contextualSortRefusal('nodes', rule.contextual, nodeTypes) !== undefined
    ) {
      return [
        {
          path: [...rulesPath, index, 'contextual'],
          message:
            'This sort rule is by node type, but the list that it sorts has only one node type. Remove this rule.',
        },
      ];
    }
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
