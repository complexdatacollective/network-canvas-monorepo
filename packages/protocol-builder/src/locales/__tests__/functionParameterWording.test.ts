// Reads only the committed English catalog, as catalogs.test.ts does.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const localesDir = dirname(dirname(fileURLToPath(import.meta.url)));

const english = JSON.parse(
  readFileSync(join(localesDir, 'en.json'), 'utf8'),
) as Record<string, { defaultMessage: string; description?: string }>;

/**
 * The entries about functions: those of the functions themselves, and
 * those of the rule editor and its descriptions that mention a function.
 */
const aboutFunctions = Object.entries(english).filter(
  ([id, { defaultMessage, description = '' }]) =>
    id.startsWith('protocolBuilder.functions.') ||
    /\bfunction\b/iu.test(`${defaultMessage} ${description}`),
);

describe('the English wording about functions', () => {
  it('calls the values that a function is given its parameters, never its settings', () => {
    expect(aboutFunctions.length).toBeGreaterThan(0);
    const saysSettings = aboutFunctions
      .filter(([, { defaultMessage, description = '' }]) =>
        /\bsettings? of (?:a|the|this|its) function\b|\bfunction(?:’s|'s)? (?:with|whose|has no) settings?\b|\bits settings\b/iu.test(
          `${defaultMessage} ${description}`,
        ),
      )
      .map(([id]) => id);
    expect(saysSettings).toEqual([]);
  });

  it('has no entry of the functions that says “setting”', () => {
    const saysSettings = Object.entries(english)
      .filter(([id]) => id.startsWith('protocolBuilder.functions.'))
      .filter(([, { defaultMessage, description = '' }]) =>
        /\bsettings?\b/iu.test(`${defaultMessage} ${description}`),
      )
      .map(([id]) => id);
    expect(saysSettings).toEqual([]);
  });
});
