import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '@codaco/fresco-ui/Tooltip';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import { frescoCatalogSource } from '~/src/locales/catalogs';

import TopBar from '../TopBar';

const { pathname, signOut, updateLocale } = vi.hoisted(() => ({
  pathname: { current: '/dashboard' },
  signOut: vi.fn(() => Promise.resolve()),
  updateLocale: vi.fn(() => Promise.resolve({ success: true })),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('~/components/navigation/useSignOut', () => ({
  useSignOut: () => signOut,
}));
vi.mock('~/actions/locale', () => ({ updateLocale }));

await frescoCatalogSource.load('es');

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
      <TooltipProvider>
        <TopBar />
      </TooltipProvider>
    </FrescoI18nProvider>,
  );
};

// jsdom applies no breakpoints, so the bar for a wide screen and the button for
// a narrow one are both present. The menu's own links appear when it opens.
const openMenu = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
  return screen.findByRole('dialog', { name: 'Menu' });
};

const focused = () =>
  document.activeElement instanceof HTMLElement ? document.activeElement : null;

const currentLinks = (container: HTMLElement) =>
  within(container)
    .getAllByRole('link')
    .filter((link) => link.hasAttribute('aria-current'))
    .map((link) => [link.textContent, link.getAttribute('aria-current')]);

beforeEach(() => {
  signOut.mockClear();
});

describe('TopBar', () => {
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
    expect(currentLinks(await openMenu())).toEqual([[name, current]]);
  });

  it('signs out through the leave guard, from the bar and from the menu', async () => {
    renderAt('/dashboard');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledTimes(1);

    const menu = await openMenu();
    fireEvent.click(within(menu).getByRole('button', { name: 'Sign out' }));
    expect(signOut).toHaveBeenCalledTimes(2);
  });

  it('closes the menu when a link in it is followed', async () => {
    renderAt('/dashboard');
    const menu = await openMenu();
    const link = within(menu).getByRole('link', { name: 'Participants' });
    link.addEventListener('click', (event) => event.preventDefault());
    fireEvent.click(link);
    expect(
      screen.queryByRole('dialog', { name: 'Menu' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the menu open, with focus in it, when the language changes', async () => {
    renderAt('/dashboard');
    const menu = await openMenu();
    const participants = within(menu).getByRole('link', {
      name: 'Participants',
    });
    fireEvent.click(
      within(menu).getByRole('combobox', { name: /^Interface language/ }),
    );
    fireEvent.click(await screen.findByRole('option', { name: 'Español' }));

    expect(
      await within(menu).findByRole('link', { name: 'Participantes' }),
    ).toBe(participants);
    expect(menu).toBeVisible();
    await waitFor(() => expect(menu).toContainElement(focused()));
  });

  it('starts with a link that moves focus to the content of the page', () => {
    pathname.current = '/dashboard';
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
