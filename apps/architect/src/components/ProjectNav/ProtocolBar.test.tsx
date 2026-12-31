import { DirectionProvider } from '@base-ui/react/direction-provider';
import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import {
  type ProtocolLockState,
  setProtocolLockState,
} from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectI18nProvider } from '~/i18n/ArchitectI18nProvider';
import { NAV_BAR_REACH_VARIABLE, NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';

import ProtocolBar from './ProtocolBar';

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [],
};

const renderBar = (
  bar: ReactNode,
  {
    lockState = 'owned',
    path = '/protocol/codebook',
  }: Readonly<{ lockState?: ProtocolLockState; path?: string }> = {},
) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocol(protocol));
  store.dispatch(setProtocolLockState(lockState));
  const { hook, history } = memoryLocation({ path, record: true });
  return {
    history,
    ...render(
      <Provider store={store}>
        <ArchitectI18nProvider>
          <Router hook={hook}>{bar}</Router>
        </ArchitectI18nProvider>
      </Provider>,
    ),
  };
};

const publishedHeight = () =>
  document.documentElement.style.getPropertyValue(NAV_HEIGHT_VARIABLE);

afterEach(() => {
  document.documentElement.style.removeProperty(NAV_HEIGHT_VARIABLE);
  document.documentElement.style.removeProperty(NAV_BAR_REACH_VARIABLE);
});

/**
 * The bar is sticky and paints above the page, so anything else that sticks to
 * the top — the stage editor's section list — has to start below it, and
 * anything scrolled into view has to land below it. Neither can be written as
 * a number: the bar's pill wraps at narrow widths, what it holds changes from
 * screen to screen, and the type scale is responsive. So the bar measures
 * itself and says how tall it is.
 */
describe('the height Architect’s navigation bar publishes', () => {
  it('is the measured height of the header, on the document root', async () => {
    renderBar(<ProtocolBar />);

    // 600px is the height the test environment's `ResizeObserver` reports for
    // every element it is asked about; what matters is that the published
    // value is the OBSERVED one and carries a unit, not a constant written
    // into the component.
    await waitFor(() => {
      expect(publishedHeight()).toBe('600px');
    });
  });

  it('never publishes a bar of no height', () => {
    renderBar(<ProtocolBar />);

    // Read synchronously, before anything has been laid out: the header
    // measures zero here, and a zero published would put everything anchored
    // to the bar back underneath it — which is the fault this exists to fix —
    // for as long as the zero stood. The stylesheet's starting value holds
    // instead, so the variable still resolves.
    expect(publishedHeight()).not.toBe('0px');
  });

  it('takes the value away again when the bar goes', async () => {
    const { unmount } = renderBar(<ProtocolBar />);

    await waitFor(() => {
      expect(publishedHeight()).toBe('600px');
    });

    // A screen with no bar on it must fall back to the stylesheet's value
    // rather than keep reserving room for a bar that is not there.
    unmount();

    expect(publishedHeight()).toBe('');
  });
});

/**
 * The header keeps space under its bar where the page shows through, so what
 * the bar covers of a page scrolled under it is less than the header's
 * height: the bar says how far down it reaches.
 */
describe('how far down the page Architect’s navigation bar reaches', () => {
  const reach = () =>
    document.documentElement.style.getPropertyValue(NAV_BAR_REACH_VARIABLE);

  it('is published on the document root, measured, and taken away with the bar', async () => {
    const { unmount } = renderBar(<ProtocolBar />);
    // The test environment lays nothing out: the bar is at the top of the
    // header, and its observed height is 600px.
    await waitFor(() => expect(reach()).toBe('600px'));
    unmount();
    expect(reach()).toBe('');
  });
});

describe('the menu Architect’s navigation bar opens on a narrow screen', () => {
  // Motion writes where an element starts from into its style before the
  // first frame, which is where the menu is caught here.
  const openMenu = (direction: 'ltr' | 'rtl') => {
    renderBar(
      // Nearer the bar than the language's own direction, which it stands in
      // for: no language Architect offers is right-to-left.
      <DirectionProvider direction={direction}>
        <ProtocolBar />
      </DirectionProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    return screen.getByRole('dialog');
  };

  it('slides in from beyond the right edge it is drawn against', () => {
    expect(openMenu('ltr').style.transform).toContain('translateX(100%)');
  });

  it('slides in from beyond the left edge in a right-to-left language', () => {
    expect(openMenu('rtl').style.transform).toContain('translateX(-100%)');
  });
});

describe('what the bar shows', () => {
  it('is the name of the protocol, which leads to its stages, and the pages', () => {
    const { history } = renderBar(<ProtocolBar />);

    expect(screen.getByRole('link', { name: 'Codebook' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    fireEvent.click(screen.getByRole('link', { name: 'Study' }));
    expect(history.at(-1)).toBe('/protocol');
  });

  it('is also the name of the stage that is being edited', () => {
    renderBar(<ProtocolBar stageName="Welcome" />, {
      path: '/protocol/stage/abc',
    });

    expect(screen.getByText('Welcome')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Welcome' })).toBeNull();
  });

  it('goes back to the card, and not to another page, where the page has the card', () => {
    const onReturnToCard = vi.fn();
    const { history } = renderBar(
      <ProtocolBar onReturnToCard={onReturnToCard} />,
      { path: '/protocol' },
    );

    fireEvent.click(screen.getByRole('link', { name: 'Study' }));
    expect(onReturnToCard).toHaveBeenCalledOnce();
    expect(history).toEqual(['/protocol']);

    // Not where the link is opened in another tab.
    fireEvent.click(screen.getByRole('link', { name: 'Study' }), {
      metaKey: true,
    });
    expect(onReturnToCard).toHaveBeenCalledOnce();
  });

  // Every page is shown read-only in a tab that another tab has taken the
  // protocol from, so every page can still be reached.
  it('says that the protocol is read-only while another tab holds it, and keeps every page', () => {
    renderBar(<ProtocolBar />, { lockState: 'open-elsewhere' });

    expect(screen.getByText('Read only')).toBeInTheDocument();
    for (const name of ['Stages', 'Resources', 'Codebook', 'Summary']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('says nothing about it while this tab holds the protocol', () => {
    renderBar(<ProtocolBar />);
    expect(screen.queryByText('Read only')).toBeNull();
  });
});
