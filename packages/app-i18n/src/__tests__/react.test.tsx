// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { type ReactNode, Suspense, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { commonMessages } from '../common.ts';
import {
  createCatalogSource,
  defineAppLocales,
  pseudoAppLocale,
  pseudoRtlAppLocale,
} from '../locales.ts';
import type { CatalogMessages, CatalogSource } from '../locales.ts';
import {
  defineMessages,
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '../messages.ts';
import {
  AppDirectionOverride,
  AppI18nProvider,
  AppIntlOverlay,
  AppMessage,
  useAppDirection,
  useAppIntl,
  useAppLocale,
  useLocaleCatalog,
  useLocaleLoadFailure,
} from '../react.tsx';

const registry = defineAppLocales([
  { locale: 'en', label: 'English', direction: 'ltr' },
  { locale: 'en-GB', label: 'English (UK)', direction: 'ltr' },
  { locale: 'ar', label: 'العربية', direction: 'rtl' },
]);

const messages = defineMessages({
  greeting: {
    id: 'demo.greeting',
    defaultMessage: 'Hello {name}',
    description: 'Test greeting.',
  },
  count: {
    id: 'demo.count',
    defaultMessage: '{count, plural, one {# result} other {# results}}',
    description: 'Test plural.',
  },
  guide: {
    id: 'demo.guide',
    defaultMessage: 'Read <link>the guide</link>',
    description: 'Test rich text.',
  },
});

function Greeting(props: { name: string }) {
  const intl = useAppIntl();
  return <p>{intl.formatMessage(messages.greeting, { name: props.name })}</p>;
}

function Unavailable() {
  const failure = useLocaleLoadFailure();
  return failure === undefined ? null : (
    <p>Could not load {failure.locale.label}</p>
  );
}

function Count(props: { count: number }) {
  const intl = useAppIntl();
  return <p>{intl.formatMessage(messages.count, { count: props.count })}</p>;
}

// Rich-text chunk formatter, at module scope so it keeps one identity across
// renders.
const renderGuideLink = (chunks: ReactNode[]) => <a href="/guide">{chunks}</a>;

describe('useAppIntl without a provider', () => {
  it('renders English defaults, plurals included', () => {
    render(
      <>
        <Greeting name="Ada" />
        <Count count={1} />
        <Count count={3} />
      </>,
    );
    expect(screen.getByText('Hello Ada')).toBeDefined();
    expect(screen.getByText('1 result')).toBeDefined();
    expect(screen.getByText('3 results')).toBeDefined();
  });

  it('renders common descriptors', () => {
    function Retry() {
      const intl = useAppIntl();
      return <button>{intl.formatMessage(commonMessages.retry)}</button>;
    }
    render(<Retry />);
    expect(screen.getByText('Try again')).toBeDefined();
  });
});

describe('AppI18nProvider', () => {
  it('serves catalog translations and falls back to defaults per message', () => {
    render(
      <AppI18nProvider
        locale="en-GB"
        locales={registry}
        messages={{ 'demo.greeting': 'Good day {name}' }}
      >
        <Greeting name="Ada" />
        <Count count={2} />
      </AppI18nProvider>,
    );
    expect(screen.getByText('Good day Ada')).toBeDefined();
    expect(screen.getByText('2 results')).toBeDefined();
  });

  it('writes and updates document lang and dir', () => {
    document.documentElement.lang = 'xx';
    document.documentElement.dir = '';
    const view = render(
      <AppI18nProvider locale="en-GB" locales={registry}>
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    expect(document.documentElement.lang).toBe('en-GB');
    expect(document.documentElement.dir).toBe('ltr');

    view.rerender(
      <AppI18nProvider locale="ar" locales={registry}>
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('writes lang and dir in the layout phase, before anything can paint', () => {
    // The oracle is the ordering, not the final value: a child's passive
    // effect runs after every layout effect and before the provider's own
    // passive effect. So what it observes is what the browser would have
    // painted — under a passive write it is still the document's old, LTR
    // state, which is the RTL flash this guards.
    document.documentElement.lang = 'xx';
    document.documentElement.dir = 'ltr';
    const painted: string[] = [];
    function Probe() {
      useEffect(() => {
        const root = document.documentElement;
        painted.push(`${root.lang}/${root.dir}`);
      }, []);
      return null;
    }
    render(
      <AppI18nProvider locale="ar" locales={registry}>
        <Probe />
      </AppI18nProvider>,
    );
    expect(painted).toEqual(['ar/rtl']);
  });

  it('renders an undeclared locale as the registry default rather than failing', () => {
    // The provider wraps the whole application, so a tag the registry does not
    // declare — a preference stored by a build that offered more locales, a
    // hand-edited mirror — has to degrade to a readable screen. Negotiation is
    // what guarantees a declared tag; this is the backstop for what bypasses
    // it, and `<html lang>` must describe what is actually on screen.
    document.documentElement.lang = 'xx';
    const view = render(
      <AppI18nProvider locale="fr-CA" locales={registry}>
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    expect(view.container.textContent).toContain('Hello Ada');
    expect(document.documentElement.lang).toBe('en');
  });

  it('does not keep a catalog chosen for the locale it fell back from', () => {
    // The catalog belongs to the tag that was asked for. Rendering it under
    // the registry default's `lang` would put one language's words behind
    // another's — worse than the English default, because a screen reader and
    // a translator would both be told the wrong thing.
    const view = render(
      <AppI18nProvider
        locale="fr-CA"
        locales={registry}
        messages={{ 'demo.greeting': 'Bonjour {name}' }}
      >
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    expect(view.container.textContent).toContain('Hello Ada');
    expect(view.container.textContent).not.toContain('Bonjour');
    expect(document.documentElement.lang).toBe('en');
  });

  it('leaves the document alone when manageDocument is false', () => {
    document.documentElement.lang = 'xx';
    render(
      <AppI18nProvider locale="ar" locales={registry} manageDocument={false}>
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    expect(document.documentElement.lang).toBe('xx');
  });

  it('exposes locale state and forwards setLocale to the host', () => {
    const onLocaleChange = vi.fn();
    function Switcher() {
      const { locale, direction, locales, setLocale } = useAppLocale();
      return (
        <button onClick={() => setLocale(null)}>
          {locale}:{direction}:{locales.length}
        </button>
      );
    }
    render(
      <AppI18nProvider
        locale="ar"
        locales={registry}
        onLocaleChange={onLocaleChange}
      >
        <Switcher />
      </AppI18nProvider>,
    );
    const button = screen.getByText('ar:rtl:3');
    button.click();
    expect(onLocaleChange).toHaveBeenCalledWith(null);
  });

  it('accents and expands output under the pseudo-locale', () => {
    render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    const paragraph = screen.getByText(/Héllö/);
    expect(paragraph.textContent).not.toBe('Hello Ada');
    expect(paragraph.textContent?.length ?? 0).toBeGreaterThan(
      'Hello Ada'.length,
    );
  });

  it('expands a choice by one arm, not by the number of arms', () => {
    // Arms are mutually exclusive, so summing them made a three-arm select
    // expand by roughly three times the intended third and clip layouts a
    // real translation would fit.
    function Choice(props: { g: string }) {
      const intl = useAppIntl();
      return (
        <p>
          {intl.formatMessage(
            {
              id: 'demo.choice',
              defaultMessage:
                '{g, select, male {He replied} female {She replied} other {They replied}}',
              description: 'Test select.',
            },
            { g: props.g },
          )}
        </p>
      );
    }
    const view = render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Choice g="male" />
      </AppI18nProvider>,
    );
    // The longest arm is 'They replied' (12), so at most ⌈12/3⌉ = 4 dots.
    const padding = /·+/.exec(view.container.textContent ?? '')?.[0] ?? '';
    expect(padding.length).toBeGreaterThan(0);
    expect(padding.length).toBeLessThanOrEqual(4);
  });

  it('sizes a short arm to itself, not to its longest sibling', () => {
    // The point of the padding is that the expansion on screen matches what a
    // translation of what is on screen would bring. Sizing every arm to the
    // longest one put about thirty dots after a one-word arm, so a layout
    // check failed on a string no translation of that arm could produce.
    const lopsidedMessages = defineMessages({
      lopsided: {
        id: 'demo.lopsided',
        defaultMessage:
          '{n, select, one {Yes} other {This one runs on considerably longer than the other arm does}}',
        description: 'Test select with arms of very different lengths.',
      },
    });
    function Lopsided(props: { n: string }) {
      const intl = useAppIntl();
      return (
        <p>{intl.formatMessage(lopsidedMessages.lopsided, { n: props.n })}</p>
      );
    }
    const short = render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Lopsided n="one" />
      </AppI18nProvider>,
    );
    // 'Yes' is 3 characters, so a third of it is one dot.
    const shortPad = /·+/.exec(short.container.textContent ?? '')?.[0] ?? '';
    expect(shortPad).toHaveLength(1);

    const long = render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Lopsided n="other" />
      </AppI18nProvider>,
    );
    // The long arm still expands by its own third, so nothing is lost.
    const longPad = /·+/.exec(long.container.textContent ?? '')?.[0] ?? '';
    expect(longPad.length).toBeGreaterThan(10);
  });

  it('leaves interpolated runtime values alone under the pseudo-locale', () => {
    // The pseudo-locale exists to show which text is translatable. Accenting
    // a participant's name proves nothing about the copy and makes the screen
    // unreadable for the person checking it.
    const view = render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Greeting name="Ada" />
      </AppI18nProvider>,
    );
    expect(view.container.textContent).toMatch(/Héllö/);
    expect(view.container.textContent).toContain('Ada');
  });

  it('accents source text inside rich-text tags', () => {
    function Guide() {
      const intl = useAppIntl();
      return (
        <p>{intl.formatMessage(messages.guide, { link: renderGuideLink })}</p>
      );
    }
    const view = render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Guide />
      </AppI18nProvider>,
    );
    // Text wrapped in a tag is still source copy, so it has to expand with the
    // rest — a link label is exactly the sort of thing that clips.
    expect(view.getByRole('link').textContent).toBe('thé gûîdé');
  });

  it('keeps plural selection working under the pseudo-locale', () => {
    const view = render(
      <AppI18nProvider
        locale={pseudoAppLocale.locale}
        locales={[...registry, pseudoAppLocale]}
      >
        <Count count={3} />
      </AppI18nProvider>,
    );
    expect(view.getByText(/résûlts/).textContent).toContain('3');
  });
});

describe('the right-to-left pseudo-locale', () => {
  const RLO = '\u202E';
  const PDF = '\u202C';

  const inPseudoRtl = (children: ReactNode) =>
    render(
      <AppI18nProvider
        locale={pseudoRtlAppLocale.locale}
        locales={[...registry, pseudoRtlAppLocale]}
      >
        {children}
      </AppI18nProvider>,
    );

  afterEach(() => {
    document.documentElement.removeAttribute('dir');
    document.documentElement.removeAttribute('lang');
  });

  it('lays the document out right to left', () => {
    inPseudoRtl(<Greeting name="Ada" />);
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar-XB');
  });

  it('runs a message’s own text right to left and leaves its values alone', () => {
    // The words are the message's, so they take the override; the name is the
    // reader's data and keeps its own direction, isolated as it is inside an
    // Arabic sentence.
    const view = inPseudoRtl(<Greeting name="Ada" />);
    expect(view.container.textContent).toBe(
      `${RLO}Hello ${PDF}${FSI}Ada${PDI}`,
    );
  });

  it('runs text inside rich-text tags right to left', () => {
    function Guide() {
      const intl = useAppIntl();
      return (
        <p>{intl.formatMessage(messages.guide, { link: renderGuideLink })}</p>
      );
    }
    const view = inPseudoRtl(<Guide />);
    expect(within(view.container).getByRole('link').textContent).toBe(
      `${RLO}the guide${PDF}`,
    );
  });

  it('chooses a plural arm the English message has', () => {
    // Arabic has six plural categories and English messages write two. A
    // count Arabic calls "few" or "two" has to fall through to `other`, not
    // render nothing.
    const one = inPseudoRtl(<Count count={1} />);
    expect(one.container.textContent).toBe(`1${RLO} result${PDF}`);
    const few = inPseudoRtl(<Count count={3} />);
    expect(few.container.textContent).toBe(`3${RLO} results${PDF}`);
  });
});

describe('useLocaleLoadFailure without a provider', () => {
  it('reports nothing', () => {
    render(<Unavailable />);
    expect(screen.queryByText(/Could not load/)).toBeNull();
  });
});

describe('useAppLocale without a provider', () => {
  it('throws a descriptive error', () => {
    function Bare() {
      useAppLocale();
      return null;
    }
    expect(() => render(<Bare />)).toThrow(/AppI18nProvider/);
  });
});

describe('useAppDirection', () => {
  function Direction() {
    return <output>{useAppDirection()}</output>;
  }

  it('is the direction of the language on screen', () => {
    const { container } = render(
      <AppI18nProvider locale="ar" locales={registry}>
        <Direction />
      </AppI18nProvider>,
    );
    expect(container.textContent).toBe('rtl');
  });

  it('is left to right without a provider', () => {
    const { container } = render(<Direction />);
    expect(container.textContent).toBe('ltr');
  });
});

describe('AppDirectionOverride', () => {
  function Reported() {
    const { locale, direction } = useAppLocale();
    return (
      <output>
        {locale}:{direction}:{useAppDirection()}
      </output>
    );
  }

  afterEach(() => {
    document.documentElement.removeAttribute('dir');
    document.documentElement.removeAttribute('lang');
  });

  it('shows a language in the overriding direction, down through nested providers', () => {
    const { container } = render(
      <AppDirectionOverride direction="rtl">
        <AppI18nProvider locale="en" locales={registry} manageDocument={false}>
          <AppI18nProvider locale="en-GB" locales={registry}>
            <Reported />
          </AppI18nProvider>
        </AppI18nProvider>
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe('en-GB:rtl:rtl');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('en-GB');
  });

  it('overrides a right-to-left language too', () => {
    const { container } = render(
      <AppDirectionOverride direction="ltr">
        <AppI18nProvider locale="ar" locales={registry}>
          <Reported />
        </AppI18nProvider>
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe('ar:ltr:ltr');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('leaves each language in its own direction when given none', () => {
    const { container } = render(
      <AppDirectionOverride direction={null}>
        <AppI18nProvider locale="ar" locales={registry}>
          <Reported />
        </AppI18nProvider>
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe('ar:rtl:rtl');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('formats in the overriding direction without a provider', () => {
    function Formatted() {
      const intl = useAppIntl();
      return (
        <output>
          {intl.direction}:{useAppDirection()}:
          {intl.formatMessage(
            {
              id: 'demo.joined',
              defaultMessage: 'You joined {team}',
              description: 'Test message with one text value.',
            },
            { team: 'team-b!' },
          )}
        </output>
      );
    }
    const { container } = render(
      <AppDirectionOverride direction="rtl">
        <Formatted />
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe(
      `rtl:rtl:You joined ${FSI}team-b!${PDI}`,
    );
  });

  it('leaves the direction of a provider above it to the components beneath', () => {
    // The direction the layout takes and the direction the formatter isolates
    // values by are one: an override between a provider and its components
    // changes neither.
    function Directions() {
      return (
        <output>
          {useAppDirection()}:{useAppIntl().direction}
        </output>
      );
    }
    const { container } = render(
      <AppI18nProvider locale="en" locales={registry} manageDocument={false}>
        <AppDirectionOverride direction="rtl">
          <Directions />
        </AppDirectionOverride>
      </AppI18nProvider>,
    );
    expect(container.textContent).toBe('ltr:ltr');
  });

  it('reaches useAppDirection without a provider', () => {
    function Direction() {
      return <output>{useAppDirection()}</output>;
    }
    const { container } = render(
      <AppDirectionOverride direction="rtl">
        <Direction />
      </AppDirectionOverride>,
    );
    expect(container.textContent).toBe('rtl');
  });
});

const greetingOverride = (message: { id?: string }) =>
  message.id === 'demo.greeting' ? 'Kia ora' : undefined;

describe('AppIntlOverlay', () => {
  it('shows its text for the messages it answers for, and the catalog’s for the rest', () => {
    const { container } = render(
      <AppI18nProvider
        locale="en-GB"
        locales={registry}
        messages={{ 'demo.greeting': 'Good day {name}' }}
      >
        <AppIntlOverlay override={greetingOverride}>
          <Greeting name="Ada" />
          <Count count={2} />
          <span>
            <AppMessage message={messages.greeting} values={{ name: 'Ada' }} />
          </span>
        </AppIntlOverlay>
      </AppI18nProvider>,
    );
    expect(within(container).getAllByText('Kia ora')).toHaveLength(2);
    expect(within(container).getByText('2 results')).toBeDefined();
  });

  it('overlays the English defaults without a provider', () => {
    const { container } = render(
      <AppIntlOverlay override={greetingOverride}>
        <Greeting name="Ada" />
      </AppIntlOverlay>,
    );
    expect(within(container).getByText('Kia ora')).toBeDefined();
  });

  it('does not reach into a provider mounted beneath it', () => {
    const { container } = render(
      <AppIntlOverlay override={greetingOverride}>
        <AppI18nProvider locale="en" locales={registry}>
          <Greeting name="Ada" />
        </AppI18nProvider>
      </AppIntlOverlay>,
    );
    expect(within(container).getByText('Hello Ada')).toBeDefined();
  });
});

describe('AppMessage', () => {
  it('renders whole plurals and rich text without a provider', () => {
    const view = render(
      <>
        <p>
          <AppMessage message={messages.count} values={{ count: 2 }} />
        </p>
        <p>
          <AppMessage
            message={messages.guide}
            values={{ link: (chunks) => <a href="/guide">{chunks}</a> }}
          />
        </p>
      </>,
    );
    expect(within(view.container).getByText('2 results')).toBeDefined();
    expect(
      within(view.container).getByRole('link', { name: 'the guide' }),
    ).toBeDefined();
  });

  it('updates a queued message node when the provider changes', () => {
    const queued = (
      <AppMessage message={messages.greeting} values={{ name: 'Ada' }} />
    );
    const view = render(
      <AppI18nProvider locale="en" locales={registry}>
        {queued}
      </AppI18nProvider>,
    );
    expect(view.container.textContent).toBe('Hello Ada');
    view.rerender(
      <AppI18nProvider
        locale="ar"
        locales={registry}
        messages={{ 'demo.greeting': 'مرحبا {name}' }}
      >
        {queued}
      </AppI18nProvider>,
    );
    expect(view.container.textContent).toBe(`مرحبا ${FSI}Ada${PDI}`);
  });
});

describe('useLocaleCatalog', () => {
  // The suites above leave their trees mounted; these assert on copy they share.
  afterEach(cleanup);
  const translated = defineAppLocales([
    { locale: 'en', label: 'English', direction: 'ltr' },
    { locale: 'es', label: 'Español', direction: 'ltr' },
    { locale: 'fr', label: 'Français', direction: 'ltr' },
  ]);
  const spanish = { 'demo.greeting': 'Hola {name}' };
  const french = { 'demo.greeting': 'Bonjour {name}' };

  /** A catalog module the test releases when it chooses. */
  const pending = (catalog: CatalogMessages) => {
    let release = () => {};
    const loaded = new Promise<{ default: CatalogMessages }>((resolve) => {
      release = () => resolve({ default: catalog });
    });
    return { load: () => loaded, release };
  };

  function Host(props: {
    source: CatalogSource;
    locale: string;
    preloaded?: { locale: string; messages: CatalogMessages };
    restored?: string;
  }) {
    const catalog = useLocaleCatalog(
      props.source,
      props.locale,
      props.preloaded,
      props.restored,
    );
    return (
      <AppI18nProvider
        locale={catalog.locale}
        locales={translated}
        messages={catalog.messages}
        loadFailure={catalog.failure}
      >
        <Greeting name="Ada" />
        <Unavailable />
      </AppI18nProvider>
    );
  }

  it('keeps the current language on screen until the next one has loaded', async () => {
    cleanup();
    const es = pending(spanish);
    const source = createCatalogSource({
      es: es.load,
      fr: () => Promise.resolve({ default: french }),
    });
    await source.load('fr');

    const { rerender } = render(<Host source={source} locale="fr" />);
    expect(screen.getByText('Bonjour Ada')).toBeDefined();

    rerender(<Host source={source} locale="es" />);
    // Neither English nor a half-switched screen while Spanish is in flight.
    expect(screen.getByText('Bonjour Ada')).toBeDefined();
    expect(document.documentElement.lang).toBe('fr');

    await act(async () => es.release());
    expect(screen.getByText('Hola Ada')).toBeDefined();
    expect(document.documentElement.lang).toBe('es');
  });

  it('suspends a first render until its catalog has loaded instead of flashing English', async () => {
    const es = pending(spanish);
    const source = createCatalogSource({ es: es.load });

    // React retries a suspended render only when it began in an awaited act.
    await act(async () => {
      render(
        <Suspense fallback={<p>Waiting</p>}>
          <Host source={source} locale="es" />
        </Suspense>,
      );
    });
    expect(screen.getByText('Waiting')).toBeDefined();
    expect(screen.queryByText('Hello Ada')).toBeNull();

    await act(async () => es.release());
    expect(screen.getByText('Hola Ada')).toBeDefined();
  });

  it('renders a catalog loaded before the first render straight away', async () => {
    const source = createCatalogSource({
      es: () => Promise.resolve({ default: spanish }),
    });
    await source.load('es');

    render(<Host source={source} locale="es" />);
    expect(screen.getByText('Hola Ada')).toBeDefined();
  });

  it('renders a preloaded catalog without loading it again', () => {
    const es = vi.fn(() => Promise.resolve({ default: spanish }));
    const source = createCatalogSource({ es });

    render(
      <Host
        source={source}
        locale="es"
        preloaded={{ locale: 'es', messages: spanish }}
      />,
    );
    expect(screen.getByText('Hola Ada')).toBeDefined();
    expect(es).not.toHaveBeenCalled();
  });

  describe('when the first load fails', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    // A browser answers a repeated import of a module that failed to load
    // with that failure, at once. Past a few calls the loader stops settling,
    // so a render that keeps loading again ends the test instead of spinning.
    const failingSpanish = () => {
      let calls = 0;
      return vi.fn(() => {
        calls += 1;
        return calls > 5
          ? new Promise<{ default: CatalogMessages }>(() => {})
          : Promise.reject(new Error('offline'));
      });
    };

    function renderFirst(source: CatalogSource) {
      return act(async () => {
        render(
          <Suspense fallback={<p>Waiting</p>}>
            <Host source={source} locale="es" />
          </Suspense>,
        );
      });
    }

    it('falls back to English and reports the language it could not load', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const es = failingSpanish();
      await renderFirst(createCatalogSource({ es }));
      expect(screen.getByText('Hello Ada')).toBeDefined();
      expect(screen.getByText('Could not load Español')).toBeDefined();
      expect(document.documentElement.lang).toBe('en');
      // The render's own attempt, then the first retry once English is up:
      // not a new load every time React renders again.
      expect(es).toHaveBeenCalledTimes(2);
    });

    it('switches to the language once a retry loads it', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const es = vi
        .fn<() => Promise<{ default: CatalogMessages }>>()
        .mockRejectedValueOnce(new Error('offline'))
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ default: spanish });
      await renderFirst(createCatalogSource({ es }));
      expect(screen.getByText('Hello Ada')).toBeDefined();

      await act(() => vi.advanceTimersByTimeAsync(999));
      expect(screen.getByText('Hello Ada')).toBeDefined();
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(screen.getByText('Hola Ada')).toBeDefined();
      expect(screen.queryByText(/Could not load/)).toBeNull();
      expect(document.documentElement.lang).toBe('es');
    });

    it('tries afresh on its first render when the load before it failed', async () => {
      const es = vi
        .fn<() => Promise<{ default: CatalogMessages }>>()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ default: spanish });
      const source = createCatalogSource({ es });
      await source.load('es').catch(() => undefined);
      await renderFirst(source);
      expect(screen.getByText('Hola Ada')).toBeDefined();
      expect(screen.queryByText(/Could not load/)).toBeNull();
      expect(es).toHaveBeenCalledTimes(2);
    });
  });

  describe('when a locale is restored after mounting', () => {
    // React hides a suspended tree with an inline style rather than removing it.
    const shown = (text: string) => {
      const element = screen.queryByText(text);
      return element !== null && element.style.display !== 'none';
    };

    it('suspends until the restored locale has loaded instead of keeping the current one', async () => {
      const fr = pending(french);
      const source = createCatalogSource({
        es: () => Promise.resolve({ default: spanish }),
        fr: fr.load,
      });
      await source.load('es');

      const { rerender } = render(
        <Suspense fallback={<p>Waiting</p>}>
          <Host source={source} locale="es" />
        </Suspense>,
      );
      expect(shown('Hola Ada')).toBe(true);

      await act(async () => {
        rerender(
          <Suspense fallback={<p>Waiting</p>}>
            <Host source={source} locale="fr" restored="fr" />
          </Suspense>,
        );
      });
      expect(screen.getByText('Waiting')).toBeDefined();
      expect(shown('Hola Ada')).toBe(false);

      await act(async () => fr.release());
      expect(screen.getByText('Bonjour Ada')).toBeDefined();
      expect(shown('Bonjour Ada')).toBe(true);
      expect(screen.queryByText('Waiting')).toBeNull();
    });

    it('keeps the current language and reports the failure when the restored locale cannot load', async () => {
      const source = createCatalogSource({
        es: () => Promise.resolve({ default: spanish }),
        fr: () => Promise.reject(new Error('offline')),
      });
      await source.load('es');

      const { rerender } = render(
        <Suspense fallback={<p>Waiting</p>}>
          <Host source={source} locale="es" />
        </Suspense>,
      );
      await act(async () => {
        rerender(
          <Suspense fallback={<p>Waiting</p>}>
            <Host source={source} locale="fr" restored="fr" />
          </Suspense>,
        );
      });
      expect(shown('Hola Ada')).toBe(true);
      expect(screen.getByText('Could not load Français')).toBeDefined();
      expect(document.documentElement.lang).toBe('es');
    });
  });

  it('switches away from a preloaded catalog by loading the new locale', async () => {
    const fr = pending(french);
    const source = createCatalogSource({
      es: () => Promise.resolve({ default: spanish }),
      fr: fr.load,
    });
    const preloaded = { locale: 'es', messages: spanish };

    const { rerender } = render(
      <Host source={source} locale="es" preloaded={preloaded} />,
    );
    rerender(<Host source={source} locale="fr" preloaded={preloaded} />);
    expect(screen.getByText('Hola Ada')).toBeDefined();

    await act(async () => fr.release());
    expect(screen.getByText('Bonjour Ada')).toBeDefined();
  });

  describe('when the next language fails to load', () => {
    const failingFrench = (failures: number) => {
      const load = vi.fn<() => Promise<{ default: CatalogMessages }>>();
      for (let i = 0; i < failures; i++) {
        load.mockRejectedValueOnce(new Error('offline'));
      }
      return load.mockResolvedValue({ default: french });
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    it('stays in the current language and keeps trying, waiting longer after each failure', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const unhandled = vi.fn();
      process.on('unhandledRejection', unhandled);
      const fr = failingFrench(2);
      const source = createCatalogSource({
        es: () => Promise.resolve({ default: spanish }),
        fr,
      });
      await source.load('es');
      try {
        const { rerender } = render(<Host source={source} locale="es" />);
        await act(async () => rerender(<Host source={source} locale="fr" />));
        // Node reports an unhandled rejection only once the microtasks drain.
        await new Promise((resolve) => setImmediate(resolve));
        expect(fr).toHaveBeenCalledOnce();
        expect(unhandled).not.toHaveBeenCalled();
        expect(screen.getByText('Hola Ada')).toBeDefined();
        expect(screen.getByText('Could not load Français')).toBeDefined();
        expect(document.documentElement.lang).toBe('es');

        await act(() => vi.advanceTimersByTimeAsync(999));
        expect(fr).toHaveBeenCalledOnce();
        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(fr).toHaveBeenCalledTimes(2);
        expect(screen.getByText('Hola Ada')).toBeDefined();

        await act(() => vi.advanceTimersByTimeAsync(1999));
        expect(fr).toHaveBeenCalledTimes(2);
        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(fr).toHaveBeenCalledTimes(3);
        expect(screen.getByText('Bonjour Ada')).toBeDefined();
        expect(screen.queryByText(/Could not load/)).toBeNull();
        expect(document.documentElement.lang).toBe('fr');
      } finally {
        process.off('unhandledRejection', unhandled);
      }
    });

    it('waits from the first interval again when a language it gave up on is chosen again', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const fr = failingFrench(4);
      const source = createCatalogSource({
        es: () => Promise.resolve({ default: spanish }),
        fr,
      });
      await source.load('es');

      const { rerender } = render(<Host source={source} locale="es" />);
      await act(async () => rerender(<Host source={source} locale="fr" />));
      await act(() => vi.advanceTimersByTimeAsync(1000));
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(fr).toHaveBeenCalledTimes(3);

      await act(async () => rerender(<Host source={source} locale="es" />));
      // Choosing another language abandons the failed one.
      expect(screen.queryByText(/Could not load/)).toBeNull();
      await act(async () => rerender(<Host source={source} locale="fr" />));
      expect(fr).toHaveBeenCalledTimes(4);
      await act(() => vi.advanceTimersByTimeAsync(999));
      expect(fr).toHaveBeenCalledTimes(4);
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(fr).toHaveBeenCalledTimes(5);
      expect(screen.getByText('Bonjour Ada')).toBeDefined();
    });

    it('tries again as soon as the device is back online', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const fr = failingFrench(1);
      const source = createCatalogSource({
        es: () => Promise.resolve({ default: spanish }),
        fr,
      });
      await source.load('es');

      const { rerender } = render(<Host source={source} locale="es" />);
      await act(async () => rerender(<Host source={source} locale="fr" />));
      expect(fr).toHaveBeenCalledOnce();

      await act(async () => window.dispatchEvent(new Event('online')));
      expect(fr).toHaveBeenCalledTimes(2);
      await act(() => source.load('fr'));
      expect(fr).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Bonjour Ada')).toBeDefined();
    });
  });
});
