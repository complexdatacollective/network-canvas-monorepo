import type { SkipLogic } from '@codaco/protocol-validation';

import type { RuleReads } from './interviewReads.ts';
import { getSingleRuleFunction } from './rules.ts';

/** Whether every item matches, or for any other join, whether one does. */
const combine = <T>(
  join: SkipLogic['filter']['join'],
  items: readonly T[],
  matches: (item: T) => boolean,
): boolean => (join === 'AND' ? items.every(matches) : items.some(matches));

/**
 * Returns a method which can query an interview: whether its network,
 * participant and own values match the rules. It is always asked of the whole
 * interview, with the functions of the stage whose rules they are.
 *
 * Example usage:
 *
 * ```
 * const query = getQuery({
 *   rules: [
 *     {
 *       type: 'node',
 *       options: { type: 'person', attribute: 'name', operator: 'EXACTLY', value: 'Bill'},
 *     },
 *     {
 *       type: 'ego',
 *       options: { attribute: 'name', operator: 'EXACTLY', value: 'Bill'},
 *     },
 *   ],
 *   join: 'AND',
 * });
 * const result = query({ interview, functions });
 * ```
 *
 * Under AND, one and the same node must match every rule about nodes, and one
 * and the same node must have edges that match every rule about edges.
 */
const getQuery =
  ({ rules, join }: SkipLogic['filter']) =>
  (reads: RuleReads): boolean => {
    const { nodes } = reads.interview.network;
    const once: (() => boolean)[] = [];
    const aboutNodes: ((node: (typeof nodes)[number]) => boolean)[] = [];
    const aboutEdges: typeof aboutNodes = [];
    for (const rule of rules) {
      const runner = getSingleRuleFunction(rule, reads);
      switch (runner.asks) {
        case 'whole':
          once.push(runner.holds);
          break;
        // That a type is absent is true of the network only when it is true of
        // every node.
        case 'absent':
          once.push(() => nodes.every(runner.holds));
          break;
        case 'node':
          aboutNodes.push(runner.holds);
          break;
        case 'edge':
          aboutEdges.push(runner.holds);
          break;
        default: {
          const unhandled: never = runner;
          throw new Error('Unhandled rule', { cause: unhandled });
        }
      }
    }
    const ofOneNode = [aboutNodes, aboutEdges]
      .filter((group) => group.length > 0)
      .map(
        (group) => () =>
          nodes.some((node) => combine(join, group, (holds) => holds(node))),
      );
    return combine(join, [...once, ...ofOneNode], (holds) => holds());
  };

export default getQuery;
