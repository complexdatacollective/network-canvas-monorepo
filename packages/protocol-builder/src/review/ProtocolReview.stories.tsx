import type { Meta, StoryObj } from '@storybook/react-vite';
import { Redacted } from 'effect';
import { useRef, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { makeProtocol } from '@codaco/protocol-builder-core/testing/reviewFixtures';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import {
  createMemoryEditorHost,
  type MemoryEditorHostOptions,
} from '../testing/memoryEditorHost.tsx';
import {
  FEEDBACK,
  FINDINGS,
  hostedService,
  recordOf,
} from './__tests__/reviewHost.ts';
import ReviewPopoverContent from './ReviewPopoverContent.tsx';
import { createReviewSession, type ReviewSession } from './reviewSession.ts';
import { useStartReviewWizard } from './StartReviewWizard.tsx';
import { useReviewSessionState } from './useReviewSessionState.ts';

const protocol = makeProtocol();
const { service } = hostedService();
const neverAnswers = {
  ...service,
  request: () => new Promise<never>(() => undefined),
};
const unavailable = {
  ...service,
  request: () =>
    Promise.resolve({
      kind: 'error' as const,
      code: 'service_unavailable' as const,
      retryAt: null,
    }),
};

/** The button of a toolbar, and the panel and the dialog that it opens. */
function ReviewControl({ session }: Readonly<{ session: ReviewSession }>) {
  const [open, setOpen] = useState(false);
  const { recordRead } = useReviewSessionState(session);
  const trigger = useRef<HTMLButtonElement>(null);
  const openWizard = useStartReviewWizard(session);
  const request = async (options?: { preferOwnModel?: boolean }) => {
    setOpen(false);
    if (!(await openWizard(() => trigger.current, options))) return;
    setOpen(true);
    await session.start();
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button ref={trigger} disabled={!recordRead}>
            Review protocol
          </Button>
        }
      />
      <PopoverContent side="top" className="p-0">
        <ReviewPopoverContent
          session={session}
          onClose={() => setOpen(false)}
          onRequestReview={() => void request()}
          onRetryReview={() => void session.start()}
          onUseOwnModel={() => void request({ preferOwnModel: true })}
          announce={() => undefined}
        />
      </PopoverContent>
    </Popover>
  );
}

function ReviewedProtocol(props: Partial<MemoryEditorHostOptions>) {
  const [{ host, session }] = useState(() => {
    const memoryHost = createMemoryEditorHost({ protocol, ...props });
    return {
      host: memoryHost,
      session: createReviewSession(memoryHost, { locale: () => 'en' }),
    };
  });
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <main className="bg-background flex h-dvh items-end justify-center p-6">
          <ReviewControl session={session} />
        </main>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Review/Protocol review',
  component: ReviewedProtocol,
  parameters: {
    docs: {
      description: {
        component:
          'The panel that shows an automated review of the protocol, and the dialog that asks for one. What it offers depends on the host: without a service of its own, only the researcher’s own model can write a review, and without a feedback service nothing can be rated, commented on or shared.',
      },
    },
  },
} satisfies Meta<typeof ReviewedProtocol>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPanel = async (canvasElement: HTMLElement) => {
  const page = within(canvasElement.ownerDocument.body);
  await awaitPassiveEffects();
  const button = page.getByRole('button', { name: 'Review protocol' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
  await page.findByRole('heading', { name: 'Protocol review' });
  return page;
};

/**
 * The dialog that asks for a review, named by its first step. The panel is a
 * dialog too, and is still closing when this one opens.
 */
const reviewDialog = async (page: ReturnType<typeof within>) =>
  within(
    await page.findByRole('dialog', { name: 'Before you use this feature' }),
  );

const openFirstProblem = async (canvasElement: HTMLElement) => {
  const page = await openPanel(canvasElement);
  await userEvent.click(
    page.getByRole('button', { name: /does not say whom to name/ }),
  );
  await page.findByRole('button', { name: 'Fix for me' });
  return page;
};

const ownModelOnly = {
  settings: { writer: 'own', ownModel: null },
} satisfies MemoryEditorHostOptions['review'];

/** With no review yet, Escape closes the panel and focus returns to the button. */
export const NotReviewed: Story = {
  args: { review: ownModelOnly },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    await expect(page.getByText('Not reviewed yet')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        page.getByRole('button', { name: 'Review protocol' }),
      ).toHaveFocus(),
    );
    await userEvent.keyboard('{Enter}');
    await page.findByText('Not reviewed yet');
  },
};

/** A host with no service of its own offers only the researcher's own model. */
export const DialogForOwnModel: Story = {
  args: { review: ownModelOnly },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Start review' }));
    const dialog = await reviewDialog(page);
    const next = async (heading: string) => {
      await userEvent.click(dialog.getByRole('button', { name: 'Continue' }));
      await dialog.findByRole('heading', { name: heading });
    };
    await dialog.findByRole('heading', { name: 'Before you use this feature' });
    await expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument();
    await next('Describe your study');
    await next('Who takes part, and how?');
    await next('What are your research questions?');
    await next('Your own model');
    await expect(
      dialog.getByRole('textbox', { name: 'Endpoint address' }),
    ).toBeVisible();
    await expect(dialog.queryByRole('option')).not.toBeInTheDocument();
  },
};

