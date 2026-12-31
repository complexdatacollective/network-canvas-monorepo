import { Toast } from '@base-ui/react/toast';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { frame } from 'motion/react';
import { createPortal } from 'react-dom';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { AppUpdateProvider } from '~/components/AppUpdate/AppUpdateProvider';
import createTimeline from '~/ducks/middleware/timeline';
import { changeProtocol } from '~/ducks/modules/__tests__/changeProtocol';
import activeProtocol, {
  setActiveProtocol,
} from '~/ducks/modules/activeProtocol';
import app, { setProtocolLockState } from '~/ducks/modules/app';
import protocols from '~/ducks/modules/protocols';
import protocolValidation from '~/ducks/modules/protocolValidation';
import { getCanUndo } from '~/selectors/protocol';
import { clearScrollPositions } from '~/utils/scrollPositions';

import { ActionToolbarProvider } from '../ProjectNav/ActionToolbar';
import ProjectLayout from '../ProjectNav/ProjectLayout';
import { routeFocusTargetProps } from '../RouteFocus';

// Its real links and menus take no part in what the layout does with the wheel,
// the keys and the scrolling over them.
vi.mock('~/components/ProjectNav/ProtocolBar', () => ({
  default: () => (
    <>
      <a href="/protocol/codebook">Codebook link</a>
      <button type="button" onKeyDown={(event) => event.preventDefault()}>
        Language
      </button>
      {createPortal(<div>An item of a menu</div>, document.body)}
      <div style={{ overflowY: 'auto' }}>
        <a href="/link">A link in a menu that scrolls</a>
      </div>
    </>
  ),
}));

const protocol: CurrentProtocol = {
  name: 'Test Protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  stages: [],
  codebook: {},
};

const createTestStore = () =>
  configureStore({
    reducer: combineReducers({
      app,
      protocols,
      protocolValidation,
      activeProtocol: createTimeline(activeProtocol),
    }),
  });

type TestStore = ReturnType<typeof createTestStore>;

// A protocol with something on its timeline, so an Undo control rendered here
// would be a live one rather than a disabled stub.
const openProtocolWithHistory = (store: TestStore) => {
  store.dispatch(setActiveProtocol(protocol));
  changeProtocol(store, { name: 'Renamed' });
};

const createAddress = () => memoryLocation({ path: '/protocol' });

