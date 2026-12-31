import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  type AppScopeName,
  buildAppScopes,
  compositeOver,
  contrastRatio,
  declarationsFor,
  parseColor,
  type Scope,
  toDisplayColor,
} from '@codaco/tailwind-config/theme-colors';

/**
 * Architect's own colors, read from its stylesheets, in both themes. The
 * colors of the design system have the same test in `tooling/tailwind`.
 */

// Vitest runs from the app root.
const THEME = resolve('src/styles/architect-theme.css');
const PAPERS = resolve('src/styles/cut-paper.css');
const scopes = buildAppScopes([THEME, PAPERS]);

const AA_TEXT = 4.5;
const THEMES = ['light', 'dark'] as const satisfies readonly AppScopeName[];

const displayed = (scope: Scope, token: string) =>
  toDisplayColor(scope.token(token)).toString({ format: 'hex' });

/**
 * The tokens on which two elements differ. `--color-*` names are left out:
 * Tailwind writes their values into the utilities, and never onto an element.
 */
const differences = (one: Scope, other: Scope) =>
  one
    .propertyNames()
    .filter((name) => !name.startsWith('--color-'))
    .filter((name) => one.computed(name) !== other.computed(name))
    .toSorted();

describe('text on a fill', () => {
  const pairs = scopes.light
    .propertyNames()
    .filter(
      (name) => name.endsWith('-contrast') && !name.startsWith('--color-'),
    )
    // What a list draws while an item is dragged has no fill of its own.
    .filter((name) => name !== '--sortable-contrast')
    .map((contrast) => ({
      contrast,
      fill:
        contrast === '--destructive-box-contrast'
          ? '--destructive'
          : contrast.replace(/-contrast$/, ''),
    }));

  const ratios = THEMES.flatMap((theme) =>
    pairs.map(({ fill, contrast }) => ({
      name: `${theme}: ${contrast} on ${fill}`,
      ratio: contrastRatio(
        scopes[theme].token(contrast),
        scopes[theme].token(fill),
      ),
    })),
  );

  /**
   * Decisions of the owner of the design: a colored button keeps its brand
   * color and its white text, and no brand color is made darker for contrast.
   * The list is compared as a whole, so a new shortfall fails the test, and so
   * does one that is no longer there.
   */
  const KNOWN_FAILURES = [
    'light: --info-contrast on --info',
    'light: --primary-contrast on --primary',
    'light: --success-contrast on --success',
    'light: --warning-contrast on --warning',
    'dark: --info-contrast on --info',
    'dark: --primary-contrast on --primary',
    'dark: --success-contrast on --success',
    'dark: --warning-contrast on --warning',
  ];

  it('finds the pairs of the design system and those of Architect', () => {
    expect(pairs.length).toBeGreaterThan(25);
    expect(pairs).toContainEqual({
      fill: '--fresco-purple',
      contrast: '--fresco-purple-contrast',
    });
  });

  it('has a contrast of 4.5:1, except where the brand decides otherwise', () => {
    expect(
      ratios
        .filter(({ ratio }) => ratio < AA_TEXT)
        .map(({ name }) => name)
        .toSorted(),
    ).toEqual(KNOWN_FAILURES.toSorted());
  });
});

