import { messagesFor } from './recordedMessages';

/** A string on screen under the pointer, and the messages it can come from. */
export type FoundString = Readonly<{
  /** Where the string is shown, such as "Text" or "Placeholder". */
  kind: string;
  text: string;
  ids: readonly string[];
  /** Read when it is drawn, because the page can move. */
  rect: () => DOMRect;
}>;

const ATTRIBUTES = [
  ['placeholder', 'Placeholder'],
  ['aria-label', 'Screen-reader name'],
  ['title', 'Title'],
  ['alt', 'Image description'],
] as const;

const CONTROLS =
  'button, a, input, textarea, select, img, [role="button"], [role="combobox"], [role="switch"]';

const MOST_TEXT_NODES = 100;
const ANCESTORS = 5;
const LONGEST_AROUND = 3000;

const textNodeAt = (element: Element, x: number, y: number) => {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let seen = 0; seen < MOST_TEXT_NODES; seen += 1) {
    const node = walker.nextNode();
    if (node === null) return undefined;
    if (node.nodeValue?.trim() === '') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const box of range.getClientRects()) {
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        return {
          text: node.nodeValue ?? '',
          parent: node.parentElement,
          range,
        };
      }
    }
  }
  return undefined;
};

/** The names of the React components that drew an element, the nearest first. */
const componentsAround = (element: Element): string[] => {
  const names: string[] = [];
  const key = Object.keys(element).find((name) =>
    name.startsWith('__reactFiber$'),
  );
  let fiber: unknown = key === undefined ? null : Reflect.get(element, key);
  while (typeof fiber === 'object' && fiber !== null) {
    const type: unknown = Reflect.get(fiber, 'type');
    if (typeof type === 'function') names.push(type.name);
    fiber = Reflect.get(fiber, 'return');
  }
  return names;
};

/**
 * Orders messages with the same text by how near the component that shares the
 * name of their file is to the string.
 */
const nearestFirst = (
  ids: readonly string[],
  element: Element,
  fileOf: (id: string) => string | undefined,
): string[] => {
  if (ids.length < 2) return [...ids];
  const components = componentsAround(element);
  const distance = (id: string) => {
    const name = fileOf(id)
      ?.split('/')
      .at(-1)
      ?.replace(/\.tsx?$/, '');
    const index = name === undefined ? -1 : components.indexOf(name);
    return index === -1 ? components.length : index;
  };
  return ids.toSorted((a, b) => distance(a) - distance(b));
};

/** The strings at a point of the page: the text there, then the names of its control. */
export const stringsAt = (
  x: number,
  y: number,
  fileOf: (id: string) => string | undefined,
): FoundString[] => {
  const element = document.elementFromPoint(x, y);
  if (element === null) return [];
  const found: FoundString[] = [];

  const node = textNodeAt(element, x, y);
  if (node !== undefined) {
    const around: string[] = [];
    let ancestor = node.parent;
    for (let step = 0; step < ANCESTORS && ancestor !== null; step += 1) {
      const text = ancestor.textContent;
      if (text.length > LONGEST_AROUND) break;
      around.push(text);
      ancestor = ancestor.parentElement;
    }
    found.push({
      kind: 'Text',
      text: node.text,
      ids: nearestFirst(messagesFor(node.text, around), element, fileOf),
      rect: () => node.range.getBoundingClientRect(),
    });
  }

  const owners = new Set([element, element.closest(CONTROLS)]);
  for (const owner of owners) {
    if (owner === null) continue;
    for (const [attribute, kind] of ATTRIBUTES) {
      const text = owner.getAttribute(attribute);
      if (text === null || text.trim() === '') continue;
      const ids = messagesFor(text);
      if (ids.length === 0) continue;
      found.push({
        kind,
        text,
        ids: nearestFirst(ids, owner, fileOf),
        rect: () => owner.getBoundingClientRect(),
      });
    }
  }
  return found.filter(({ ids }) => ids.length > 0);
};
