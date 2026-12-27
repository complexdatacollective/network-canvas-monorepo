import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';

import {
  LeaveGuardProvider,
  useLeaveCheck,
} from '~/components/navigation/LeaveGuard';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import FrescoLocaleSwitcher from '~/i18n/FrescoLocaleSwitcher';
import type { FrescoI18nInitialization } from '~/i18n/resolve';
import { frescoCatalogSource } from '~/src/locales/catalogs';

const { updateLocale, router } = vi.hoisted(() => ({
  updateLocale: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}));
vi.mock('~/actions/locale', () => ({ updateLocale }));
vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => router,
}));

const en = await frescoCatalogSource.load('en');
const es = await frescoCatalogSource.load('es');

const english: FrescoI18nInitialization = {
  locale: 'en',
  preference: null,
  userId: 'alice',
  requested: ['en'],
};

const ask = vi.fn<() => Promise<boolean>>();
const discard = vi.fn();

function Editor() {
  const [text, setText] = useState('');
  useLeaveCheck({ hasUnsaved: () => text !== '', ask, discard });
  return (
    <input
      aria-label="Label"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  );
}

// In the order of the root layout and the dashboard layout.
function App({ initial = english, messages = en }) {
  return (
    <FrescoI18nProvider initial={initial} messages={messages}>
      <LeaveGuardProvider>
        <FrescoLocaleSwitcher />
        <Editor />
      </LeaveGuardProvider>
    </FrescoI18nProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  updateLocale.mockResolvedValue({ success: true });
  ask.mockResolvedValue(false);
});

it('changes the language without leaving the page or losing unsaved work', async () => {
  const { rerender } = render(<App />);
  const field = screen.getByRole('textbox', { name: 'Label' });
  fireEvent.change(field, { target: { value: 'typed' } });

  fireEvent.click(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name: 'Español' }));
  await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce());
  // The refresh sends the layouts again, in the new language.
  rerender(
    <App
      initial={{ ...english, locale: 'es', preference: 'es' }}
      messages={es}
    />,
  );

  expect(document.documentElement).toHaveAttribute('lang', 'es');
  expect(screen.getByRole('textbox', { name: 'Label' })).toBe(field);
  expect(field).toHaveValue('typed');
  expect(ask).not.toHaveBeenCalled();
  expect(discard).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();

  // The work is still guarded afterwards.
  act(() => window.history.back());
  await waitFor(() => expect(ask).toHaveBeenCalledOnce());
  expect(field).toHaveValue('typed');
});
