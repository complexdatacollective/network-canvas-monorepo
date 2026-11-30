import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

// Regression guard for #673 (decision #12): `layout.allowPositioning` is
// vestigial, so the Sociogram must never read it. Every prompt lets nodes be
// moved, so the Sociogram never restricts repositioning either.
// `Sociogram.prompts.test.tsx` shows the behaviour; this guards that no
// setting can decide it.
const sociogramSource = readFileSync(
  resolve(__dirname, '../Sociogram.tsx'),
  'utf8',
);

describe('Sociogram repositioning', () => {
  it('never reads layout.allowPositioning', () => {
    expect(sociogramSource).not.toContain('allowPositioning');
  });

  it('never restricts repositioning', () => {
    expect(sociogramSource).not.toContain('allowRepositioning');
  });
});
