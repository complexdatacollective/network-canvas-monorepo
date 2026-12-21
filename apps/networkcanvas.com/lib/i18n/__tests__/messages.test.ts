import { describe, expect, it, vi } from 'vitest';

import { loadLocaleMessages } from '~/lib/i18n/messages';
import en from '~/messages/en.json';

// A Spanish catalog from before the translation pass: it translates one
// message, still has a message that the English no longer has, and has a
// string where the English now has a group of messages.
vi.mock('~/messages/es.json', () => ({
  default: {
    Hero: { headline: 'Titular traducido', removedMessage: 'Eliminado' },
    Footer: 'Ya no es un grupo',
  },
}));

describe('loadLocaleMessages', () => {
  const spanish = loadLocaleMessages('es');

  it('uses the translation of a message where there is one', () => {
    expect(spanish.Hero).toMatchObject({ headline: 'Titular traducido' });
  });

  it('shows the English of a message that has not been translated', () => {
    expect(spanish.Footer).toEqual(en.Footer);
    expect(spanish.Hero).toMatchObject({ description: en.Hero.description });
  });

  it('leaves out a message that the English no longer has', () => {
    expect(spanish.Hero).not.toHaveProperty('removedMessage');
  });
});
