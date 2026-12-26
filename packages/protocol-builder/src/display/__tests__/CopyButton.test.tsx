import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CopyButton from '../CopyButton.tsx';

afterEach(() => vi.restoreAllMocks());

describe('CopyButton', () => {
  it('copies the value and says so', async () => {
    const user = userEvent.setup();
    const onCopyError = vi.fn();
    render(
      <CopyButton label="Copy error" value="E1" onCopyError={onCopyError} />,
    );

    await user.click(screen.getByRole('button', { name: 'Copy error' }));

    expect(
      await screen.findByRole('button', { name: 'Copied!' }),
    ).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('E1');
    expect(onCopyError).not.toHaveBeenCalled();
  });

  it('says that it could not copy, and tells the host why', async () => {
    const user = userEvent.setup();
    const refusal = new Error('Denied');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(refusal);
    const onCopyError = vi.fn();
    render(
      <CopyButton label="Copy error" value="E1" onCopyError={onCopyError} />,
    );

    await user.click(screen.getByRole('button', { name: 'Copy error' }));

    expect(
      await screen.findByRole('button', { name: 'Could not copy' }),
    ).toBeInTheDocument();
    expect(onCopyError).toHaveBeenCalledExactlyOnceWith(refusal);
  });
});
