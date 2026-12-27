/**
 * Publishes where a part of an open card's text ends, as a custom property of
 * the card, so that the artwork keeps to the space below it (see `paper-card`
 * in `cut-paper.css`).
 */
const publishTextEnd =
  (property: '--open-text-end' | '--question-end') =>
  (text: HTMLElement | null) => {
    const card = text?.closest<HTMLElement>('[data-template]');
    const side = text?.closest<HTMLElement>('[data-card-text]');
    if (!text || !card || !side || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const publish = () => {
      // Offsets do not include the slide of the text, which is a transform.
      let end = text.offsetHeight;
      let element: HTMLElement | null = text;
      while (element && element !== side) {
        end += element.offsetTop;
        const parent: Element | null = element.offsetParent;
        element = parent instanceof HTMLElement ? parent : null;
      }
      card.style.setProperty(property, `${end}px`);
    };
    const observer = new ResizeObserver(publish);
    observer.observe(text);
    // What stands above the text moves its end without a change of its size.
    for (
      let element: HTMLElement | null = text;
      element && element !== side;
      element = element.parentElement
    ) {
      let above = element.previousElementSibling;
      while (above) {
        observer.observe(above);
        above = above.previousElementSibling;
      }
    }
    return () => observer.disconnect();
  };

/** Give these as the `ref` of the element that contains the text. */
export const publishOpenTextEnd = publishTextEnd('--open-text-end');
export const publishQuestionEnd = publishTextEnd('--question-end');
