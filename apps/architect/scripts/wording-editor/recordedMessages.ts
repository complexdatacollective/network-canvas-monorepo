import { isValidElement } from 'react';

import {
  observeFormattedMessages,
  withoutBidiFormatting,
} from '@codaco/app-i18n/messages';

/** Which messages have produced each string, whole or as one piece of several. */
const whole = new Map<string, Set<string>>();
const pieces = new Map<string, Set<string>>();

const normalized = (text: string): string =>
  withoutBidiFormatting(text).replace(/\s+/g, ' ').trim();

const add = (to: Map<string, Set<string>>, text: string, id: string) => {
  const key = normalized(text);
  if (key === '') return;
  const ids = to.get(key);
  if (ids === undefined) to.set(key, new Set([id]));
  else ids.add(id);
};

/** The strings among React nodes, in order. */
const stringsIn = (node: unknown): string[] => {
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(stringsIn);
  if (isValidElement<{ children?: unknown }>(node)) {
    return stringsIn(node.props.children);
  }
  return [];
};

export const recordFormattedMessages = (): void => {
  observeFormattedMessages((id, formatted) => {
    const strings = stringsIn(formatted);
    add(whole, strings.join(''), id);
    if (strings.length > 1) {
      for (const string of strings) add(pieces, string, id);
    }
  });
};

const SHORTEST_CONTAINED = 4;
const SHORTEST_CONTAINING = 12;

/**
 * The messages that a string on screen can come from, the likeliest first:
 * those that produced exactly it or the text of an element around it
 * (`around`), then those that produced it as one piece, and last those whose
 * text contains it or is contained in it.
 */
export const messagesFor = (
  text: string,
  around: readonly string[] = [],
): string[] => {
  const shown = normalized(text);
  if (shown === '') return [];
  const exact = [shown, ...around.map(normalized)].flatMap((key) => [
    ...(whole.get(key) ?? []),
  ]);
  if (exact.length > 0) return [...new Set(exact)];
  const piece = pieces.get(shown);
  if (piece !== undefined) return [...piece];
  const near: { ids: Set<string>; length: number }[] = [];
  for (const [key, ids] of whole) {
    if (
      (key.length >= SHORTEST_CONTAINED && shown.includes(key)) ||
      (shown.length >= SHORTEST_CONTAINING && key.includes(shown))
    ) {
      near.push({ ids, length: key.length });
    }
  }
  return [
    ...new Set(
      near
        .toSorted((a, b) => b.length - a.length)
        .slice(0, 5)
        .flatMap(({ ids }) => [...ids]),
    ),
  ];
};