describe('text on the surfaces of the dark theme', () => {
  const { dark } = scopes;
  const GROUNDS = [
    '--background',
    '--paper-page',
    '--paper-table',
    '--surface',
    '--surface-1',
    '--surface-2',
    '--surface-3',
    '--surface-4',
    '--surface-popover',
    '--input',
  ];

  it.each(GROUNDS)('is readable on %s, also where it is faint', (ground) => {
    const background = dark.token(ground);
    const ink = dark.token('--text');
    expect(contrastRatio(ink, background)).toBeGreaterThanOrEqual(7);
    // The `hint` utility, and what else is drawn in `text-current/70`.
    expect(
      contrastRatio(compositeOver(ink, 0.7, background), background),
    ).toBeGreaterThanOrEqual(AA_TEXT);
  });

  // Those on which links and messages are drawn: a page, a card, a card inside
  // a card, a dialog and a field.
  it.each([
    '--background',
    '--surface',
    '--surface-1',
    '--surface-popover',
    '--input',
  ])('is readable on %s in the color of a link or of an error', (ground) => {
    const background = dark.token(ground);
    for (const ink of [
      '--link',
      '--destructive-ink',
      '--surface-destructive',
    ]) {
      expect(
        contrastRatio(dark.token(ink), background),
        ink,
      ).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it('is lighter on each surface that lies on another one', () => {
    const lightness = [
      '--background',
      '--surface',
      '--surface-1',
      '--surface-2',
      '--surface-3',
      '--surface-4',
    ].map((name) => dark.token(name).to('oklch').coords[0] ?? 0);
    expect(lightness).toEqual(lightness.toSorted((a, b) => a - b));
    expect(new Set(lightness).size).toBe(lightness.length);
  });
});

/**
 * Architect's values for `:root` come after the dark theme of the design
 * system and have the same specificity. A token that has one for `:root` only
 * therefore keeps its light value on a dark page, which is easily missed.
 */
describe('a token that Architect sets for the page', () => {
  /** The same in both themes: brand colors, whose text is white in both. */
  const THE_SAME_IN_BOTH = new Set([
    '--action',
    '--active',
    '--builder-highlight',
    '--fresco-purple',
    '--fresco-purple-contrast',
    '--rules-assert',
    '--sortable-contrast',
  ]);
  /** Not colors. */
  const MEASURES = new Set([
    '--architect-nav-bar-reach',
    '--architect-nav-height',
    '--architect-site-nav-height',
    '--architect-site-nav-shown',
    '--architect-stage-hero-height',
    '--paper-ease',
    '--protocol-builder-page-height',
  ]);

  it.each([
    ['architect-theme.css', THEME],
    ['cut-paper.css', PAPERS],
  ])('is decided for the dark theme as well: %s', (_name, file) => {
    const page = [...declarationsFor(file, ':root').keys()];
    const night = declarationsFor(file, "[data-theme='dark']");
    expect(page.length).toBeGreaterThan(5);
    expect(
      page.filter(
        (token) =>
          !night.has(token) &&
          !THE_SAME_IN_BOTH.has(token) &&
          !MEASURES.has(token),
      ),
    ).toEqual([]);
  });

  it('is only listed as the same in both themes while it is', () => {
    for (const token of THE_SAME_IN_BOTH) {
      expect(displayed(scopes.dark, token), token).toBe(
        displayed(scopes.light, token),
      );
    }
  });
});

describe('a part of the page with colors of its own', () => {
  it('is exactly the light theme inside a dark page, where it asks for it', () => {
    // A name that only the dark block uses, for its other values.
    expect(differences(scopes['light-in-dark'], scopes.light)).toEqual([
      '--night-hue',
    ]);
  });

  it('is the same interview in both themes', () => {
    // An interview takes these from the page around it. A shadow is a little
    // darker in the dark theme; an alert of an interview has no tint; and
    // nothing in an interview is drawn with paper.
    const INHERITED =
      /^--(?:(?:effect-)?shadow(?:-.*)?|alert-tint|paper-.*|night-hue)$/;
    expect(
      differences(scopes['interview-in-dark'], scopes.interview).filter(
        (name) => !INHERITED.test(name),
      ),
    ).toEqual([]);
  });
});

/** The colors that are written out before any stylesheet has arrived. */
describe('the page before the app has started', () => {
  const html = readFileSync('index.html', 'utf8');

  it.each([
    ['light', /\n {6}#boot-loader \{[^}]*background-color: (#[\da-f]{6});/],
    [
      'dark',
      /\[data-theme='dark'\] #boot-loader \{\s*background-color: (#[\da-f]{6});/,
    ],
  ] as const)('has the background of the %s theme', (theme, pattern) => {
    const written = pattern.exec(html)?.[1];
    if (written === undefined) throw new Error('No background found');
    const expected = toDisplayColor(scopes[theme].token('--background')).coords;
    for (const [index, channel] of toDisplayColor(
      parseColor(written),
    ).coords.entries()) {
      // The light one was written down from an older, slightly different value.
      expect(
        Math.abs((channel ?? 0) - (expected[index] ?? 0)) * 255,
      ).toBeLessThan(theme === 'dark' ? 1.5 : 4);
    }
  });
});
