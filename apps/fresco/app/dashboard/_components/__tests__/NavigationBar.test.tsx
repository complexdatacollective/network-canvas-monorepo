import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';

import { NavigationBar } from '../NavigationBar';

const { pathname, signOut } = vi.hoisted(() => ({
  pathname: { current: '/dashboard' },
  signOut: vi.fn(() => Promise.resolve()),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('~/components/navigation/useSignOut', () => ({
  useSignOut: () => signOut,
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));

const renderAt = (path: string) => {
  pathname.current = path;
  return render(
    <FrescoI18nProvider
      initial={{
        locale: 'en',
        preference: null,
        requested: ['en'],
        userId: 'user',
      }}
      messages={{}}
    >
      <NavigationBar />
    </FrescoI18nProvider>,
  );
};

// jsdom applies no breakpoints, so the bar for a wide screen and the button for
// a narrow one are both present. The drawer's own links appear when it opens.
const openDrawer = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
  return screen.findByRole('dialog', { name: 'Mobile navigation' });
};

const currentLinks = (container: HTMLElement) =>
  within(container)
    .getAllByRole('link')
    .filter((link) => link.hasAttribute('aria-current'))
    .map((link) => [link.textContent, link.getAttribute('aria-current')]);

beforeEach(() => {
  signOut.mockClear();
});

describe('NavigationBar', () => {
  it.each([
    ['/dashboard', 'Dashboard', 'page'],
    ['/dashboard/activity', 'Dashboard', 'true'],
    ['/dashboard/protocols', 'Protocols', 'page'],
    ['/dashboard/protocols/x/draft/stages', 'Protocols', 'true'],
    ['/dashboard/participants', 'Participants', 'page'],
    ['/dashboard/interviews', 'Interviews', 'page'],
    ['/dashboard/settings', 'Settings', 'page'],
  ])('at %s marks only %s, as "%s"', async (path, name, current) => {
    renderAt(path);
    expect(
      currentLinks(screen.getByRole('navigation', { name: 'Fresco' })),
    ).toEqual([[name, current]]);
    expect(currentLinks(await openDrawer())).toEqual([[name, current]]);
  });

  it('signs out through the leave guard, from the bar and from the drawer', async () => {
    renderAt('/dashboard');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));

    const drawer = await openDrawer();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Sign out' }));
    await vi.waitFor(() => expect(signOut).toHaveBeenCalledTimes(2));
  });

  it('starts with a link that moves focus to the content of the page', () => {
    render(
      <main id="main-content" tabIndex={-1}>
        Content
      </main>,
    );
    renderAt('/dashboard');
    const skip = screen.getByRole('link', { name: 'Skip to the content' });
    const banner = screen.getByRole('banner');
    expect(within(banner).getAllByRole('link')[0]).toBe(skip);
    // `false`: the click is handled, and the address does not change.
    expect(fireEvent.click(skip)).toBe(false);
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it.each([
    ['/dashboard/protocols/example/draft/stages', 1],
    ['/dashboard/protocols', 0],
    ['/dashboard', 0],
  ])('has a link to the menu of a protocol at %s: %i', (page, count) => {
    renderAt(page);
    expect(
      screen.queryAllByRole('link', { name: 'Skip to the protocol menu' }),
    ).toHaveLength(count);
  });

  it('skips to the content of the page that is shown, not of one that was left', () => {
    render(
      <>
        <main id="main-content" tabIndex={-1} hidden data-testid="left" />
        <main id="main-content" tabIndex={-1} data-testid="shown" />
      </>,
    );
    // jsdom has no `checkVisibility`.
    screen.getByTestId('left').checkVisibility = () => false;
    renderAt('/dashboard');
    fireEvent.click(screen.getByRole('link', { name: 'Skip to the content' }));
    expect(screen.getByTestId('shown')).toHaveFocus();
  });
});
