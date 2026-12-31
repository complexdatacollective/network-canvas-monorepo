import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createPortal } from 'react-dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { PortalContainerProvider } from '../../PortalContainer';
import SiteNavigation from '../SiteNavigation';
import { SITE_NAVIGATION_SKIP_TARGET_ID } from '../SiteNavigation.constants';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

describe('SiteNavigation skip link', () => {
  it('is the first focusable element in the header and reachable with one Tab', async () => {
    const user = userEvent.setup();
    render(<SiteNavigation locale="en-US" site="website" />);

    const header = screen.getByRole('banner');
    const skipLink = screen.getByRole('link', {
      name: 'Skip to main content',
    });

    // Ahead of everything else the header renders, including the brand link
    // that used to be first.
    expect(header.querySelectorAll(FOCUSABLE_SELECTOR)[0]).toBe(skipLink);
    expect(skipLink).toHaveAttribute('href', '#main-content');

    await user.tab();
    expect(skipLink).toHaveFocus();
  });

  it('links to the id the host page supplies', () => {
    render(
      <SiteNavigation locale="en-US" site="website" skipToId="content-start" />,
    );

    expect(
      screen.getByRole('link', { name: 'Skip to main content' }),
    ).toHaveAttribute('href', '#content-start');
  });

  it('translates the label with the rest of the navigation copy', () => {
    render(<SiteNavigation locale="es" site="website" />);

    expect(
      screen.getByRole('link', { name: 'Saltar al contenido principal' }),
    ).toHaveAttribute('href', '#main-content');
  });

  it('lands focus on the host target, making it focusable when it is not', async () => {
    const user = userEvent.setup();
    render(
      <>
        <SiteNavigation locale="en-US" site="website" />
        <main id={SITE_NAVIGATION_SKIP_TARGET_ID}>Page content</main>
      </>,
    );

    const target = screen.getByRole('main');
    expect(target).not.toHaveAttribute('tabindex');

    await user.click(
      screen.getByRole('link', { name: 'Skip to main content' }),
    );

    expect(target).toHaveAttribute('tabindex', '-1');
    expect(target).toHaveFocus();
  });

  it('leaves a target the host already made focusable as it found it', async () => {
    const user = userEvent.setup();
    render(<SiteNavigation locale="en-US" site="website" />);

    // Built outside the render tree so the host's own `tabindex` is the thing
    // under test rather than something this file's JSX describes.
    const target = document.createElement('main');
    target.id = SITE_NAVIGATION_SKIP_TARGET_ID;
    target.tabIndex = 0;
    document.body.append(target);

    try {
      await user.click(
        screen.getByRole('link', { name: 'Skip to main content' }),
      );

      expect(target.getAttribute('tabindex')).toBe('0');
      expect(target).toHaveFocus();
    } finally {
      target.remove();
    }
  });

  it('does nothing when the host page has no matching target', async () => {
    const user = userEvent.setup();
    render(<SiteNavigation locale="en-US" site="website" />);

    const skipLink = screen.getByRole('link', {
      name: 'Skip to main content',
    });
    await user.click(skipLink);

    expect(document.getElementById(SITE_NAVIGATION_SKIP_TARGET_ID)).toBeNull();
    expect(skipLink).toHaveFocus();
  });
});

