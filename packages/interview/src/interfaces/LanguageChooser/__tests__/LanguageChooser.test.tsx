import {
  act,
  render as renderUI,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { AnimationProvider } from '@codaco/fresco-ui/AnimationProvider';
import {
  getLocaleMetadata,
  type LocalizationDeclaration,
  type LocalizedString,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../../__tests__/testIds';
import type { InterviewPayload, SyncHandler } from '../../../contract/types';
import Shell from '../../../Shell';
import { suppliedStageText } from '../../../wording/suppliedWording';

vi.mock('../../../hooks/useMediaQuery', () => ({ default: () => false }));

// The real Shell, store, providers and navigation, with every other interface
// replaced by a heading naming its stage: the full registry pulls in WebGL
// dependencies that jsdom cannot load.
vi.mock('../../index', async () => {
  const { default: LanguageChooser } = await import('../LanguageChooser');
  function OtherStage({ stage }: { stage: { id: string } }) {
    return <h1>{`Stage ${stage.id}`}</h1>;
  }
  return {
    default: (type: string) =>
      type === 'LanguageChooser' ? LanguageChooser : OtherStage,
  };
});

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
});

function WithoutMotion({ children }: { children: ReactNode }) {
  return (
    <AnimationProvider disableAnimations reducedMotion="always">
      {children}
    </AnimationProvider>
  );
}

const ENGLISH_SPANISH_ARABIC: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en', 'es', 'ar'],
};

const label = (locale: string) => getLocaleMetadata(locale).label;

// The heading a new chooser starts with: Network Canvas's, in each of the
// protocol's languages it is supplied in.
const suppliedTitle = (localization: LocalizationDeclaration) =>
  suppliedStageText('LanguageChooser', localization)[0]!.value;

function makePayload({
  localization = ENGLISH_SPANISH_ARABIC,
  title = suppliedTitle(localization),
}: {
  localization?: LocalizationDeclaration;
  title?: LocalizedString;
} = {}) {
  return {
    session: {
      id: 'chooser-session',
      startTime: '2026-01-01T00:00:00.000Z',
      finishTime: null,
      exportTime: null,
      lastUpdated: '2026-01-01T00:00:00.000Z',
      localeOptions: localization.locales.map((locale) =>
        getLocaleMetadata(locale),
      ),
      network: {
        ego: {
          [entityPrimaryKeyProperty]: 'ego-1',
          [entityAttributesProperty]: {
            [testVariableId('existing')]: 'answer',
          },
        },
        nodes: [],
        edges: [],
      },
    },
    protocol: {
      id: 'chooser-protocol',
      hash: 'chooser-hash',
      importedAt: '2026-01-01T00:00:00.000Z',
      name: 'Chooser protocol',
      schemaVersion: 9,
      localization: {
        defaultLocale: localization.defaultLocale,
        locales: [...localization.locales],
      },
      codebook: { ego: { variables: {} }, node: {}, edge: {} },
      assets: [],
      stages: [
        {
          id: testId('chooser'),
          type: 'LanguageChooser',
          label: { [localization.defaultLocale]: 'Language' },
          title,
        },
        {
          id: testId('after'),
          type: 'Information',
          label: { [localization.defaultLocale]: 'After' },
          content: { [localization.defaultLocale]: '# After' },
        },
      ],
    },
  } satisfies InterviewPayload;
}

function renderChooser({
  payload = makePayload(),
  requestedLocales = [],
}: {
  payload?: InterviewPayload;
  requestedLocales?: readonly string[];
} = {}) {
  const onSync = vi.fn<SyncHandler>(() => Promise.resolve());
  renderUI(
    <Shell
      payload={payload}
      requestedLocales={requestedLocales}
      onSync={onSync}
      onFinish={() => Promise.resolve()}
      onRequestAsset={() => Promise.resolve('')}
      analytics={{ installationId: 'test', hostApp: 'test' }}
      flags={{ isE2E: true }}
      disableAnalytics
    />,
    { wrapper: WithoutMotion },
  );
  return { onSync };
}

function liveStore() {
  const store = window.__interviewStore;
  if (!store) throw new Error('The real Shell did not expose its store');
  return store;
}

const languageGroup = (name = 'Choose a language') =>
  screen.findByRole('listbox', { name });

// The element that decides the language and direction a label is read in.
const languageOf = (element: HTMLElement) => element.closest('[lang]');

