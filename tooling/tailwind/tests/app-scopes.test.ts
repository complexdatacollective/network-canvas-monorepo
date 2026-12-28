import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  buildAppScopes,
  buildScopes,
  toDisplayColor,
  type Scope,
} from '../shared/theme-colors.ts';

const hex = (scope: Scope, token: string) =>
  toDisplayColor(scope.token(token)).toString({ format: 'hex' });

/**
 * An app with a theme of its own over the default one. What a browser shows
 * depends on the order of the blocks, because they have the same specificity.
 */
describe('the scopes of an app', () => {
  let directory = '';
  let file = '';
  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), 'app-scopes-'));
    file = join(directory, 'app.css');
    writeFileSync(
      file,
      `@layer theme {
        :root, [data-theme='light'] { --surface: #ff0000; --link: #00ff00; }
        [data-theme='dark'] { --surface: #0000ff; }
      }`,
    );
  });
  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  it('uses the values of the app for each theme', () => {
    const { light, dark } = buildAppScopes([file]);
    expect(hex(light, '--surface')).toBe('#f00');
    expect(hex(dark, '--surface')).toBe('#00f');
  });

  it('keeps the light value of a token that the app does not set for dark', () => {
    const { dark } = buildAppScopes([file]);
    expect(hex(dark, '--link')).toBe('#0f0');
    // The default theme derives this one from it on the same element.
    expect(hex(dark, '--surface-link')).toBe('#0f0');
  });

  it('uses the shared values for what the app does not set at all', () => {
    const app = buildAppScopes([file]);
    const shared = buildScopes();
    expect(hex(app.light, '--background')).toBe(
      hex(shared['default-light'], '--background'),
    );
    expect(hex(app.dark, '--background')).toBe(
      hex(shared['default-dark'], '--background'),
    );
  });

  it('is light inside an element that asks for it, and an interview is itself', () => {
    const app = buildAppScopes([file]);
    expect(hex(app['light-in-dark'], '--surface')).toBe('#f00');
    expect(hex(app['light-in-dark'], '--text')).toBe(hex(app.light, '--text'));
    for (const name of ['interview', 'interview-in-dark'] as const) {
      expect(hex(app[name], '--surface')).toBe(
        hex(buildScopes().interview, '--surface'),
      );
    }
  });

  it('needs a block for each of the three selectors', () => {
    const half = join(directory, 'half.css');
    writeFileSync(half, ':root { --surface: #ff0000; }');
    expect(() => buildAppScopes([half])).toThrow(/data-theme='dark'/);
  });
});
