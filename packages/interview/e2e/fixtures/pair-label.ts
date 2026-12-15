const DIRECTED_STEP = /^From (.+) to (.+)$/;

/**
 * The nodes of a screen-reader pair label in the order it asks about them:
 * "<from> and <to>" for an undirected edge type, "From <source> to <target>"
 * for a directed one (Pair.tsx).
 */
export const parsePairLabel = (text: string): [string, string] => {
  const directed = DIRECTED_STEP.exec(text);
  const [from, to] = directed
    ? [directed[1], directed[2]]
    : text.split(' and ').map((s) => s.trim());
  return [from ?? '', to ?? ''];
};
