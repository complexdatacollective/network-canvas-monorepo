import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { expect, fn, screen, userEvent, waitFor } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import DashboardMain from '~/app/dashboard/_components/DashboardMain';
import { storyParameters } from '~/app/dashboard/protocols/_components/testing/storyParameters';
import { ExportProgressProvider } from '~/components/ExportProgressProvider';
import { encodeExportEvent } from '~/lib/export/streamProtocol';

import { ExportInterviewsDialog } from './ExportInterviewsDialog';

const interviewIds = ['one', 'two', 'three'];

/** The server answers that the interviews are test interviews, or failed. */
const answerExport =
  (ids: Readonly<{ excluded?: string[]; failed?: string[] }>) => () => {
    localStorage.removeItem('exportOptions');
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) =>
      input === '/api/export-interviews/batch'
        ? Promise.resolve(
            new Response(
              new TextDecoder().decode(
                encodeExportEvent({
                  type: 'complete',
                  excludedInterviewIds: ids.excluded,
                  failedSessionIds: ids.failed,
                }),
              ),
            ),
          )
        : fetch(input, init);
    return () => {
      window.fetch = fetch;
      localStorage.removeItem('exportOptions');
    };
  };

const meta = {
  title: 'Dashboard/InterviewsTable/Export',
  component: ExportInterviewsDialog,
  args: { open: true, handleCancel: fn(), interviewIds },
  render: function Example(args) {
    const [open, setOpen] = useState(true);
    return (
      <ExportProgressProvider>
        <DashboardMain>
          <Button onClick={() => setOpen(true)}>Export</Button>
        </DashboardMain>
        <ExportInterviewsDialog
          {...args}
          open={open}
          handleCancel={() => setOpen(false)}
        />
      </ExportProgressProvider>
    );
  },
  parameters: storyParameters,
  globals: { viewport: { value: 'wide' } },
  beforeEach: answerExport({ excluded: interviewIds }),
} satisfies Meta<typeof ExportInterviewsDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Test interviews are left out, and protocol files are not included. */
export const Options: Story = {
  play: async () => {
    const leaveOut = await screen.findByRole('switch', {
      name: 'Leave out test interviews',
    });
    await waitFor(() => expect(leaveOut).toBeVisible());
    await expect(leaveOut).toBeChecked();
    await expect(
      screen.getByRole('switch', { name: 'Include protocol files' }),
    ).not.toBeChecked();
    await expect(
      screen.getByText(/contain the values of any API keys/),
    ).toBeInTheDocument();
  },
};

const start = async () => {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Start export process' }),
  );
};

/** Every selected interview is a test interview, so there is no file. */
export const OnlyTestInterviews: Story = {
  play: async () => {
    await start();
    await expect(await screen.findByText('Nothing was exported')).toBeVisible();
    await expect(screen.queryByText('Export complete')).toBeNull();
  },
};

/** No interview could be exported, so there is no file. */
export const NoInterviewExported: Story = {
  beforeEach: answerExport({ excluded: ['one'], failed: ['two', 'three'] }),
  play: async () => {
    await start();
    await expect(await screen.findByText('Export failed')).toBeVisible();
    await expect(
      screen.getByText(/2 interviews could not be exported/),
    ).toBeVisible();
  },
};
