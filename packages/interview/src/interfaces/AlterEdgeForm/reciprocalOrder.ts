type Joined = { from: string; to: string };

const pairKey = ({ from, to }: Joined) =>
  JSON.stringify(from < to ? [from, to] : [to, from]);

/**
 * The edges in network order, except that the second edge of a reciprocal
 * pair (B to A after A to B) is moved up to follow the first, so the two
 * forms about one pair are asked back to back.
 */
export const withReciprocalPairsTogether = <E extends Joined>(
  edges: readonly E[],
): E[] => {
  const groups = new Map<string, E[]>();
  for (const edge of edges) {
    const key = pairKey(edge);
    const group = groups.get(key);
    if (group) group.push(edge);
    else groups.set(key, [edge]);
  }
  return [...groups.values()].flat();
};