describe('SiteNavigation', () => {
  it('owns the canonical English destinations and active state', () => {
    render(
      <SiteNavigation
        activeItemId="documentation"
        locale="en-US"
        site="website"
      />,
    );

    expect(
      screen.getByRole('link', { name: 'Network Canvas home' }),
    ).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Community' })).toHaveAttribute(
      'href',
      'https://community.networkcanvas.com/',
    );
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'href',
      'https://documentation.networkcanvas.com/',
    );
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      screen.getByRole('link', { name: 'Protocol Gallery' }),
    ).toHaveAttribute('href', 'https://protocolgallery.networkcanvas.com/');
    expect(screen.getByRole('link', { name: 'Updates' })).toHaveAttribute(
      'href',
      '/updates',
    );
    expect(screen.getByRole('link', { name: 'Updates' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(
      screen.getByRole('button', { name: 'Software' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
      'href',
      '/get-started',
    );
  });

  it('selects Spanish copy from the locale and resolves docs routing', () => {
    render(
      <SiteNavigation
        activeItemId="documentation"
        locale="es"
        site="documentation"
      />,
    );

    expect(
      screen.getByRole('navigation', { name: 'Navegación principal' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Inicio de Network Canvas' }),
    ).toHaveAttribute('href', 'https://networkcanvas.com/');
    expect(screen.getByRole('link', { name: 'Documentación' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(
      screen.getByRole('link', { name: 'Documentación' }),
    ).not.toHaveAttribute('target');
    expect(
      screen.getByRole('link', { name: 'Galería de protocolos' }),
    ).toHaveAttribute('href', 'https://protocolgallery.networkcanvas.com/');
    expect(screen.getByRole('link', { name: 'Novedades' })).toHaveAttribute(
      'href',
      'https://networkcanvas.com/es/updates/',
    );
    expect(screen.getByRole('link', { name: 'Novedades' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByRole('link', { name: 'Comenzar' })).toHaveAttribute(
      'href',
      'https://networkcanvas.com/download',
    );
  });

  it('renders the canonical compact groups and app-owned utility slot', () => {
    const renderUtility = vi.fn(({ view }: { view: 'desktop' | 'mobile' }) => (
      <button type="button">Theme {view}</button>
    ));

    render(
      <SiteNavigation
        locale="en-US"
        site="documentation"
        renderUtility={renderUtility}
      />,
    );

    expect(screen.getByText('Theme desktop')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Open site navigation' }),
    );

    const compactNavigation = screen.getAllByRole('navigation', {
      name: 'Primary navigation',
    })[1];
    if (!compactNavigation) throw new Error('Expected compact navigation.');

    expect(
      within(compactNavigation).getByText('Resources'),
    ).toBeInTheDocument();
    expect(within(compactNavigation).getByText('Software')).toBeInTheDocument();
    expect(
      within(compactNavigation).getByRole('link', { name: 'Open Architect' }),
    ).toHaveAttribute('href', 'https://architect.networkcanvas.com/');
    expect(
      within(compactNavigation).getByRole('link', {
        name: 'Get Architect Classic',
      }),
    ).toHaveAttribute(
      'href',
      'https://networkcanvas.com/get-started#architect-classic-downloads',
    );
    expect(
      within(compactNavigation).getByRole('link', { name: 'Open Interviewer' }),
    ).toHaveAttribute('href', 'https://interviewer.networkcanvas.com/');
    expect(
      within(compactNavigation).getByRole('link', {
        name: 'Get Interviewer Classic',
      }),
    ).toHaveAttribute(
      'href',
      'https://networkcanvas.com/get-started#interviewer-classic-downloads',
    );
    expect(
      within(compactNavigation).getByRole('link', {
        name: 'Try the Fresco Sandbox',
      }),
    ).toHaveAttribute('href', 'https://fresco-sandbox.networkcanvas.com/');
    expect(screen.getByText('Theme mobile')).toBeInTheDocument();
    expect(renderUtility).toHaveBeenCalledWith(
      expect.objectContaining({ view: 'mobile' }),
    );
  });

  it('marks the resources group active when selected directly', () => {
    render(
      <SiteNavigation activeItemId="resources" locale="en-US" site="website" />,
    );

    const resourcesButton = screen.getByRole('button', { name: 'Resources' });
    expect(resourcesButton).toHaveAttribute('aria-current', 'page');
  });

  it('lays out modern apps above their Classic counterparts', () => {
    render(<SiteNavigation locale="en-US" site="website" />);

    fireEvent.click(screen.getByRole('button', { name: 'Software' }));
    const architectClassicLink = screen.getByRole('link', {
      name: 'Architect Classic',
    });
    const softwareGrid = architectClassicLink.closest('ul');
    const softwarePopup = architectClassicLink.closest('nav');
    if (!softwareGrid) throw new Error('Expected the software grid.');
    if (!softwarePopup) throw new Error('Expected the software popup.');
    const softwareViewport = softwarePopup.querySelector(':scope > div');
    if (!softwareViewport) throw new Error('Expected the software viewport.');

    expect(softwareGrid).toHaveClass(
      'grid',
      'grid-cols-[repeat(auto-fill,23rem)]',
      'max-w-[min(70rem,calc(100vw-4.5rem))]',
    );
    expect(softwarePopup).toHaveClass(
      'h-(--popup-height)',
      'w-(--popup-width)',
    );
    expect(softwareViewport).toHaveClass('relative');
    expect(within(softwareGrid).getAllByRole('listitem')).toHaveLength(5);
    expect(
      within(softwareGrid)
        .getAllByRole('link')
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual([
      'Architect',
      'Interviewer',
      'Fresco',
      'Architect Classic',
      'Interviewer Classic',
    ]);
    expect(architectClassicLink).toHaveClass(
      'items-start',
      'gap-4',
      'p-5',
      'hover:bg-cyber-grape/10',
      'dark:hover:bg-platinum-dark/10',
    );
    expect(architectClassicLink.querySelector('img')).toHaveAttribute(
      'alt',
      '',
    );
    expect(
      within(architectClassicLink).getByText('Architect Classic'),
    ).toHaveClass('text-cyber-grape', 'dark:text-platinum-dark');
    expect(
      within(architectClassicLink).getByText('Get Architect Classic'),
    ).toHaveClass('mt-auto');
  });

  it('exposes an active compact navigation group semantically', () => {
    render(
      <SiteNavigation activeItemId="resources" locale="en-US" site="website" />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Open site navigation' }),
    );
    const compactNavigation = screen.getAllByRole('navigation', {
      name: 'Primary navigation',
    })[1];
    if (!compactNavigation) throw new Error('Expected compact navigation.');

    expect(within(compactNavigation).getByText('Resources')).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('renders app-owned content beside the compact menu control', () => {
    render(
      <SiteNavigation
        locale="en-US"
        site="documentation"
        mobileAccessory={<span>Search documentation</span>}
      />,
    );

    expect(screen.getByText('Search documentation')).toBeInTheDocument();
    const menuButton = screen.getByRole('button', {
      name: 'Open site navigation',
    });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton.parentElement).toHaveClass('@min-[64rem]:hidden');
  });

  it('closes the compact menu after following a link', () => {
    render(<SiteNavigation locale="en-US" site="website" />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Open site navigation' }),
    );
    const mobileCommunityLink = screen.getAllByRole('link', {
      name: 'Community',
    })[1];
    if (!mobileCommunityLink) {
      throw new Error('Expected a compact Community link.');
    }
    fireEvent.click(mobileCommunityLink);

    expect(
      screen.getByRole('button', { name: 'Open site navigation' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('returns focus to the compact trigger when Escape dismisses the menu', () => {
    render(<SiteNavigation locale="en-US" site="website" />);

    const menuButton = screen.getByRole('button', {
      name: 'Open site navigation',
    });
    fireEvent.click(menuButton);
    const mobileCommunityLink = screen.getAllByRole('link', {
      name: 'Community',
    })[1];
    if (!mobileCommunityLink) {
      throw new Error('Expected a compact Community link.');
    }
    mobileCommunityLink.focus();
    fireEvent.keyDown(mobileCommunityLink, { key: 'Escape' });

    expect(
      screen.getByRole('button', { name: 'Open site navigation' }),
    ).toHaveAttribute('aria-expanded', 'false');
    expect(menuButton).toHaveFocus();
  });

  it('renders every destination absolutely for external hosts', () => {
    render(
      <SiteNavigation
        activeItemId="community"
        locale="en-US"
        site="external"
      />,
    );

    expect(
      screen.getByRole('link', { name: 'Network Canvas home' }),
    ).toHaveAttribute('href', 'https://networkcanvas.com/');
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'href',
      'https://documentation.networkcanvas.com/',
    );
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(screen.getByRole('link', { name: 'Community' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
      'href',
      'https://networkcanvas.com/download',
    );
  });

  it('portals desktop menus into the app portal container when provided', () => {
    const { baseElement } = render(
      <PortalContainerProvider>
        <SiteNavigation locale="en-US" site="website" />
      </PortalContainerProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Software' }));
    const architectLink = screen.getByRole('link', { name: 'Architect' });
    // The portal container's layer: every popup on it carries `z-3000` too.
    const portalLayer = baseElement.querySelector('.isolate.z-3000');
    if (!portalLayer) throw new Error('Expected the portal container layer.');

    expect(portalLayer).toContainElement(architectLink);
  });

  it('keeps portaling to the document body without a provider', () => {
    const { container } = render(
      <SiteNavigation locale="en-US" site="website" />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Software' }));

    const architectLink = screen.getByRole('link', { name: 'Architect' });
    expect(container).not.toContainElement(architectLink);
    expect(document.body).toContainElement(architectLink);
    expect(architectLink.closest('.isolate.z-3000')).toBeNull();
  });
});

describe('SiteNavigation inside a host', () => {
  it('lists its links for a host menu without a header of its own', () => {
    render(
      <SiteNavigation
        activeItemId="community"
        layout="menu"
        locale="en-US"
        site="external"
      />,
    );

    const navigation = screen.getByRole('navigation', {
      name: 'Primary navigation',
    });
    expect(
      within(navigation).getByRole('link', { name: 'Community' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(navigation).getByRole('link', { name: 'Open Architect' }),
    ).toBeInTheDocument();
    // The host's page and menu already carry these.
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Skip to main content' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Network Canvas home' }),
    ).not.toBeInTheDocument();
  });

  it('shows its logo and links beside a host’s own controls', () => {
    const onFitChange = vi.fn();
    render(
      <SiteNavigation
        activeItemId="community"
        layout="embedded"
        locale="en-US"
        onFitChange={onFitChange}
        site="external"
      />,
    );

    expect(
      screen.getByRole('link', { name: 'Network Canvas home' }),
    ).toHaveAttribute('href', 'https://networkcanvas.com/');
    expect(screen.getByRole('link', { name: 'Community' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Software' })).toBeVisible();
    expect(
      screen.queryByRole('link', { name: 'Skip to main content' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Get Started' }),
    ).not.toBeInTheDocument();
    expect(onFitChange).toHaveBeenCalledWith('full');
  });

  it('opens the host’s menu from the host’s own entry', () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <SiteNavigation
        activeItemId="community"
        hostMenu={{ open: false, onToggle }}
        layout="embedded"
        locale="en-US"
        site="external"
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Community' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('part', 'host-menu-trigger');
    // The entry is the menu's trigger, not a second link to the host.
    expect(
      screen.queryByRole('link', { name: 'Community' }),
    ).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(onToggle).toHaveBeenCalledWith(trigger);

    rerender(
      <SiteNavigation
        activeItemId="community"
        hostMenu={{ open: true, onToggle }}
        layout="embedded"
        locale="en-US"
        site="external"
      />,
    );
    expect(screen.getByRole('button', { name: 'Community' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });
});

describe('SiteNavigation inside an app', () => {
  const user = userEvent.setup();

  it('has the icon and the name of the app as a link to its first page, if the app has one', () => {
    const { rerender } = render(
      <SiteNavigation
        locale="en-US"
        product="architect"
        site="external"
        renderProductLink={({ children, ...link }) => (
          <a href="/first" {...link}>
            {children}
          </a>
        )}
      />,
    );
    const link = screen.getByRole('link', { name: 'Architect' });
    expect(link).toHaveAttribute('href', '/first');
    expect(link.querySelector('img')).toHaveAttribute(
      'src',
      expect.stringContaining('architect'),
    );

    rerender(
      <SiteNavigation locale="en-US" product="architect" site="external" />,
    );
    expect(screen.queryByRole('link', { name: 'Architect' })).toBeNull();
  });

  it('shows what belongs next to the name of the app once, and outside its link', () => {
    render(
      <SiteNavigation
        locale="en-US"
        product="architect"
        site="external"
        renderProductLink={({ children, ...link }) => (
          <a href="/first" {...link}>
            {children}
          </a>
        )}
        productAccessory={<button type="button">v9.0.1</button>}
      />,
    );
    const link = screen.getByRole('link', { name: 'Architect' });
    const version = screen.getByRole('button', { name: 'v9.0.1' });
    expect(link).not.toContainElement(version);
    expect(link.nextElementSibling).toBe(version);
  });

  it('names the app, and neither links the logo out of it nor offers “Get started”', () => {
    render(
      <SiteNavigation locale="en-US" product="architect" site="external" />,
    );

    expect(
      within(screen.getByRole('banner')).getByText('Architect'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Network Canvas home' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Get Started' }),
    ).not.toBeInTheDocument();
  });

  it('marks the app as the current one in the Software menu, where the others are links', async () => {
    render(
      <SiteNavigation locale="en-US" product="architect" site="external" />,
    );
    await user.click(screen.getByRole('button', { name: 'Software' }));

    const interviewer = await screen.findByRole('link', {
      name: 'Interviewer',
    });
    expect(interviewer).toHaveAttribute(
      'href',
      'https://interviewer.networkcanvas.com/',
    );
    const current = document.querySelector('[aria-current="true"]');
    expect(current).toHaveTextContent(/^Architect/);
    expect(current).not.toHaveTextContent('Open Architect');
    expect(
      screen.queryByRole('link', { name: 'Architect' }),
    ).not.toBeInTheDocument();
  });

  it('leaves the app out of the compact menu', async () => {
    render(
      <SiteNavigation locale="en-US" product="architect" site="external" />,
    );
    await user.click(
      screen.getByRole('button', { name: 'Open site navigation' }),
    );

    expect(
      screen.getByRole('link', { name: 'Open Interviewer' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Open Architect' }),
    ).not.toBeInTheDocument();
  });

  describe('the compact menu', () => {
    const toggle = () =>
      screen.getByRole('button', { name: /^(Open|Close) site navigation$/ });
    const openCompactMenu = async (product?: 'architect') => {
      render(
        <>
          <SiteNavigation
            locale="en-US"
            product={product}
            site="external"
            renderUtility={({ view }) =>
              view === 'mobile' &&
              createPortal(
                <button type="button">Spanish</button>,
                document.body,
              )
            }
          />
          <button type="button">Create a new protocol</button>
        </>,
      );
      await user.click(toggle());
      expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    };

    it('gives the focus back to its button when a link opens another tab', async () => {
      await openCompactMenu('architect');
      screen.getByRole('link', { name: 'Open Interviewer' }).focus();
      await user.keyboard('{Enter}');

      expect(toggle()).toHaveAttribute('aria-expanded', 'false');
      expect(toggle()).toHaveFocus();
    });

    it.each([
      ['on its button', () => expect(toggle()).toHaveFocus()],
      ['on nothing', () => act(() => toggle().blur())],
    ])('closes with Escape while the focus is %s', async (_place, place) => {
      await openCompactMenu('architect');
      place();
      await user.keyboard('{Escape}');

      expect(toggle()).toHaveAttribute('aria-expanded', 'false');
      expect(toggle()).toHaveFocus();
    });

    it('closes when a control outside it is pressed or takes the focus', async () => {
      await openCompactMenu('architect');
      const outside = screen.getByRole('button', {
        name: 'Create a new protocol',
      });
      fireEvent.pointerDown(outside);
      expect(toggle()).toHaveAttribute('aria-expanded', 'false');

      await user.click(toggle());
      expect(toggle()).toHaveAttribute('aria-expanded', 'true');
      act(() => outside.focus());
      expect(toggle()).toHaveAttribute('aria-expanded', 'false');
      expect(outside).toHaveFocus();
    });

    it('stays open for what one of its controls opens elsewhere in the document', async () => {
      await openCompactMenu('architect');
      await user.click(screen.getByRole('button', { name: 'Spanish' }));

      expect(screen.getByRole('button', { name: 'Spanish' })).toHaveFocus();
      expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    });

    it('closes only with its button, a link or Escape on a website', async () => {
      await openCompactMenu();
      await user.click(
        screen.getByRole('button', { name: 'Create a new protocol' }),
      );

      expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    });
  });

  it.each(['Resources', 'Software'])(
    'opens the %s menu on a click, and as the pointer passes only where a site leaves that on',
    async (name) => {
      // The clock also runs by itself, which user events wait for.
      vi.useFakeTimers({ shouldAdvanceTime: true });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      // Longer than the 100 ms after which a pointer opens the menu.
      const waitForHover = () => act(() => vi.advanceTimersByTimeAsync(300));
      const { rerender } = render(
        <SiteNavigation locale="en-US" menusOpenOn="click" site="external" />,
      );
      const trigger = screen.getByRole('button', { name });

      await user.hover(trigger);
      await waitForHover();
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await user.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await user.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await user.unhover(trigger);

      rerender(<SiteNavigation locale="en-US" site="external" />);
      await user.hover(trigger);
      await waitForHover();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    },
  );

  it('moves the focus to the content and leaves the address and the history to the app', () => {
    const page = (product?: 'architect') => (
      <>
        <SiteNavigation locale="en-US" product={product} site="external" />
        <main id={SITE_NAVIGATION_SKIP_TARGET_ID}>Page content</main>
      </>
    );
    // `false` is a click whose own effect, following the link, was prevented.
    const follow = () =>
      fireEvent.click(
        screen.getByRole('link', { name: 'Skip to main content' }),
      );
    const { rerender } = render(page('architect'));
    expect(follow()).toBe(false);
    expect(screen.getByRole('main')).toHaveFocus();

    rerender(page());
    expect(follow()).toBe(true);
  });
});
