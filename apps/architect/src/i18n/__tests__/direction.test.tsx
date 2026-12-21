import { useDirection } from '@base-ui/react/direction-provider';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FIRST_STRONG_ISOLATE as FSI,
  isolateValue,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '@codaco/app-i18n/messages';
import {
  AppDirectionOverride,
  AppI18nProvider,
  useAppIntl,
} from '@codaco/app-i18n/react';
import { AppErrorBoundary } from '~/components/Errors';

import { ArchitectI18nProvider } from '../ArchitectI18nProvider';
import { PreviewDocumentMetadata } from '../documentMetadata';
import { architectLocales } from '../locales';

vi.mock('~/analytics', () => ({ posthog: { captureException: vi.fn() } }));

/** What a Base UI menu, slider or set of tabs in Architect is told. */
function BaseUiDirection() {
  return <output>{useDirection()}</output>;
}

/** A name joined to Architect's words, as a rule sentence joins one. */
function JoinedName() {
  return <output>{isolateValue(useAppIntl(), 'Ann!')}</output>;
}

function Throws(): never {
  throw new Error('Render failed');
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('dir');
  document.documentElement.removeAttribute('lang');
});

describe('Architect writing direction', () => {
  // No Architect language is right to left yet, so the override stands in for
  // one: it is how Storybook's direction control reads Architect mirrored.
  it('gives Base UI the direction the language is shown in', () => {
    render(
      <AppDirectionOverride direction="rtl">
        <ArchitectI18nProvider>
          <BaseUiDirection />
        </ArchitectI18nProvider>
      </AppDirectionOverride>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('rtl');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });

  it('is left to right in a left-to-right language', () => {
    render(
      <ArchitectI18nProvider>
        <BaseUiDirection />
      </ArchitectI18nProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('ltr');
    expect(document.documentElement).toHaveAttribute('dir', 'ltr');
  });

  it('isolates joined names by the direction the language is shown in', () => {
    render(
      <AppDirectionOverride direction="rtl">
        <ArchitectI18nProvider>
          <JoinedName />
        </ArchitectI18nProvider>
      </AppDirectionOverride>,
    );
    expect(screen.getByRole('status').textContent).toBe(`${FSI}Ann!${PDI}`);
  });

  it('gives the preview document the direction the language is shown in', () => {
    render(
      <AppDirectionOverride direction="rtl">
        <AppI18nProvider
          locale="en"
          locales={architectLocales}
          manageDocument={false}
        >
          <PreviewDocumentMetadata />
        </AppI18nProvider>
      </AppDirectionOverride>,
    );
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });

  it('gives the document of the error dialog the direction it is shown in', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <AppDirectionOverride direction="rtl">
        <AppErrorBoundary manageDocumentLocale>
          <Throws />
        </AppErrorBoundary>
      </AppDirectionOverride>,
    );
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  });
});
