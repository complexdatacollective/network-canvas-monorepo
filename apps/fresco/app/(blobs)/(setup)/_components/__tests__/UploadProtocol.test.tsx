import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';

import UploadProtocol from '../OnboardSteps/UploadProtocol';

const { importProtocols } = vi.hoisted(() => ({ importProtocols: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/hooks/useProtocolImport', () => ({
  useProtocolImport: () => ({ importProtocols, isAsking: false }),
}));

const onUrlUpdate = vi.fn();
const show = () =>
  render(
    <NuqsTestingAdapter searchParams="?step=3" onUrlUpdate={onUrlUpdate}>
      <ShowInFresco>
        <UploadProtocol storageReady />
      </ShowInFresco>
    </NuqsTestingAdapter>,
  );

beforeEach(() => vi.clearAllMocks());

describe('the setup step that uploads protocols', () => {
  it('offers only files and the next step', () => {
    show();
    expect(
      screen.getAllByRole('button').map(({ textContent }) => textContent),
    ).toEqual(['Browse files', 'Continue']);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('can be skipped', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() =>
      expect(onUrlUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ queryString: '?step=4' }),
      ),
    );
    expect(importProtocols).not.toHaveBeenCalled();
  });

  it('imports the files that are chosen', async () => {
    const { container } = show();
    const input = container.querySelector('input[type="file"]');
    if (!input) throw new Error('There is no field for files');
    const file = new File(['protocol'], 'Friends.netcanvas');
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() =>
      expect(importProtocols).toHaveBeenCalledExactlyOnceWith([file]),
    );
  });
});
