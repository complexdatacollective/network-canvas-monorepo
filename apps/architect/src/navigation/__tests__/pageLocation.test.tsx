import { act, render, screen } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Router, useLocation, useSearch } from 'wouter';

import { pageLocation } from '../pageLocation';

const Address = () => {
  const [pathname, navigate] = useLocation();
  return (
    <>
      <p>{`${pathname}?${useSearch()}`}</p>
      <button type="button" onClick={() => navigate('/protocol/codebook')}>
        Codebook
      </button>
    </>
  );
};

const renderAt = (path: string) => {
  window.history.replaceState(null, '', path);
  render(
    <Router {...pageLocation}>
      <Address />
    </Router>,
  );
};

const go = (path: string) =>
  act(() => {
    window.history.pushState(null, '', path);
  });

describe('the address of the page that is drawn', () => {
  // A browser that can move parts, which jsdom cannot. It has not taken its
  // picture of the last page until the test calls what it was given.
  const startViewTransition = vi.fn((_update: () => Promise<void>) => ({
    ready: Promise.resolve(),
    finished: Promise.resolve(),
  }));

  beforeEach(() => {
    MotionGlobalConfig.skipAnimations = false;
    startViewTransition.mockClear();
    Object.assign(document, { startViewTransition });
  });

  afterEach(() => {
    MotionGlobalConfig.skipAnimations = true;
    Reflect.deleteProperty(document, 'startViewTransition');
    window.history.replaceState(null, '', '/');
  });

  it('is the browser’s, at once, between pages without a movement', () => {
    renderAt('/protocol/assets?asset=1');
    expect(screen.getByText('/protocol/assets?asset=1')).toBeInTheDocument();

    go('/protocol/codebook?type=2');
    expect(screen.getByText('/protocol/codebook?type=2')).toBeInTheDocument();
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it('changes when the movement asks for the next page', async () => {
    renderAt('/protocol');
    act(() => screen.getByRole('button', { name: 'Codebook' }).click());

    expect(window.location.pathname).toBe('/protocol/codebook');
    expect(screen.getByText('/protocol?')).toBeInTheDocument();
    expect(startViewTransition).toHaveBeenCalledOnce();
    // The card of the protocol moves, and not the card of a stage.
    expect(document.documentElement).toHaveAttribute(
      'data-page-morph',
      'opens-page',
    );

    const [drawNextPage] = startViewTransition.mock.calls[0]!;
    await act(drawNextPage);
    expect(screen.getByText('/protocol/codebook?')).toBeInTheDocument();
  });

  it.each([
    ['moves', 'at its title', '/protocol/stage/abc', 'opens-stage'],
    ['leaves', 'at a section', '/protocol/stage/abc#skip-logic', 'opens-page'],
  ])(
    '%s the card of a stage where the editor opens %s',
    (_does, _where, path, movement) => {
      renderAt('/protocol');
      go(path);
      expect(document.documentElement).toHaveAttribute(
        'data-page-morph',
        movement,
      );
    },
  );

  it('starts one movement for a navigation, however often it is marked in the history', () => {
    renderAt('/protocol');
    go('/protocol/codebook');
    act(() => {
      window.history.replaceState({ marked: true }, '', '/protocol/codebook');
    });
    expect(startViewTransition).toHaveBeenCalledOnce();
  });

  it('is drawn at once where the browser has moved the page itself', () => {
    renderAt('/protocol/codebook');
    act(() => {
      window.history.replaceState(null, '', '/protocol/codebook');
    });
    // Without the event that `pushState` sends, as for the browser's buttons.
    act(() => {
      History.prototype.replaceState.call(
        window.history,
        null,
        '',
        '/protocol',
      );
    });
    startViewTransition.mockClear();
    act(() => {
      window.dispatchEvent(
        Object.assign(new PopStateEvent('popstate'), {
          hasUAVisualTransition: true,
        }),
      );
    });
    expect(screen.getByText('/protocol?')).toBeInTheDocument();
    expect(startViewTransition).not.toHaveBeenCalled();
  });
});
