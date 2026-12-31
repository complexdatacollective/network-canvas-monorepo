import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COLOR_THEME_KEY } from '~/utils/storageNames';

/** The device's own setting, which a test can change as a person would. */
const createDevice = (dark: boolean) => {
  const query = Object.assign(new EventTarget(), { matches: dark });
  return {
    matchMedia: vi.fn((text: string) => {
      if (text !== '(prefers-color-scheme: dark)') {
        throw new Error(`Unexpected media query: ${text}`);
      }
      return query;
    }),
    setDark: (value: boolean) => {
      query.matches = value;
      query.dispatchEvent(new Event('change'));
    },
  };
};

const stubDevice = (dark: boolean) => {
  const device = createDevice(dark);
  vi.stubGlobal('matchMedia', device.matchMedia);
  return device;
};

const blockStorage = () =>
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Storage is blocked', 'SecurityError');
  });

const shownTheme = () => document.documentElement.dataset.theme;

/** A new copy of the module, as a page that has just been loaded has. */
const loadModule = async () => {
  vi.resetModules();
  return import('../colorTheme');
};

/** What another tab does to this one when it writes to storage. */
const changeInAnotherTab = (value: string | null) => {
  if (value === null) localStorage.removeItem(COLOR_THEME_KEY);
  else localStorage.setItem(COLOR_THEME_KEY, value);
  window.dispatchEvent(
    new StorageEvent('storage', { key: COLOR_THEME_KEY, newValue: value }),
  );
};

// `startColorTheme` listens to the window for as long as the page is open.
// Each test starts it again, so its listeners are removed between tests.
const stopListening = new Set<() => void>();
beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, 'addEventListener').mockImplementation(
    (type: string, listener: EventListenerOrEventListenerObject) => {
      add(type, listener);
      stopListening.add(() => window.removeEventListener(type, listener));
    },
  );
});
afterEach(() => {
  for (const stop of stopListening) stop();
  stopListening.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('the script that runs before the page is drawn', () => {
  // Vitest runs from the app root.
  const script = readFileSync('public/theme.js', 'utf8');

  const runScript = () => {
    runInContext(
      script,
      createContext({
        document,
        matchMedia: window.matchMedia,
        get localStorage() {
          return window.localStorage;
        },
      }),
    );
    const theme = shownTheme();
    delete document.documentElement.dataset.theme;
    return theme;
  };

  const cases = [null, 'light', 'dark', 'system', 'DARK', ''].flatMap((saved) =>
    [true, false].map((deviceIsDark) => ({ saved, deviceIsDark })),
  );

  it.each(cases)(
    'chooses what the app chooses: saved $saved, dark device $deviceIsDark',
    async ({ saved, deviceIsDark }) => {
      stubDevice(deviceIsDark);
      if (saved !== null) localStorage.setItem(COLOR_THEME_KEY, saved);

      const expected =
        saved === 'light' || saved === 'dark'
          ? saved
          : deviceIsDark
            ? 'dark'
            : 'light';
      expect(runScript()).toBe(expected);

      const { startColorTheme } = await loadModule();
      startColorTheme();
      expect(shownTheme()).toBe(expected);
    },
  );

  it.each([true, false])(
    'follows the device where storage is blocked: dark device %s',
    async (deviceIsDark) => {
      stubDevice(deviceIsDark);
      localStorage.setItem(COLOR_THEME_KEY, deviceIsDark ? 'light' : 'dark');
      blockStorage();

      const expected = deviceIsDark ? 'dark' : 'light';
      expect(runScript()).toBe(expected);

      const { startColorTheme, getColorTheme } = await loadModule();
      startColorTheme();
      expect(shownTheme()).toBe(expected);
      expect(getColorTheme()).toBe('system');
    },
  );
});

describe('the choice of a theme', () => {
  it('is applied, saved and reported', async () => {
    stubDevice(false);
    const { getColorTheme, setColorTheme, subscribeToColorTheme } =
      await loadModule();
    const listener = vi.fn();
    const unsubscribe = subscribeToColorTheme(listener);

    setColorTheme('dark');
    expect(shownTheme()).toBe('dark');
    expect(getColorTheme()).toBe('dark');
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    setColorTheme('light');
    expect(shownTheme()).toBe('light');
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBe('light');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('leaves nothing in storage when it is the device', async () => {
    stubDevice(true);
    localStorage.setItem(COLOR_THEME_KEY, 'light');
    const { getColorTheme, setColorTheme } = await loadModule();
    expect(getColorTheme()).toBe('light');

    setColorTheme('system');
    expect(localStorage.getItem(COLOR_THEME_KEY)).toBeNull();
    expect(shownTheme()).toBe('dark');
  });

  it('applies to the open page where storage is blocked', async () => {
    stubDevice(false);
    blockStorage();
    const { getColorTheme, setColorTheme } = await loadModule();
    setColorTheme('dark');
    expect(shownTheme()).toBe('dark');
    expect(getColorTheme()).toBe('dark');
  });
});

describe('while Architect is open', () => {
  it('follows the device until one of the two is chosen', async () => {
    const device = stubDevice(false);
    const { setColorTheme, startColorTheme } = await loadModule();
    startColorTheme();
    expect(shownTheme()).toBe('light');

    device.setDark(true);
    expect(shownTheme()).toBe('dark');
    device.setDark(false);
    expect(shownTheme()).toBe('light');

    setColorTheme('light');
    device.setDark(true);
    expect(shownTheme()).toBe('light');

    setColorTheme('system');
    expect(shownTheme()).toBe('dark');
  });

  it('follows a choice that is made in another tab', async () => {
    stubDevice(false);
    const { getColorTheme, startColorTheme, subscribeToColorTheme } =
      await loadModule();
    startColorTheme();
    const listener = vi.fn();
    subscribeToColorTheme(listener);

    changeInAnotherTab('dark');
    expect(shownTheme()).toBe('dark');
    expect(getColorTheme()).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);

    changeInAnotherTab(null);
    expect(shownTheme()).toBe('light');
    expect(getColorTheme()).toBe('system');

    changeInAnotherTab('dark');
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(getColorTheme()).toBe('system');
    expect(shownTheme()).toBe('light');
  });

  it('is not changed by what else another tab saves', async () => {
    stubDevice(false);
    const { startColorTheme, subscribeToColorTheme } = await loadModule();
    startColorTheme();
    const listener = vi.fn();
    subscribeToColorTheme(listener);
    window.dispatchEvent(new StorageEvent('storage', { key: 'another-key' }));
    expect(listener).not.toHaveBeenCalled();
  });
});
