// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { withEnglishFallback } from '~/lib/i18n/messages';

describe('withEnglishFallback', () => {
  const english = {
    Nav: { home: 'Home', search: 'Search' },
    Footer: { contact: 'Contact us' },
  };

  it('keeps each translated message and shows the rest in English', () => {
    expect(
      withEnglishFallback(english, { Nav: { home: 'Inicio' }, Footer: {} }),
    ).toEqual({
      Nav: { home: 'Inicio', search: 'Search' },
      Footer: { contact: 'Contact us' },
    });
  });

  it('shows a whole namespace in English when the translation has none of it', () => {
    expect(withEnglishFallback(english, { Nav: { home: 'Inicio' } })).toEqual({
      Nav: { home: 'Inicio', search: 'Search' },
      Footer: { contact: 'Contact us' },
    });
  });

  it('drops a translated message that English no longer has', () => {
    expect(
      withEnglishFallback(english, {
        Nav: { home: 'Inicio', old: 'Viejo' },
        Gone: { x: 'y' },
      }),
    ).toEqual({
      Nav: { home: 'Inicio', search: 'Search' },
      Footer: { contact: 'Contact us' },
    });
  });

  it('leaves the English catalog unchanged', () => {
    withEnglishFallback(english, { Nav: { home: 'Inicio' } });
    expect(english.Nav.home).toBe('Home');
  });
});
