import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ShowInFresco from '~/app/dashboard/protocols/_components/testing/ShowInFresco';

import { ExportInterviewsDialog } from '../ExportInterviewsDialog';

const { startExport } = vi.hoisted(() => ({ startExport: vi.fn() }));
vi.mock('~/components/ExportProgressProvider', () => ({
  useExportProgress: () => ({ startExport }),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));

const show = () =>
  render(
    <ShowInFresco>
      <ExportInterviewsDialog
        open
        handleCancel={vi.fn()}
        interviewIds={['interview-1']}
      />
    </ShowInFresco>,
  );
const choice = (name: string) => screen.getByRole('switch', { name });
const start = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Start export process' }));

beforeEach(() => {
  localStorage.clear();
  startExport.mockReset();
});

describe('the options of an export', () => {
  it('leaves out test interviews and has no protocol files until a person asks', () => {
    show();
    start();
    expect(startExport).toHaveBeenCalledWith(
      ['interview-1'],
      expect.objectContaining({
        excludeTestInterviews: true,
        includeProtocolFiles: false,
      }),
    );
  });

  it('can include test interviews and the file of each version', () => {
    show();
    fireEvent.click(choice('Leave out test interviews'));
    fireEvent.click(choice('Include protocol files'));
    start();
    expect(startExport).toHaveBeenCalledWith(
      ['interview-1'],
      expect.objectContaining({
        excludeTestInterviews: false,
        includeProtocolFiles: true,
      }),
    );
  });

  it('says that protocol files contain the values of API keys', () => {
    show();
    expect(
      screen.getByText(/protocol files contain the values of any API keys/i),
    ).toBeVisible();
  });

  it('keeps the choices for the next export', () => {
    const { unmount } = show();
    fireEvent.click(choice('Include protocol files'));
    unmount();
    show();
    expect(choice('Include protocol files')).toBeChecked();
  });

  it('reads the options that were saved before these choices existed', () => {
    localStorage.setItem(
      'exportOptions',
      JSON.stringify({
        exportCSV: false,
        exportGraphML: true,
        globalOptions: {
          useScreenLayoutCoordinates: true,
          screenLayoutHeight: 1080,
          screenLayoutWidth: 1920,
        },
      }),
    );
    show();
    expect(choice('Export CSV Files')).not.toBeChecked();
    expect(choice('Leave out test interviews')).toBeChecked();
  });
});
