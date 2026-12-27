import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  buildScopes,
  contrastRatio,
} from '@codaco/tailwind-config/theme-colors';

// Vitest runs from the app root.
const entry = readFileSync('src/styles/tailwind.css', 'utf8');

describe('the Tailwind entrypoint', () => {
  /**
   * Every workspace package Architect renders has to be named here. Tailwind
   * does not look inside one on its own, and each package points the scanner
   * at itself through its own `styles.css` — so a package whose glue is not
   * imported contributes its components without their utilities.
   *
   * Nothing fails loudly when that happens: the markup is correct and only the
   * layout is missing, which is how a stage name that used to wrap within its
   * column goes back to widening the hero instead.
   */
  it.each([
    '@codaco/fresco-ui/styles.css',
    '@codaco/protocol-builder/styles.css',
  ])('pulls in the class scanner for %s', (stylesheet) => {
    expect(entry).toContain(`@import '${stylesheet}';`);
  });

  // Both set the builder's page height in the same layer, so the later wins.
  it('imports the Architect theme after the styles of the builder', () => {
    const builder = entry.indexOf("'@codaco/protocol-builder/styles.css'");
    expect(builder).toBeGreaterThan(-1);
    expect(entry.indexOf('architect-theme.css')).toBeGreaterThan(builder);
  });
});

describe('the Tailwind entrypoint of the preview window', () => {
  const previewEntry = readFileSync('src/styles/preview.css', 'utf8');

  it.each([
    '@codaco/fresco-ui/styles.css',
    '@codaco/interview/styles.css',
    '@codaco/protocol-builder/styles.css',
  ])('pulls in the class scanner for %s', (stylesheet) => {
    expect(previewEntry).toContain(`@import '${stylesheet}';`);
  });
});

describe('the Architect theme', () => {
  const theme = readFileSync('src/styles/architect-theme.css', 'utf8');

  it.each([
    '--builder-highlight: var(--action);',
    '--protocol-builder-page-height: var(--architect-route-height, 100dvh);',
  ])('sets %s for the protocol builder', (declaration) => {
    expect(theme).toContain(declaration);
  });

  // The overrides are the first `:root` block of the file.
  const overrides = /:root \{([^}]*)\}/.exec(
    theme.replace(/\/\*[\s\S]*?\*\//g, ''),
  )?.[1];
  // They apply to the same element as the shared theme.
  const scope = buildScopes()['default-light'].withLayer(
    'architect',
    new Map(
      [...(overrides ?? '').matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(
        ([, name = '', value = '']) => [name, value.replace(/\s+/g, ' ')],
      ),
    ),
  );
  const ratio = (ink: string, fill: string) =>
    contrastRatio(scope.token(ink), scope.token(fill));

  it('derives the shared tokens from the colours of Architect', () => {
    expect(scope.computed('--primary-ink')).toBe(scope.computed('--primary'));
    expect(scope.computed('--primary-ink')).toBe(scope.computed('--success'));
  });

  // WCAG 2.2 AA for text of a normal size.
  it.each([
    ['--primary-contrast', '--primary'],
    ['--success-contrast', '--success'],
    ['--primary-ink', '--background'],
    ['--primary-ink', '--surface-1'],
    ['--destructive-ink', '--background'],
    ['--destructive-ink', '--surface'],
    ['--destructive-ink', '--surface-1'],
    ['--destructive-strong', '--surface-2'],
    ['--destructive-strong', '--surface-3'],
    ['--destructive-strong', '--surface-4'],
    ['--surface-accent-destructive', '--surface-accent'],
    ['--surface-accent-destructive', '--surface-accent-1'],
  ])('draws %s on %s with enough contrast', (ink, fill) => {
    expect(ratio(ink, fill)).toBeGreaterThanOrEqual(4.5);
  });
});
