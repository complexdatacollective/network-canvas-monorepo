/**
 * Publishes where a card's text ends, as `--text-end` on the card, so that the
 * artwork keeps to the space below it (see `paper-card` in `cut-paper.css`).
 * A translated or a long name takes more lines than the drawing was made for.
 *
 * Give it as the `ref` of the element that contains the text.
 */
export const publishTextEnd = (text: HTMLElement | null) => {
  const card = text?.closest<HTMLElement>('[data-template]');
  if (!text || !card || typeof ResizeObserver === 'undefined') {
    return undefined;
  }
  const publish = () => {
    // Offsets do not include the slide of the text, which is a transform.
    let end = text.offsetHeight;
    let element: HTMLElement | null = text;
    while (element && element !== card) {
      end += element.offsetTop;
      const parent: Element | null = element.offsetParent;
      element = parent instanceof HTMLElement ? parent : null;
    }
    card.style.setProperty('--text-end', `${end}px`);
  };
  const observer = new ResizeObserver(publish);
  observer.observe(text);
  return () => observer.disconnect();
};
