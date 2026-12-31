import type { ThemeSwitcherTheme } from '@codaco/fresco-ui/navigation/ThemeSwitcher';
import { COLOR_THEME_KEY } from '~/utils/storageNames';

/** `system` follows the setting of the device, also while Architect is open. */
export type ColorTheme = ThemeSwitcherTheme;

const DARK_QUERY = '(prefers-color-scheme: dark)';

const listeners = new Set<() => void>();
let current: ColorTheme | undefined;

const readSaved = (): ColorTheme => {
  try {
    const saved = window.localStorage.getItem(COLOR_THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
};

const deviceIsDark = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia(DARK_QUERY).matches;

const apply = () => {
  const theme = getColorTheme();
  const isDark = theme === 'dark' || (theme === 'system' && deviceIsDark());
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
};

const change = (theme: ColorTheme) => {
  current = theme;
  apply();
  for (const listener of listeners) listener();
};

export const getColorTheme = (): ColorTheme => {
  current ??= readSaved();
  return current;
};

export const setColorTheme = (theme: ColorTheme) => {
  try {
    if (theme === 'system') window.localStorage.removeItem(COLOR_THEME_KEY);
    else window.localStorage.setItem(COLOR_THEME_KEY, theme);
  } catch {
    // The choice still applies until this tab is closed.
  }
  change(theme);
};

export const subscribeToColorTheme = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * Applies the researcher's choice, and keeps up with the device's own setting
 * and with a choice that is made in another tab. `public/theme.js` has already
 * chosen the colors that the page was first drawn in.
 */
export const startColorTheme = () => {
  apply();
  if (typeof window.matchMedia === 'function') {
    window.matchMedia(DARK_QUERY).addEventListener('change', apply);
  }
  window.addEventListener('storage', (event) => {
    // The key is null when the other tab clears everything.
    if (event.key === COLOR_THEME_KEY || event.key === null) {
      change(readSaved());
    }
  });
};
