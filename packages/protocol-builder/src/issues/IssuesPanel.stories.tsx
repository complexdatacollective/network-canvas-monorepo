import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useState } from 'react';
import { expect, userEvent, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import Surface from '@codaco/fresco-ui/layout/Surface';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import {
  PROTOCOL_WITH_ISSUES,
  PROTOCOL_WITHOUT_ISSUES,
} from '../testing/issueProtocols.ts';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import IssuesPanel from './IssuesPanel.tsx';
import type { StageIssues } from './useStageIssues.tsx';

type PopupProps = Readonly<{ protocol: CurrentProtocol; isLow?: boolean }> &
  ComponentProps<typeof IssuesPanel>;

/** The column with no padding that an app's popup gives the panel. */
function Popup({ protocol, isLow = false, ...props }: PopupProps) {
  const [host] = useState(() => createMemoryEditorHost({ protocol }));
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <div className="p-4">
          <Surface
            noContainer
            spacing="none"
            className={`flex max-w-2xl flex-col ${isLow ? 'max-h-60' : ''}`}
          >
            <IssuesPanel {...props} />
          </Surface>
        </div>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const STAGE: StageIssues = {
  rows: [
    {
      id: 'title',
      place: 'Title',
      issue: 'This field is required.',
      anchorId: 'title-label',
      goTo: () => undefined,
    },
    {
      id: 'form',
      place: 'Form',
      issue: 'This wording refers to an attribute that no longer exists.',
      goTo: () => undefined,
    },
    {
      id: 'stage',
      place: undefined,
      issue: 'A setting that this editor does not show has no value.',
    },
  ],
  elsewhere: [
    {
      id: 'elsewhere',
      place: 'Stage 12: How often do you see each of these people?',
      issue: 'A Categorical Bin can show at most 10 bins.',
    },
  ],
};

const meta = {
  title: 'Issues/IssuesPanel',
  component: Popup,
  parameters: {
    docs: {
      description: {
        component:
          'The content of the Issues popup: the problems in the open stage, the problems that its unsaved changes cause in other parts of the protocol, and the notes about the whole protocol.',
      },
    },
  },
} satisfies Meta<typeof Popup>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Outside the stage editor, only the notes about the protocol are listed. */
export const ProtocolNotes: Story = {
  args: { protocol: PROTOCOL_WITH_ISSUES },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('5 issues')).toBeVisible();
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Dismiss the note about missing translations',
      }),
    );
    await expect(await canvas.findByText('4 issues')).toBeVisible();
    await expect(
      canvas.queryByText('Not everything is translated yet'),
    ).toBeNull();
  },
};

/** A row leads to its field or section where the page has one. */
export const StageProblems: Story = {
  args: { protocol: PROTOCOL_WITHOUT_ISSUES, stage: STAGE },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('4 issues')).toBeVisible();
    await expect(canvas.getByRole('link', { name: /^Title/ })).toBeVisible();
    await expect(canvas.getByRole('button', { name: /^Form/ })).toBeVisible();
    await expect(
      canvas.getByRole('list', {
        name: 'Problems that your changes cause in other parts of the protocol',
      }),
    ).toHaveTextContent('A Categorical Bin can show at most 10 bins.');
  },
};

/** The stage's problems come first, and the notes have their own heading. */
export const StageProblemsAndProtocolNotes: Story = {
  args: { protocol: PROTOCOL_WITH_ISSUES, stage: STAGE },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('9 issues')).toBeVisible();
    await expect(
      canvas.getByText('Notes about the whole protocol'),
    ).toBeInTheDocument();
  },
};

/** In a low window all of the lists scroll together, under one count. */
export const LowWindow: Story = {
  args: { protocol: PROTOCOL_WITH_ISSUES, stage: STAGE, isLow: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole('list', {
      name: 'Problems that your changes cause in other parts of the protocol',
    });
    const scroller = list.parentElement;
    if (scroller === null) throw new Error('The list is not in the panel');
    await expect(scroller.scrollHeight).toBeGreaterThan(scroller.clientHeight);
    for (const child of Array.from(scroller.children)) {
      if (child instanceof HTMLHRElement) continue;
      await expect(child.scrollHeight).toBe(child.clientHeight);
    }
    await expect(canvas.getByText('9 issues')).toBeVisible();
  },
};
