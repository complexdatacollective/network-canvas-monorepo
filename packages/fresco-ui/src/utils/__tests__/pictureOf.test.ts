import { describe, expect, it } from 'vitest';

import { pictureOf } from '../pictureOf';

const drawnFrom = (html: string) => {
  const element = document.createElement('div');
  element.innerHTML = html;
  return element;
};

const pictureIn = (element: Element) => {
  const place = document.createElement('div');
  place.append(pictureOf(element));
  return place;
};

describe('pictureOf', () => {
  it('shows what was typed, ticked and chosen', () => {
    const element = drawnFrom(`
      <input type="text" value="Before" />
      <input type="checkbox" />
      <select><option>One</option><option>Two</option></select>
    `);
    const text = element.querySelector<HTMLInputElement>('[type="text"]');
    const box = element.querySelector<HTMLInputElement>('[type="checkbox"]');
    const select = element.querySelector('select');
    if (text === null || box === null || select === null) {
      throw new Error('The fixture has no controls.');
    }
    text.value = 'After';
    box.checked = true;
    select.selectedIndex = 1;

    const picture = pictureIn(element);

    expect(picture.querySelector('[type="text"]')).toHaveValue('After');
    expect(picture.querySelector('[type="checkbox"]')).toBeChecked();
    expect(picture.querySelector('select')).toHaveValue('Two');
  });

  it('has nothing that the page could find in place of the element', () => {
    const element = drawnFrom(`
      <label id="label" for="input">Label</label>
      <input
        id="input"
        name="resource"
        class="drawn"
        aria-labelledby="label"
        aria-describedby="hint"
        data-field-name="resource"
      />
    `);
    element.id = 'contents';

    const picture = pictureIn(element);

    expect(picture.querySelector('[id], [for], [name]')).toBeNull();
    expect(
      picture.querySelector('input')?.getAttributeNames().toSorted(),
    ).toEqual(['class']);
    expect(picture).toHaveTextContent('Label');
    // The element itself is left as it is.
    expect(element.id).toBe('contents');
    expect(element.querySelector('[name="resource"]')).not.toBeNull();
  });
});
