import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Router, useLocation, useSearch } from 'wouter';

import { pageLocation } from '../pageLocation';
import { morphPage } from '../pageMorph';

vi.mock('../pageMorph', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../pageMorph')>()),
  morphPage: vi.fn(),
}));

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
  beforeEach(() => {
    vi.mocked(morphPage).mockReset();
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('is the browser’s, at once, between pages without a movement', () => {
    renderAt('/protocol/assets?asset=1');
    expect(screen.getByText('/protocol/assets?asset=1')).toBeInTheDocument();

    go('/protocol/codebook?type=2');
    expect(screen.getByText('/protocol/codebook?type=2')).toBeInTheDocument();
    expect(morphPage).not.toHaveBeenCalled();
  });

  it('changes when the movement asks for the next page', () => {
    renderAt('/protocol');
    act(() => screen.getByRole('button', { name: 'Codebook' }).click());

    expect(window.location.pathname).toBe('/protocol/codebook');
    expect(screen.getByText('/protocol?')).toBeInTheDocument();
    expect(morphPage).toHaveBeenCalledOnce();
    const [morph, opensPage, update] = vi.mocked(morphPage).mock.calls[0]!;
    expect(morph).toEqual({ stageId: null });
    expect(opensPage).toBe(true);

    act(update);
    expect(screen.getByText('/protocol/codebook?')).toBeInTheDocument();
  });

  it('starts one movement for a navigation, however often it is marked in the history', () => {
    renderAt('/protocol');
    go('/protocol/codebook');
    act(() => {
      window.history.replaceState({ marked: true }, '', '/protocol/codebook');
    });
    expect(morphPage).toHaveBeenCalledOnce();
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
    vi.mocked(morphPage).mockReset();
    act(() => {
      window.dispatchEvent(
        Object.assign(new PopStateEvent('popstate'), {
          hasUAVisualTransition: true,
        }),
      );
    });
    expect(screen.getByText('/protocol?')).toBeInTheDocument();
    expect(morphPage).not.toHaveBeenCalled();
  });
});
