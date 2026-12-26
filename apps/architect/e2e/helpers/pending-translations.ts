import ar from '../../src/locales/ar.json' with { type: 'json' };
import en from '../../src/locales/en.json' with { type: 'json' };

/**
 * The English of every message that has no Arabic translation yet, which
 * Architect shows in English until the translation pass before a release (see
 * "Write English only" in the root CLAUDE.md). There is none where complete
 * translations are required, as they are for a release.
 */
export const pendingArabicTranslations = (): string[] =>
  process.env.REQUIRE_COMPLETE_TRANSLATIONS === 'true'
    ? []
    : Object.entries(en)
        .filter(([id]) => !(id in ar))
        .map(([, { defaultMessage }]) => defaultMessage);
