/**
 * A map whose keys are sequences of parts, such as paths. Each part is a step
 * down the tree, so a long part that many keys share is never copied, as it
 * would be if each key were joined into one string.
 */
export type PartTree<Value> = {
  value?: Value;
  readonly children: Map<unknown, PartTree<Value>>;
};

export const createPartTree = <Value>(): PartTree<Value> => ({
  children: new Map(),
});

/** The node at `parts`, added to the tree if it is not there yet. */
export const ensurePartNode = <Value>(
  root: PartTree<Value>,
  parts: readonly unknown[],
): PartTree<Value> => {
  let node = root;
  for (const part of parts) {
    let child = node.children.get(part);
    if (child === undefined) {
      child = createPartTree();
      node.children.set(part, child);
    }
    node = child;
  }
  return node;
};
