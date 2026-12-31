import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compile } from 'tailwindcss';
import { beforeAll, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const tailwindRoot = dirname(
  fileURLToPath(import.meta.resolve('tailwindcss/package.json')),
);

/** The shared variant as it is written, without the rest of that stylesheet. */
const darkVariant = () => {
  const css = readFileSync(
    resolve(here, '../../../../tooling/tailwind/fresco/utilities.css'),
    'utf8',
  );
  const [variant] = /^@custom-variant dark .*;$/m.exec(css) ?? [];
  if (variant === undefined) throw new Error('No variant with this name');
  return variant;
};

// An arbitrary property needs no theme, so the variant is compiled on its own.
const CLASS = 'dark:[color:red]';

beforeAll(async () => {
  const compiler = await compile(
    `@import 'tailwindcss/utilities'; ${darkVariant()}`,
    {
      base: here,
      loadStylesheet: async () => {
        const path = resolve(tailwindRoot, 'utilities.css');
        return {
          path,
          base: dirname(path),
          content: readFileSync(path, 'utf8'),
        };
      },
    },
  );
  const style = document.createElement('style');
  style.textContent = compiler.build([CLASS]);
  document.head.append(style);
});

const selector = () => {
  const found: string[] = [];
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) found.push(rule.selectorText);
      if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) visit(sheet.cssRules);
  const [only, ...rest] = found;
  if (only === undefined || rest.length > 0) {
    throw new Error(`Expected one rule, and found ${found.length}`);
  }
  return only;
};

const isDark = (html: string) => {
  document.body.innerHTML = html;
  const element = document.querySelector('[data-here]');
  if (element === null) throw new Error('Nothing to look at');
  element.className = CLASS;
  return element.matches(selector());
};

describe('the dark variant', () => {
  it('applies to what is inside a dark page', () => {
    expect(isDark('<div data-theme="dark"><p data-here></p></div>')).toBe(true);
  });

  it('does not apply to a light page, or to one with no theme', () => {
    expect(isDark('<div data-theme="light"><p data-here></p></div>')).toBe(
      false,
    );
    expect(isDark('<div><p data-here></p></div>')).toBe(false);
  });

  it('leaves alone a light element in a dark page, and what is inside it', () => {
    expect(
      isDark(
        '<div data-theme="dark"><p data-theme="light" data-here></p></div>',
      ),
    ).toBe(false);
    expect(
      isDark(
        '<div data-theme="dark"><div data-theme="light"><i><p data-here></p></i></div></div>',
      ),
    ).toBe(false);
    // Beside the light element, the page is still dark.
    expect(
      isDark(
        '<div data-theme="dark"><div data-theme="light"></div><p data-here></p></div>',
      ),
    ).toBe(true);
  });

  // Every way in which up to three elements with a theme can lie inside each
  // other, with the utility on something inside the last one, and on the last
  // one itself.
  const themes = ['light', 'dark'];
  const one = themes.map((theme) => [theme]);
  const two = one.flatMap((outer) => themes.map((theme) => [...outer, theme]));
  const three = two.flatMap((outer) =>
    themes.map((theme) => [...outer, theme]),
  );
  it.each([...one, ...two, ...three].map((nested) => [nested.join(' > ')]))(
    'follows the last theme of %s',
    (nested) => {
      const around = nested.split(' > ');
      const last = around.at(-1);
      const wrap = (content: string, outer: string[]) =>
        outer.reduceRight(
          (inner, theme) => `<div data-theme="${theme}"><i>${inner}</i></div>`,
          content,
        );
      expect(isDark(wrap('<p data-here></p>', around))).toBe(last === 'dark');
      expect(
        isDark(
          wrap(`<p data-theme="${last}" data-here></p>`, around.slice(0, -1)),
        ),
      ).toBe(last === 'dark');
    },
  );
});