/** What the dialog says first when the host has a service and takes feedback. */
export const DialogForService: Story = {
  args: {
    review: {
      hosted: service,
      feedback: FEEDBACK,
      settings: { writer: 'anthropic', ownModel: null },
    },
  },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Start review' }));
    const dialog = await reviewDialog(page);
    await expect(await dialog.findByRole('checkbox')).toBeChecked();
  },
};

const startWithService = async (canvasElement: HTMLElement) => {
  const page = await openPanel(canvasElement);
  await userEvent.click(page.getByRole('button', { name: 'Start review' }));
  const dialog = await reviewDialog(page);
  for (let step = 0; step < 4; step += 1) {
    await userEvent.click(
      await dialog.findByRole('button', { name: 'Continue' }),
    );
    await awaitPassiveEffects();
  }
  await userEvent.click(
    await dialog.findByRole('button', { name: 'Start review' }),
  );
  return page;
};

export const Running: Story = {
  args: {
    review: {
      hosted: neverAnswers,
      settings: { writer: 'anthropic', ownModel: null },
    },
  },
  play: async ({ canvasElement }) => {
    const page = await startWithService(canvasElement);
    await expect(
      await page.findByRole('progressbar', { name: 'Review progress' }),
    ).toBeVisible();
  },
};

export const Failed: Story = {
  args: {
    review: {
      hosted: unavailable,
      settings: { writer: 'anthropic', ownModel: null },
    },
  },
  play: async ({ canvasElement }) => {
    const page = await startWithService(canvasElement);
    await expect(
      await page.findByRole('button', { name: 'Try again' }),
    ).toBeVisible();
  },
};

/** The problems, in a host that takes no feedback. */
export const Results: Story = {
  args: {
    review: { ...ownModelOnly, record: recordOf(protocol, FINDINGS) },
  },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    const list = page.getByRole('list', { name: 'Problems found' });
    await expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await expect(
      page.queryByRole('button', { name: /feedback/i }),
    ).not.toBeInTheDocument();
  },
};

/** The problems, in a host that takes feedback. */
export const ResultsWithFeedback: Story = {
  args: {
    review: {
      ...ownModelOnly,
      feedback: FEEDBACK,
      record: recordOf(protocol, FINDINGS),
    },
  },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    await expect(page.getByRole('button', { name: /feedback/i })).toBeVisible();
  },
};

/** A problem that is fixed says so, and its fix can be undone. */
export const Problem: Story = {
  args: {
    review: { ...ownModelOnly, record: recordOf(protocol, FINDINGS) },
  },
  play: async ({ canvasElement }) => {
    const page = await openFirstProblem(canvasElement);
    await expect(page.queryByText('Was this useful?')).not.toBeInTheDocument();
    const fix = page.getByRole('button', { name: 'Fix for me' });
    await waitFor(() => expect(fix).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(fix);
    await expect(
      await page.findByRole('button', { name: 'Undo' }),
    ).toBeVisible();
  },
};

export const ProblemWithRating: Story = {
  args: {
    review: {
      ...ownModelOnly,
      feedback: FEEDBACK,
      record: recordOf(protocol, FINDINGS),
    },
  },
  play: async ({ canvasElement }) => {
    const page = await openFirstProblem(canvasElement);
    await expect(page.getByText('Was this useful?')).toBeVisible();
  },
};

/** The choices about a problem are unavailable to a reader, who sees why. */
export const ProblemReadOnly: Story = {
  args: {
    access: {
      state: 'readOnly',
      reason: { kind: 'person', displayName: Redacted.make('Ana Ruiz Ortega') },
    },
    review: { ...ownModelOnly, record: recordOf(protocol, FINDINGS) },
  },
  play: async ({ canvasElement }) => {
    const page = await openFirstProblem(canvasElement);
    const reason =
      'Ana Ruiz Ortega is editing this protocol, so you can read it but not change it.';
    await expect(page.getByText(reason)).toBeVisible();
    for (const name of ['Dismiss', 'Fix it myself', 'Fix for me']) {
      const choice = page.getByRole('button', { name });
      await expect(choice).toHaveAttribute('aria-disabled', 'true');
      await expect(choice).toHaveAccessibleDescription(reason);
    }
  },
};

/** A researcher who may only read the protocol is told why nothing changes. */
export const ReadOnly: Story = {
  args: {
    access: { state: 'readOnly', reason: { kind: 'ownOtherTab' } },
    review: { ...ownModelOnly, record: recordOf(protocol, FINDINGS) },
  },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Dismiss review' }));
    await expect(
      await page.findByText(/open for editing in another tab/),
    ).toBeVisible();
  },
};

/** The choices about a problem say why they do nothing. */
/** An app that shows no numbers on its stages uses only their names. */
export const WithoutStageNumbers: Story = {
  args: {
    numbersStages: false,
    review: { ...ownModelOnly, record: recordOf(protocol, FINDINGS) },
  },
  play: async ({ canvasElement }) => {
    const page = await openPanel(canvasElement);
    await expect(page.queryByText(/Stage \d/)).toBeNull();
  },
};
