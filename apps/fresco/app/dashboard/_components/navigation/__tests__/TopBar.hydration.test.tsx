import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { AppI18nProvider } from '@codaco/app-i18n/react';
import { frescoLocales } from '~/i18n/locales';

const { mockUsePrefersReducedMotion } = vi.hoisted(() => ({
  mockUsePrefersReducedMotion: vi.fn<() => boolean | null>(),
}));

// Only the preference is stubbed, so it can return the `null` that only the
// server ever sees. The real `motion/react` stays in place so the bar still
// resolves `initial` into markup; replacing it would reduce this to a test of
// the mock.
vi.mock('@codaco/fresco-ui/reducedMotion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codaco/fresco-ui/reducedMotion')>()),
  usePrefersReducedMotion: mockUsePrefersReducedMotion,
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }));

// The list of languages needs the account's preference, and signing out calls
// a server action. Neither is part of what is tested here.
vi.mock('~/i18n/FrescoLocaleSwitcher', () => ({ default: () => <div /> }));
vi.mock('~/i18n/FrescoI18nProvider', () => ({
  useFrescoLocale: () => ({ locale: 'en' }),
}));
vi.mock('~/actions/auth', () => ({ logout: vi.fn() }));

import TopBar from '../TopBar';

/**
 * `usePrefersReducedMotion()` answers `null` on the server and `true`/`false`
 * on the client, so nothing the server serialises may depend on it. React
 * reports a style that differs as an attribute mismatch it "won't patch up"
 * and not through `onRecoverableError`, so a hydration-error spy cannot see
 * it. Comparing the server markup across the three answers can.
 */
const serverMarkupFor = (preference: boolean | null) => {
  mockUsePrefersReducedMotion.mockReturnValue(preference);
  return renderToString(
    <AppI18nProvider locale="en" locales={frescoLocales}>
      <TopBar />
    </AppI18nProvider>,
  );
};

describe('dashboard top bar server markup', () => {
  it('does not depend on the reduced-motion preference', () => {
    const server = serverMarkupFor(null);

    expect(serverMarkupFor(false)).toBe(server);
    expect(serverMarkupFor(true)).toBe(server);
  });
});
