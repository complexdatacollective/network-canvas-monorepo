import { afterEach, describe, expect, it } from 'vitest';

import { isInPopup } from '../richText/popups';

const elementOf = (selector: string): Element => {
  const element = document.querySelector(selector);
  if (element === null) throw new Error(`No ${selector}`);
  return element;
};

describe('isInPopup', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('counts everything drawn for a popup, but nothing on the page', () => {
    document.body.innerHTML = `
      <div id="text"></div>
      <button id="elsewhere"></button>
      <span id="outer-guard" data-base-ui-focus-guard></span>
      <div data-base-ui-portal>
        <div id="backdrop"></div>
        <span id="guard" data-base-ui-focus-guard></span>
        <div role="dialog"><button id="control"></button></div>
      </div>
      <div role="menu"><button id="item"></button></div>`;
    const inPopup = (selector: string) =>
      isInPopup(elementOf(selector), elementOf('#text'));

    for (const part of [
      '#outer-guard',
      '#backdrop',
      '#guard',
      '#control',
      '#item',
    ]) {
      expect(inPopup(part), part).toBe(true);
    }
    expect(inPopup('#elsewhere')).toBe(false);
  });

  it('takes a dialog that contains the text for the page', () => {
    document.body.innerHTML = `
      <div data-base-ui-portal>
        <div role="dialog">
          <div id="text"></div>
          <button id="save"></button>
        </div>
        <div data-base-ui-portal><div id="backdrop"></div></div>
      </div>`;
    const text = elementOf('#text');
    expect(isInPopup(elementOf('#save'), text)).toBe(false);
    expect(isInPopup(elementOf('#backdrop'), text)).toBe(true);
  });
});
