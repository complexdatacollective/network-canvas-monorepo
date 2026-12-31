import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ArchitectI18nProvider } from '~/i18n/ArchitectI18nProvider';
import { belowSiteNav, SITE_NAV_HEIGHT_VARIABLE } from '~/utils/siteNavHeight';

import ProjectSiteHeader from './ProjectSiteHeader';

vi.mock('~/components/AppUpdate/AppUpdatePill', () => ({
  default: () => null,
}));

let report: (intersectionRatio: number) => void = () => undefined;

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        callback: (
          entries: { isIntersecting: boolean; intersectionRatio: number }[],
        ) => void,
      ) {
        // At the edge it counts as intersecting, with nothing of it in view.
        report = (intersectionRatio) =>
          callback([{ isIntersecting: true, intersectionRatio }]);
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const shown = () =>
  document.documentElement.style.getPropertyValue('--architect-site-nav-shown');

describe('the header above the bar of a protocol', () => {
  it('says how much room it takes while it is seen, and none after that', () => {
    const { unmount } = render(
      <ArchitectI18nProvider>
        <ProjectSiteHeader />
      </ArchitectI18nProvider>,
    );
    expect(belowSiteNav('--bar')).toContain('var(--architect-site-nav-shown)');
    act(() => report(1));
    expect(shown()).toBe(`var(${SITE_NAV_HEIGHT_VARIABLE})`);
    act(() => report(0));
    expect(shown()).toBe('0px');
    unmount();
    expect(shown()).toBe('');
  });

  it('has Architect’s own logo, which leads to the start screen, and the links of the websites, which open in a new tab', () => {
    render(
      <ArchitectI18nProvider>
        <ProjectSiteHeader />
      </ArchitectI18nProvider>,
    );
    const logo = screen.getByRole('link', { name: 'Architect' });
    expect(logo).toHaveAttribute('href', '/');
    expect(logo).not.toHaveAttribute('target');
    const links = screen
      .getAllByRole('link')
      .filter(
        (link) => link !== logo && !link.getAttribute('href')?.startsWith('#'),
      );
    expect(links.length).toBeGreaterThan(3);
    for (const link of links) expect(link).toHaveAttribute('target', '_blank');
  });

  it('asks to be brought back when a control in it takes the focus', () => {
    const onControlFocus = vi.fn();
    render(
      <ArchitectI18nProvider>
        <ProjectSiteHeader onControlFocus={onControlFocus} />
      </ArchitectI18nProvider>,
    );
    act(() => screen.getAllByRole('link')[0]?.focus());
    expect(onControlFocus).toHaveBeenCalled();
  });
});
