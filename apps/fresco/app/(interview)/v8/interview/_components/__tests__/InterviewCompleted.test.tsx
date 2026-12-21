import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AppDirectionOverride } from '@codaco/app-i18n/react';
import { FrescoI18nProvider } from '~/i18n/FrescoI18nProvider';
import { frescoCatalogSource } from '~/src/locales/catalogs';

import InterviewCompleted from '../InterviewCompleted';

vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));

// Loaded already, as on a device that has shown Spanish before, so the page
// renders in Spanish at once.
await frescoCatalogSource.load('es');

describe('InterviewCompleted', () => {
  it('shows the language the participant finished in, in the direction that the language is shown in', async () => {
    render(
      <AppDirectionOverride direction="rtl">
        <FrescoI18nProvider
          initial={{
            locale: 'en',
            preference: null,
            userId: null,
            requested: ['en'],
          }}
          messages={{}}
        >
          <InterviewCompleted language="es" />
        </FrescoI18nProvider>
      </AppDirectionOverride>,
    );
    const heading = await screen.findByRole('heading', { level: 1 });
    expect(heading).not.toHaveTextContent('Thank you for participating!');
    const wording = heading.closest('[lang]');
    expect(wording).toHaveAttribute('lang', 'es');
    expect(wording).toHaveAttribute('dir', 'rtl');
  });
});