describe('ProjectLayout', () => {
  let store: TestStore;
  let address: ReturnType<typeof createAddress>;
  const goTo = (path: string) => act(() => address.navigate(path));

  const renderLayout = () =>
    render(
      <Provider store={store}>
        <Router hook={address.hook}>
          <Toast.Provider>
            <AppUpdateProvider>
              <ActionToolbarProvider>
                <ProjectLayout>
                  <div data-testid="page">
                    <h1 {...routeFocusTargetProps}>Stages</h1>
                    <span data-part="protocol-card">Card</span>
                  </div>
                </ProjectLayout>
              </ActionToolbarProvider>
            </AppUpdateProvider>
          </Toast.Provider>
        </Router>
      </Provider>,
    );

  beforeEach(() => {
    store = createTestStore();
    clearScrollPositions();
    address = createAddress();
  });

  // The Summary is read-only because it is a report, and not because this tab
  // cannot save. An Undo there is still saved.
  it('keeps Undo and Redo on the Summary report', () => {
    openProtocolWithHistory(store);
    goTo('/protocol/summary');

    renderLayout();

    expect(getCanUndo(store.getState())).toBe(true);
    expect(screen.getByRole('button', { name: /undo/i })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(screen.getByRole('button', { name: /print/i })).toBeInTheDocument();
  });

  // The other kind of read-only. Another tab owns the saved copy, so autosave
  // is refused and the library write behind any change here is dropped: an Undo
  // control would rewind what is on screen and never reach disk.
  it('offers no Undo or Redo while another tab holds the saved copy', () => {
    openProtocolWithHistory(store);
    store.dispatch(setProtocolLockState('open-elsewhere'));

    renderLayout();

    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull();
    // Export is still offered: it is how the work gets out.
    expect(
      screen.getByRole('button', { name: /^export$/i }),
    ).toBeInTheDocument();
  });

  // A tab another tab has taken the protocol from shows every page read-only,
  // so the decision cannot be keyed on the Summary path.
  it('offers no Undo or Redo on any route while another tab holds the saved copy', () => {
    openProtocolWithHistory(store);
    goTo('/protocol/codebook');
    store.dispatch(setProtocolLockState('open-elsewhere'));

    renderLayout();

    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /redo/i })).toBeNull();
    // Print is the Summary's: other pages would print their editing chrome.
    expect(screen.queryByRole('button', { name: /print/i })).toBeNull();
  });

  it('offers Print on the Summary while another tab holds the saved copy', () => {
    openProtocolWithHistory(store);
    goTo('/protocol/summary');
    store.dispatch(setProtocolLockState('open-elsewhere'));

    renderLayout();

    expect(screen.getByRole('button', { name: /print/i })).toBeInTheDocument();
  });

  it('keeps Undo and Redo on a normal authoring page', () => {
    openProtocolWithHistory(store);

    renderLayout();

    expect(screen.getByRole('button', { name: /undo/i })).not.toHaveAttribute(
      'aria-disabled',
    );
    expect(screen.queryByRole('button', { name: /print/i })).toBeNull();
  });

  it('starts at the top of a page that has not been opened before, and returns to where another one was left', () => {
    openProtocolWithHistory(store);
    goTo('/protocol/codebook');
    renderLayout();
    const scroller = screen.getByRole('main').parentElement!;
    scroller.scrollTop = 900;
    fireEvent.scroll(scroller);

    goTo('/protocol/assets');
    expect(scroller.scrollTop).toBe(0);

    goTo('/protocol/codebook');
    expect(scroller.scrollTop).toBe(900);
  });

  it('scrolls the page with the wheel over the bar, and not over a menu opened from it', () => {
    goTo('/protocol/codebook');
    openProtocolWithHistory(store);
    renderLayout();
    const scrollBy = vi.fn();
    screen.getByRole('main').parentElement!.scrollBy = scrollBy;

    fireEvent.wheel(screen.getByText('An item of a menu'), { deltaY: 100 });
    fireEvent.wheel(screen.getByText('A link in a menu that scrolls'), {
      deltaY: 100,
    });
    expect(scrollBy).not.toHaveBeenCalled();
    fireEvent.wheel(screen.getByRole('link', { name: 'Codebook link' }), {
      deltaY: 100,
    });
    expect(scrollBy).toHaveBeenCalledWith({ top: 100 });
  });

  describe('the bar on the page with the card of the protocol', () => {
    const bar = () => screen.queryByRole('link', { name: 'Codebook link' });
    // How far below the top of the window the card of the protocol ends.
    const scrollTo = (scroller: HTMLElement, bottom: number) => {
      vi.spyOn(
        screen.getByText('Card'),
        'getBoundingClientRect',
      ).mockReturnValue(DOMRect.fromRect({ y: bottom - 400, height: 400 }));
      fireEvent.scroll(scroller);
    };

    // Motion ends a movement in a frame of its own, also with animations off.
    const endMovements = () =>
      act(async () => {
        for (let count = 0; count < 3; count += 1) {
          await new Promise<void>((resolve) => {
            frame.postRender(() => resolve());
          });
        }
      });

    it('is there only while nothing of the card is in view', async () => {
      openProtocolWithHistory(store);
      renderLayout();
      const scroller = screen.getByRole('main').parentElement!;
      scrollTo(scroller, 1);
      await waitFor(() => expect(bar()).toBeNull());
      expect(scroller).toHaveAttribute('data-page-morph-protocol');

      scrollTo(scroller, 0);
      expect(bar()).toBeInTheDocument();
      // The bar is what turns into the bar of the next page, and not the card.
      expect(scroller).not.toHaveAttribute('data-page-morph-protocol');

      scrollTo(scroller, 1);
      expect(scroller).toHaveAttribute('data-page-morph-protocol');
      await waitFor(() => expect(bar()).toBeNull());
    });

    it('stays where the page scrolls back down while it leaves', async () => {
      openProtocolWithHistory(store);
      renderLayout();
      const scroller = screen.getByRole('main').parentElement!;
      scrollTo(scroller, 0);
      const link = bar();
      scrollTo(scroller, 1);
      scrollTo(scroller, 0);
      await endMovements();
      expect(bar()).toBe(link);
    });

    it('gives the focus to the heading of the page when it leaves with the focus in it', async () => {
      openProtocolWithHistory(store);
      renderLayout();
      const scroller = screen.getByRole('main').parentElement!;
      scrollTo(scroller, 0);
      act(() => bar()!.focus());
      scrollTo(scroller, 1);
      await waitFor(() => expect(bar()).toBeNull());
      expect(screen.getByRole('heading', { name: 'Stages' })).toHaveFocus();
    });

    it('gives the focus on also where the page with the card opens from it', () => {
      openProtocolWithHistory(store);
      goTo('/protocol/codebook');
      renderLayout();
      vi.spyOn(
        screen.getByText('Card'),
        'getBoundingClientRect',
      ).mockReturnValue(DOMRect.fromRect({ y: 100, height: 400 }));
      act(() => bar()!.focus());
      goTo('/protocol');
      expect(bar()).toBeNull();
      expect(screen.getByRole('heading', { name: 'Stages' })).toHaveFocus();
    });

    it('takes no room, so that the stages stay where they are', () => {
      openProtocolWithHistory(store);
      renderLayout();
      const scroller = screen.getByRole('main').parentElement!;
      const room = scroller.firstElementChild!.className;
      scrollTo(scroller, -1);
      expect(scroller.firstElementChild!.className).toBe(room);
    });
  });

  describe('keys that scroll, pressed while the navigation bar has focus', () => {
    const renderScroller = () => {
      goTo('/protocol/codebook');
      openProtocolWithHistory(store);
      renderLayout();
      const scroller = screen.getByRole('main').parentElement!;
      Object.defineProperty(scroller, 'clientHeight', { value: 500 });
      Object.defineProperty(scroller, 'scrollHeight', { value: 3000 });
      return scroller;
    };

    it('scroll the page', () => {
      const scroller = renderScroller();
      const link = screen.getByRole('link', { name: 'Codebook link' });

      fireEvent.keyDown(link, { key: 'PageDown' });
      expect(scroller.scrollTop).toBe(400);
      fireEvent.keyDown(link, { key: 'ArrowUp' });
      expect(scroller.scrollTop).toBe(360);
      fireEvent.keyDown(link, { key: 'End' });
      expect(scroller.scrollTop).toBe(3000);
      fireEvent.keyDown(link, { key: 'Home' });
      expect(scroller.scrollTop).toBe(0);
    });

    it('leave a key to the control that uses it, and to the browser with a modifier', () => {
      const scroller = renderScroller();

      fireEvent.keyDown(screen.getByRole('button', { name: 'Language' }), {
        key: 'ArrowDown',
      });
      fireEvent.keyDown(screen.getByRole('link', { name: 'Codebook link' }), {
        key: 'ArrowDown',
        altKey: true,
      });
      fireEvent.keyDown(screen.getByText('A link in a menu that scrolls'), {
        key: 'PageDown',
      });
      expect(scroller.scrollTop).toBe(0);
    });
  });
});