describe('LanguageChooser', () => {
  it("lists exactly the protocol's languages, alphabetically by name, each in its own language and direction", async () => {
    renderChooser({
      payload: makePayload({
        localization: { defaultLocale: 'en', locales: ['ar', 'es', 'en'] },
      }),
    });
    const group = await languageGroup();

    expect(within(group).getAllByRole('option')).toEqual(
      ['en', 'es', 'ar'].map((locale) =>
        within(group).getByRole('option', { name: label(locale) }),
      ),
    );

    for (const [locale, direction] of [
      ['en', 'ltr'],
      ['es', 'ltr'],
      ['ar', 'rtl'],
    ] as const) {
      const text = within(group).getByText(label(locale));
      expect(languageOf(text)).toHaveAttribute('lang', locale);
      expect(languageOf(text)).toHaveAttribute('dir', direction);
    }
  });

  it('offers the single language of a protocol that declares one', async () => {
    renderChooser({
      payload: makePayload({
        localization: { defaultLocale: 'fr', locales: ['fr'] },
      }),
    });
    const group = await languageGroup('Choisissez une langue');

    const languages = within(group).getAllByRole('option');
    expect(languages).toHaveLength(1);
    expect(
      within(group).getByRole('option', { name: label('fr') }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('preselects the language the interview is shown in', async () => {
    renderChooser({ requestedLocales: ['es-MX'] });
    const group = await languageGroup('Elige un idioma');

    expect(
      within(group).getByRole('option', { name: label('es') }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      within(group).getByRole('option', { name: label('en') }),
    ).toHaveAttribute('aria-selected', 'false');
  });

  it('applies a choice at once to the interface and keeps it in this tab only', async () => {
    const { onSync } = renderChooser();
    const user = userEvent.setup();
    const group = await languageGroup();
    expect(
      within(group).getByRole('option', { name: label('en') }),
    ).toHaveAttribute('aria-selected', 'true');

    await user.click(within(group).getByRole('option', { name: label('es') }));

    expect(
      await screen.findByRole('listbox', { name: 'Elige un idioma' }),
    ).toBeVisible();
    expect(screen.getByRole('main')).toHaveAttribute('lang', 'es');
    expect(screen.getByRole('listbox', { name: 'Elige un idioma' })).toBe(
      group,
    );
    expect(
      within(group).getByRole('option', { name: label('es') }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(liveStore().getState().ui.localePreference).toBe('es');
    expect(
      window.sessionStorage.getItem(
        'network-canvas:interview-locale-preference:chooser-session',
      ),
    ).toBe('es');
    expect(liveStore().getState().session).not.toHaveProperty(
      'localePreference',
    );
    expect(onSync).not.toHaveBeenCalled();
  });

  it('is operated from the keyboard, choosing only the language it confirms', async () => {
    renderChooser();
    const user = userEvent.setup();
    const group = await languageGroup();
    const english = within(group).getByRole('option', { name: label('en') });
    const spanish = within(group).getByRole('option', { name: label('es') });
    expect(english).toHaveAttribute('tabindex', '0');
    expect(spanish).toHaveAttribute('tabindex', '-1');

    act(() => english.focus());
    await user.keyboard('{ArrowDown}');

    expect(spanish).toHaveFocus();
    expect(english).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('listbox', { name: 'Choose a language' }),
    ).toBeVisible();

    await user.keyboard('{Enter}');

    expect(
      await screen.findByRole('listbox', { name: 'Elige un idioma' }),
    ).toBeVisible();
    expect(spanish).toHaveAttribute('aria-selected', 'true');
    expect(spanish).toHaveAttribute('tabindex', '0');
    expect(spanish).toHaveFocus();
  });

  it('switches the whole interview to a right-to-left language', async () => {
    renderChooser();
    const user = userEvent.setup();
    const group = await languageGroup();

    await user.click(within(group).getByRole('option', { name: label('ar') }));

    const shell = screen.getByRole('main');
    await waitFor(() => expect(shell).toHaveAttribute('dir', 'rtl'));
    expect(shell).toHaveAttribute('lang', 'ar');
    // The protocol holds no Arabic heading, so Network Canvas's own Arabic
    // wording shows.
    expect(
      await screen.findByRole('listbox', { name: 'اختيار لغة' }),
    ).toBeVisible();
    expect(
      within(group).getByRole('option', { name: label('ar') }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('switches to a right-to-left language Network Canvas supplies no wording in, heading it in the default language', async () => {
    renderChooser({
      payload: makePayload({
        localization: { defaultLocale: 'en', locales: ['en', 'fa'] },
      }),
    });
    const user = userEvent.setup();
    const group = await languageGroup();

    await user.click(within(group).getByRole('option', { name: label('fa') }));

    const shell = screen.getByRole('main');
    await waitFor(() => expect(shell).toHaveAttribute('lang', 'fa'));
    expect(shell).toHaveAttribute('dir', 'rtl');
    // Neither the protocol nor Network Canvas has a Persian heading, so the
    // default language's shows.
    expect(screen.getByRole('listbox', { name: 'Choose a language' })).toBe(
      group,
    );
    expect(
      within(group).getByRole('option', { name: label('fa') }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('heads the languages with the stage’s own heading, in the language chosen', async () => {
    renderChooser({
      payload: makePayload({
        title: {
          en: 'Which language suits you?',
          es: '¿Qué idioma prefieres?',
        },
      }),
    });
    const user = userEvent.setup();
    const group = await languageGroup('Which language suits you?');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Which language suits you?',
      }),
    ).toBeVisible();

    await user.click(within(group).getByRole('option', { name: label('es') }));

    expect(
      await screen.findByRole('listbox', { name: '¿Qué idioma prefieres?' }),
    ).toBe(group);
  });

  it('shows only the heading and the languages', async () => {
    renderChooser();
    await languageGroup();

    expect(document.getElementById('stage')?.textContent).toBe(
      ['Choose a language', label('en'), label('es'), label('ar')].join(''),
    );
  });

  it('keeps Next enabled and writes nothing to the network', async () => {
    const { onSync } = renderChooser();
    const user = userEvent.setup();
    const group = await languageGroup();
    const networkBefore = structuredClone(
      liveStore().getState().session.network,
    );
    const next = screen.getByRole('button', { name: 'Next Step' });
    expect(next).not.toHaveAttribute('aria-disabled');

    await user.click(within(group).getByRole('option', { name: label('es') }));
    await screen.findByRole('listbox', { name: 'Elige un idioma' });

    expect(liveStore().getState().session.network).toEqual(networkBefore);
    expect(onSync).not.toHaveBeenCalled();

    // The same button: its name is screen reader text, which stays in
    // English.
    expect(screen.getByRole('button', { name: 'Next Step' })).toBe(next);
    expect(next).not.toHaveAttribute('aria-disabled');
    await user.click(next);

    expect(
      await screen.findByRole('heading', { name: `Stage ${testId('after')}` }),
    ).toBeInTheDocument();
    expect(liveStore().getState().session.network).toEqual(networkBefore);
  });
});

describe('the language switcher in the navigation', () => {
  // Without a text size to offer, the Display options button offers the
  // languages alone.
  const switcher = () =>
    screen.queryByRole('button', { name: 'Display options' });

  const moveToNextScreen = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Next Step' }));
    await screen.findByRole('heading', { name: `Stage ${testId('after')}` });
  };

  const openLanguages = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(
      await screen.findByRole('button', { name: 'Display options' }),
    );
    return screen.findByRole('radiogroup', { name: 'Language' });
  };

  it('is not offered while the Language Chooser is on screen', async () => {
    renderChooser();
    await languageGroup();

    expect(switcher()).toBeNull();
  });

  it('is offered on the screens after it', async () => {
    renderChooser();
    const user = userEvent.setup();
    await languageGroup();

    await moveToNextScreen(user);

    const trigger = await screen.findByRole('button', {
      name: 'Display options',
    });
    // It fades in with the rest of the bar's controls.
    await waitFor(() => expect(trigger).toBeVisible());
  });

  it("lists the protocol's languages, each in its own language, with the current one selected", async () => {
    renderChooser();
    const user = userEvent.setup();
    await languageGroup();
    await moveToNextScreen(user);

    const list = await openLanguages(user);

    // Alphabetical by name, as the chooser lists them, and nothing more: an
    // interview has no automatic language to offer.
    expect(
      within(list)
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent),
    ).toEqual([label('en'), label('es'), label('ar')]);
    expect(
      within(list).getByRole('radio', { name: label('en') }),
    ).toBeChecked();
    expect(languageOf(within(list).getByText(label('ar')))).toHaveAttribute(
      'lang',
      'ar',
    );
  });

  it('changes the language of the whole interview, as the chooser does', async () => {
    renderChooser();
    const user = userEvent.setup();
    await languageGroup();
    await moveToNextScreen(user);

    const list = await openLanguages(user);
    await user.click(within(list).getByRole('radio', { name: label('ar') }));

    const shell = screen.getByRole('main');
    await waitFor(() => expect(shell).toHaveAttribute('lang', 'ar'));
    expect(shell).toHaveAttribute('dir', 'rtl');
    expect(liveStore().getState().ui.localePreference).toBe('ar');
    expect(
      within(
        // The heading is now in Arabic.
        await screen.findByRole('radiogroup', { name: 'اللغة' }),
      ).getByRole('radio', { name: label('ar') }),
    ).toBeChecked();
    // The choice is not interview data.
    expect(liveStore().getState().session).not.toHaveProperty(
      'localePreference',
    );
  });

  it('is not offered when the protocol declares one language', async () => {
    renderChooser({
      payload: makePayload({
        localization: { defaultLocale: 'en', locales: ['en'] },
      }),
    });
    const user = userEvent.setup();
    await languageGroup();
    await moveToNextScreen(user);

    expect(switcher()).toBeNull();
  });
});
