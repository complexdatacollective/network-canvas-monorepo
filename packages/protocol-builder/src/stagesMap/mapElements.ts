/** The key of the button that adds a stage on a line. */
export const addKey = (edgeId: string) => `add:${edgeId}`;

/** The item, button or line of the map that an element belongs to. */
export const keyOfItem = (target: EventTarget | null): string | null =>
  target instanceof Element
    ? (target.closest('[data-map-key]')?.getAttribute('data-map-key') ?? null)
    : null;

/** The button of an item, or of a place where a stage can be added. */
export const itemButton = (key: string): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-map-main]')).find(
    (button) => keyOfItem(button) === key,
  ) ?? null;
