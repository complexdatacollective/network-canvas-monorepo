import { describe, expect, it } from 'vitest';

import { sectionId } from '../taxonomy.ts';
import { validateSection } from '../validation.ts';

const settings = (name: string) => ({
  name,
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
});

describe("the settings section's protocol name", () => {
  const id = sectionId({ kind: 'settings' });

  it('is accepted in any script', () => {
    expect(validateSection(id, settings('Étude des réseaux'))).toEqual({
      success: true,
    });
  });

  // The rule is the protocol schema's own, so a write the assembled protocol
  // would refuse is refused here too.
  it('is refused with a character that XML cannot store', () => {
    const bell = String.fromCharCode(0x7);
    expect(validateSection(id, settings(`Friendship${bell} study`))).toEqual({
      success: false,
      issues: [
        expect.objectContaining({
          path: ['name'],
          message: expect.stringContaining(
            'A protocol name cannot contain a character that a GraphML file cannot store',
          ),
        }),
      ],
    });
  });
});
