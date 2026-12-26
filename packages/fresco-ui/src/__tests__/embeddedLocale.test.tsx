import { DirectionProvider } from '@base-ui/react/direction-provider';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  createCatalogSource,
  ecosystemLocales,
} from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';

import {
  getKeyboardDragAnnouncement,
  useAccessibilityAnnouncements,
} from '../dnd/useAccessibilityAnnouncements';
import SegmentedCodeField from '../form/fields/SegmentedCodeField';
import { frescoUiCatalogLoaders } from '../locales/catalogs';

const catalogs = createCatalogSource(frescoUiCatalogLoaders);
await catalogs.load('es');

describe('controls embedded in a separately localized region', () => {
  it('keeps an out-of-tree live region in English, without replacing it or changing the document', () => {
    document.documentElement.lang = 'en-GB';
    function Announce() {
      const { announce } = useAccessibilityAnnouncements();
      return (
        <button onClick={() => announce(getKeyboardDragAnnouncement('cancel'))}>
          Announce
        </button>
      );
    }
    const renderInLocale = (locale: string) => (
      <AppI18nProvider
        locale={locale}
        locales={ecosystemLocales}
        messages={catalogs.peek(locale)}
        manageDocument={false}
      >
        <DirectionProvider direction="rtl">
          <Announce />
        </DirectionProvider>
      </AppI18nProvider>
    );
    const view = render(renderInLocale('es'));
    fireEvent.click(screen.getByRole('button', { name: 'Announce' }));
    const region = screen.getByRole('status');
    expect(region).toHaveTextContent('Drag cancelled');
    expect(region).toHaveAttribute('lang', 'en');
    expect(region).toHaveAttribute('dir', 'ltr');
    expect(region.parentElement).toBe(document.body);
    view.rerender(renderInLocale('en'));
    fireEvent.click(screen.getByRole('button', { name: 'Announce' }));
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveAttribute('lang', 'en');
    expect(document.documentElement).toHaveAttribute('lang', 'en-GB');
    view.unmount();
    expect(region.isConnected).toBe(false);
  });

  it('marks what is announced in the language of an element with that language', () => {
    function Announce() {
      const { announce } = useAccessibilityAnnouncements();
      return (
        <div lang="ar" style={{ direction: 'rtl' }}>
          <button onClick={(event) => announce('رُفع', event.currentTarget)}>
            Announce
          </button>
          <button onClick={() => announce('Drag cancelled')}>Cancel</button>
        </div>
      );
    }
    render(<Announce />);
    const region = screen.getByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'Announce' }));
    expect(region).toHaveAttribute('lang', 'ar');
    expect(region).toHaveAttribute('dir', 'rtl');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(region).toHaveAttribute('lang', 'en');
    expect(region).toHaveAttribute('dir', 'ltr');
  });

  it('fulfills deferred autofocus once and preserves later focus through locale and disabled changes', async () => {
    const control = (locale: string, disabled: boolean) => (
      <AppI18nProvider
        locale={locale}
        locales={ecosystemLocales}
        messages={catalogs.peek(locale)}
        manageDocument={false}
      >
        <SegmentedCodeField
          segments={4}
          name="pin"
          autoFocus
          disabled={disabled}
        />
        <button>Another control</button>
      </AppI18nProvider>
    );
    const view = render(control('es', true));
    const first = screen.getByRole('textbox', { name: 'Digit 1 of 4' });
    expect(first).toBeDisabled();
    view.rerender(control('es', false));
    await waitFor(() => expect(first).toHaveFocus());
    const other = screen.getByRole('button', { name: 'Another control' });
    other.focus();
    view.rerender(control('en', false));
    expect(screen.getByRole('textbox', { name: 'Digit 1 of 4' })).toBe(first);
    expect(other).toHaveFocus();
    view.rerender(control('en', true));
    view.rerender(control('en', false));
    expect(other).toHaveFocus();
  });
});
