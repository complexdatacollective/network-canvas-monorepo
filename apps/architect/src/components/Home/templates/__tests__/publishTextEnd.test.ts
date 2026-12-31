import { afterEach, expect, it, vi } from 'vitest';

import { publishQuestionEnd } from '../publishTextEnd';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('publishes the end of a text again when what stands above it changes its height', () => {
  const observed = new Set<Element>();
  let resized: () => void = () => undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(element: Element) {
        observed.add(element);
      }
      disconnect() {
        observed.clear();
      }
    },
  );
  document.body.innerHTML = `
    <div data-template>
      <section data-card-text>
        <header></header>
        <div><p id="description"></p><p id="question"></p></div>
      </section>
    </div>`;
  const find = (selector: string) => {
    const element = document.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`There is no ${selector}`);
    return element;
  };
  const question = find('#question');
  let height = 60;
  // The question lies below the description, and both in the text of the card.
  Object.defineProperties(question, {
    offsetHeight: { value: 40 },
    offsetTop: { get: () => height },
    offsetParent: { value: find('[data-card-text]') },
  });
  const resize = (element: Element) => {
    if (observed.has(element)) resized();
  };
  const end = () =>
    find('[data-template]').style.getPropertyValue('--question-end');

  const stop = publishQuestionEnd(question);
  resize(question);
  expect(end()).toBe('100px');

  height = 80;
  resize(find('#description'));
  expect(end()).toBe('120px');

  height = 90;
  resize(find('header'));
  expect(end()).toBe('130px');

  stop?.();
  expect(observed.size).toBe(0);
});
