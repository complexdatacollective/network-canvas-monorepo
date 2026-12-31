import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { ArchitectI18nProvider } from '~/i18n/ArchitectI18nProvider';
import { architectCatalogSource } from '~/locales/catalogs';
import { COLOR_THEME_KEY } from '~/utils/storageNames';

import { setColorTheme } from '../colorTheme';
import ColorThemeSwitcher from '../ColorThemeSwitcher';

beforeAll(() => architectCatalogSource.load('en-GB'));
beforeEach(() => {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  localStorage.clear();
  setColorTheme('system');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  setColorTheme('system');
});

const renderSwitcher = (
  props: Parameters<typeof ColorThemeSwitcher>[0] = { view: 'desktop' },
) =>
  render(
    <ArchitectI18nProvider>
      <ColorThemeSwitcher {...props} />
    </ArchitectI18nProvider>,
  );

const trigger = (choice: 'light' | 'dark' | 'system') =>
  screen.getByRole('button', { name: `Color theme: ${choice}` });

it('applies and saves the choice that is made in its menu', () => {
  renderSwitcher();
  fireEvent.click(trigger('system'));
  expect(
    screen
      .getAllByRole('menuitemradio')
      .map((option) => [
        option.textContent,
        option.getAttribute('aria-checked'),
      ]),
  ).toEqual([
    ['Light', 'false'],
    ['Dark', 'false'],
    ['System', 'true'],
  ]);

  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Dark' }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  expect(localStorage.getItem(COLOR_THEME_KEY)).toBe('dark');
  expect(trigger('dark')).toBeInTheDocument();
});

it('shows the same choice in each header that it is in', () => {
  render(
    <ArchitectI18nProvider>
      <ColorThemeSwitcher view="desktop" />
      <ColorThemeSwitcher view="mobile" className="text-lg" />
    </ArchitectI18nProvider>,
  );
  const [first] = screen.getAllByRole('button', {
    name: 'Color theme: system',
  });
  if (!first) throw new Error('No switcher');
  fireEvent.click(first);
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Light' }));
  // The open menu hides the rest of the page from assistive technology while
  // it is on its way out.
  expect(
    screen.getAllByRole('button', { name: 'Color theme: light', hidden: true }),
  ).toHaveLength(2);
});

it('dresses its button as the row that it is in, with the choice in words', () => {
  renderSwitcher({ view: 'mobile', className: 'text-lg' });
  const button = trigger('system');
  expect(button).toHaveClass('text-lg');
  expect(button).toHaveTextContent('Color theme: system');
  fireEvent.click(button);
  expect(screen.getAllByRole('menuitemradio')).toHaveLength(3);
});
