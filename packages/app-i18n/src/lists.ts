// Loaded at run time by the `message-errors` entry, which may load nothing
// outside this package: only type imports here.
import type { IntlShape } from './messages.ts';

type ListOptions = Parameters<IntlShape['formatListToParts']>[1];

/**
 * A part of a list that `listPartsByItem` formats: the words that join the
 * items, or the place of the item at `index`.
 */
export type ListPartByItem =
  | { type: 'literal'; value: string }
  | { type: 'element'; index: number; value: unknown };

// An empty item has no part of its own in `Intl.ListFormat`'s parts, which
// would move every later item into the place of the one before it. It is
// formatted as an empty isolate instead: a string that has a part, and no
// sound by which a language could choose the words beside it.
const EMPTY_ITEM = '\u2068\u2069';

/**
 * The parts of `items` joined as a list by `format`, with each element part
 * carrying the index of the item that it stands for. Each item is formatted
 * as `soundOf` gives it (the words that the reader hears for it), and an
 * empty item keeps its place in the list.
 *
 * This is the one way to match a formatted list's parts back to its items:
 * everything that draws an item in its place in a list goes through it.
 */
export function listPartsByItem<Item>(
  items: readonly Item[],
  format: (
    items: (Item | string)[],
  ) => readonly { type: string; value: unknown }[],
  soundOf: (item: Item) => Item | string = (item) => item,
): ListPartByItem[] {
  let next = 0;
  return format(
    items.map((item) => {
      const sound = soundOf(item);
      return sound === '' ? EMPTY_ITEM : sound;
    }),
  ).map((part) =>
    part.type === 'element'
      ? { type: 'element', index: next++, value: part.value }
      : { type: 'literal', value: String(part.value) },
  );
}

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
  return listPartsByItem(items, (sounds) =>
    intl.formatListToParts(sounds, options),
  ).map((part) => {
    if (part.type === 'literal') return part.value;
    const item = items[part.index];
    return item === undefined
      ? String(part.value)
      : renderItem(item, part.index);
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
  // Each written item is isolated by the formatter itself, by the rule that
  // it isolates any item of a list with: formatted as a list of one, each
  // item on its own, so that no item can take another's place.
  return formatListParts(
    intl,
    items,
    (item, index) => {
      const written = renderItem(item, index);
      const part = intl
        .formatListToParts([written], options)
        .find(({ type }) => type === 'element');
      return part === undefined ? written : part.value;
    },
    options,
  ).join('');
}
