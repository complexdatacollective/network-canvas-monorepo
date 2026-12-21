// Loaded at run time by the `message-errors` entry, which may load nothing
// outside this package: only type imports here.
import type { IntlShape } from './messages.ts';

type ListOptions = Parameters<IntlShape['formatListToParts']>[1];

/**
 * `items` joined as `intl`'s language joins a list, with each item drawn by
 * `renderItem` in its place: the words that join the items and each item as
 * it is drawn, in order.
 *
 * A language can choose the words that join a list by the first sound of the
 * item that follows them: Spanish writes "Ana e Isabel" but "Ana y Juan", and
 * "siete u ocho" but "siete o nueve". So `items` are the words that the reader
 * sees for each item, and nothing else: not the quotation marks, the markup or
 * the element that `renderItem` puts round them, and not an identifier that
 * stands for them. Formatted with those, the language would choose its words
 * by a quotation mark or a placeholder instead.
 *
 * This is the one way to draw a list whose items are not shown exactly as
 * they are formatted. `formatListItems` draws each item as a string, and
 * `formatListNodes` (in `@codaco/app-i18n/react`) as a React node.
 */
export function formatListParts<Item>(
  intl: Pick<IntlShape, 'formatListToParts'>,
  items: readonly string[],
  renderItem: (item: string, index: number) => Item,
  options?: ListOptions,
): (string | Item)[] {
  let next = 0;
  return intl.formatListToParts([...items], options).map((part) => {
    if (part.type === 'literal') return part.value;
    // Each item is one element part, in the order of the items.
    const index = next++;
    const item = items[index];
    return item === undefined ? part.value : renderItem(item, index);
  });
}

/**
 * `items` joined as `intl`'s language joins a list, with each item shown as
 * `renderItem` writes it (in quotation marks, say), as one string. The words
 * that join the list are chosen by `items`, the words that the reader sees
 * for each item (see `formatListParts`). Each item as it is written is
 * isolated as `intl.formatList` isolates an item.
 */
export function formatListItems(
  intl: Pick<IntlShape, 'formatListToParts'>,
  items: readonly string[],
  renderItem: (item: string, index: number) => string,
  options?: ListOptions,
): string {
  // The written items are isolated by the formatter itself, by the rule that
  // it isolates any item of a list with.
  const written = intl
    .formatListToParts(items.map(renderItem), options)
    .flatMap((part) => (part.type === 'literal' ? [] : [part.value]));
  return formatListParts(
    intl,
    items,
    (item, index) => written[index] ?? item,
    options,
  ).join('');
}
