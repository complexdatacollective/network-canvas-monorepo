import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import StartPanel from '../StartPanel';

const callbacks = {
  onCreate: vi.fn(),
  onOpenFile: vi.fn(),
  onOpenSample: vi.fn(),
  onOpenDevProtocol: vi.fn(),
};

const titles = () =>
  screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);

describe('<StartPanel />', () => {
  beforeEach(() => {
    for (const callback of Object.values(callbacks)) callback.mockReset();
  });

  it('introduces Architect on a first visit', () => {
    render(<StartPanel returning={false} {...callbacks} />);
    expect(titles()).toEqual(['Design your network interview']);
    expect(
      screen.getByText('Start with a template or a blank protocol.'),
    ).toBeInTheDocument();
  });

  it('welcomes a returning researcher, and changes its wording in place', async () => {
    const { rerender } = render(<StartPanel returning {...callbacks} />);
    expect(titles()).toEqual(['Welcome back']);
    const heading = screen.getByRole('heading', { level: 1 });

    rerender(<StartPanel returning={false} {...callbacks} />);
    // The new wording is the heading's name at once, while the old one leaves.
    expect(heading).toHaveAccessibleName('Design your network interview');
    await waitFor(() =>
      expect(titles()).toEqual(['Design your network interview']),
    );
    // The same element, because the focus may be on it.
    expect(screen.getByRole('heading', { level: 1 })).toBe(heading);
    expect(
      screen.queryByText('Open one of your protocols, or start a new one.'),
    ).not.toBeInTheDocument();
  });

  it('creates, opens a file and opens the Sample Protocol', () => {
    render(<StartPanel returning={false} {...callbacks} />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Create a blank protocol' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Open a protocol file' }),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Sample Protocol/ }));
    expect(callbacks.onCreate).toHaveBeenCalledOnce();
    expect(callbacks.onOpenFile).toHaveBeenCalledOnce();
    expect(callbacks.onOpenSample).toHaveBeenCalledOnce();
    expect(callbacks.onOpenDevProtocol).not.toHaveBeenCalled();
  });

  it('links to the Protocol Gallery', () => {
    render(<StartPanel returning={false} {...callbacks} />);
    expect(
      screen.getByRole('link', { name: 'Protocol Gallery' }),
    ).toHaveAttribute('href', 'https://protocolgallery.networkcanvas.com/');
  });
});
