import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import type {
  LocaleTag,
  LocalizationDeclaration,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import StagesMenu from '../StagesMenu';

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class StubWorker {
  addEventListener() {}
  removeEventListener() {}
  postMessage() {}
  terminate() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  vi.stubGlobal('Worker', StubWorker);
  // jsdom does not scroll; the menu centres the current screen once open.
  Element.prototype.scrollIntoView = vi.fn();
});

const ENGLISH_ONLY: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};

function OpenMenu({
  onNavigate,
  onOpenChange,
}: {
  onNavigate: (index: number) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <StagesMenu
      open={open}
      onOpenChange={(next) => {
        onOpenChange?.(next);
        setOpen(next);
      }}
      onNavigate={onNavigate}
    />
  );
}

function TriggeredMenu({
  onNavigate,
}: {
  onNavigate: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Screens
      </button>
      <StagesMenu open={open} onOpenChange={setOpen} onNavigate={onNavigate} />
    </>
  );
}

function renderMenu({
  stages,
  localization = ENGLISH_ONLY,
  locale = null,
  menu = <OpenMenu onNavigate={vi.fn()} />,
}: {
  stages: unknown[];
  localization?: LocalizationDeclaration;
  locale?: LocaleTag | null;
  menu?: ReactNode;
}) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 'session',
        network: {
          ego: { [entityAttributesProperty]: {} },
          nodes: [],
          edges: [],
        },
      } as never,
      protocol: {
        id: 'protocol',
        hash: 'hash',
        schemaVersion: 9,
        localization,
        codebook: { node: {}, edge: {}, ego: { variables: {} } },
        stages,
      } as never,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

  return render(
    <Provider store={store}>
      <TestProtocolLocalization localization={localization} locale={locale}>
        <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
          {menu}
        </CurrentStepProvider>
      </TestProtocolLocalization>
    </Provider>,
  );
}

const THREE_SCREENS = [
  { id: 'welcome', type: 'Information', label: { en: 'Welcome' }, items: [] },
  { id: 'people', type: 'Information', label: { en: 'People' }, items: [] },
  { id: 'thanks', type: 'Information', label: { en: 'Thanks' }, items: [] },
];

describe('StagesMenu navigation', () => {
  it('closes when a screen is chosen, and goes there only once it has closed', async () => {
    const user = userEvent.setup();
    // Whether the drawer was still open, or still closing, when the
    // interview was told to go to the chosen screen.
    let drawerStillShown: boolean | null = null;
    const onNavigate = vi.fn(() => {
      const drawer = screen.queryByRole('dialog', {
        name: 'Go to another screen',
        hidden: true,
      });
      drawerStillShown =
        drawer !== null &&
        (drawer.hasAttribute('data-open') ||
          drawer.hasAttribute('data-ending-style'));
    });
    const onOpenChange = vi.fn();
    renderMenu({
      stages: THREE_SCREENS,
      menu: <OpenMenu onNavigate={onNavigate} onOpenChange={onOpenChange} />,
    });

    const list = await screen.findByRole('listbox', {
      name: 'Interview screens',
    });
    await user.click(within(list).getByRole('option', { name: /Thanks/ }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith(2));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(drawerStillShown).toBe(false);
  });

  it('returns focus to the button that opened it after a screen is chosen', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    renderMenu({
      stages: THREE_SCREENS,
      menu: <TriggeredMenu onNavigate={onNavigate} />,
    });

    const trigger = screen.getByRole('button', { name: 'Screens' });
    await user.click(trigger);
    const list = await screen.findByRole('listbox', {
      name: 'Interview screens',
    });
    await waitFor(() =>
      expect(list.contains(document.activeElement)).toBe(true),
    );
    await user.click(within(list).getByRole('option', { name: /People/ }));

    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith(1));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('goes nowhere when it is closed without a choice', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    renderMenu({
      stages: THREE_SCREENS,
      menu: <OpenMenu onNavigate={onNavigate} />,
    });

    await screen.findByRole('listbox', { name: 'Interview screens' });
    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Go to another screen' }),
      ).toBeNull(),
    );
    expect(onNavigate).not.toHaveBeenCalled();
  });
});

describe('StagesMenu unavailable screens', () => {
  it('marks a screen hidden by answers or outside the current path with a badge, and says why only to screen readers', async () => {
    renderMenu({
      stages: [
        {
          id: 'decision',
          type: 'Information',
          label: { en: 'Decision' },
          items: [],
          skipLogic: {
            action: 'SKIP',
            filter: { join: 'AND', rules: [] },
            destination: { type: 'stage', stageId: 'destination' },
          },
        },
        {
          id: 'bypassed',
          type: 'Information',
          label: { en: 'Bypassed screen' },
          items: [],
        },
        {
          id: 'destination',
          type: 'Information',
          label: { en: 'Destination' },
          items: [],
        },
      ],
    });

    const list = await screen.findByRole('listbox', {
      name: 'Interview screens',
    });
    const hidden = within(list).getByRole('option', { name: /^Decision/ });
    const bypassed = within(list).getByRole('option', {
      name: /^Bypassed screen/,
    });
    const available = within(list).getByRole('option', {
      name: /^Destination/,
    });

    expect(hidden).toHaveAccessibleName('Decision, hidden by answers');
    expect(bypassed).toHaveAccessibleName(
      'Bypassed screen, outside current path',
    );
    expect(available).toHaveAccessibleName('Destination');

    // The picture's badge is the only visible sign.
    expect(hidden.querySelector('svg.lucide-eye-off')).not.toBeNull();
    expect(bypassed.querySelector('svg.lucide-route-off')).not.toBeNull();
    expect(available.querySelector('svg')).toBeNull();

    // The status lines are gone: each reason is in screen-reader-only English.
    for (const reason of [', hidden by answers', ', outside current path']) {
      const status = within(list).getByText(reason, { normalizer: (t) => t });
      expect(status).toHaveClass('sr-only');
      expect(status).toHaveAttribute('lang', 'en');
    }
  });
});

describe('StagesMenu screen names', () => {
  it('shows each name in the interview language, falling back to the default, with no language of its own', () => {
    renderMenu({
      localization: { defaultLocale: 'en', locales: ['en', 'ar'] },
      locale: 'ar',
      stages: [
        {
          id: 'translated',
          type: 'Information',
          label: { en: 'Welcome', ar: 'مرحبا' },
          items: [],
        },
        {
          id: 'untranslated',
          type: 'Information',
          label: { en: 'Thank you' },
          items: [],
        },
      ],
    });

    // The interview sets one language for everything it renders, so neither
    // name, nor anything between it and the menu, names a language.
    expect(screen.getByText('مرحبا').closest('[lang], [dir]')).toBeNull();
    expect(screen.getByText('Thank you').closest('[lang], [dir]')).toBeNull();
  });
});
