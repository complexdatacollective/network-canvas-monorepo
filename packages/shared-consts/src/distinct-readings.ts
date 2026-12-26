/**
 * Each item that reads as something, once: of the items that read the same,
 * only the first is kept, in the order given; an item that reads as `''`
 * shows nothing and is left out.
 *
 * It decides which versions a pill of conditional text lists, wherever the pill
 * is drawn (in an editor, in the pill's accessible name, in a read-only
 * summary), so two cases that show the same wording (the "not known" case
 * and the "otherwise" case often do) appear in the pill once.
 */
export const distinctReadings = <Item>(
  items: readonly Item[],
  reading: (item: Item) => string,
): Item[] => {
  const read = new Set<string>();
  return items.filter((item) => {
    const words = reading(item);
    if (words === '' || read.has(words)) return false;
    read.add(words);
    return true;
  });
};
