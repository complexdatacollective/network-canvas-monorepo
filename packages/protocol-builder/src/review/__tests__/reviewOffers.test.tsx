import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Popover, PopoverContent } from '@codaco/fresco-ui/Popover';
import { makeProtocol } from '@codaco/protocol-builder-core/testing/reviewFixtures';

import { createValue } from '../../host/createValue.ts';
import type {
  EditorAccess,
  ProtocolEditorHost,
} from '../../host/editorHost.ts';
import {
  createMemoryEditorHost,
  type MemoryEditorHostOptions,
} from '../../testing/memoryEditorHost.tsx';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import ReviewPopoverContent from '../ReviewPopoverContent.tsx';
import { createReviewSession, type ReviewSession } from '../reviewSession.ts';
import { useStartReviewWizard } from '../StartReviewWizard.tsx';
import {
  FEEDBACK,
  FINDINGS,
  hostedService,
  OWN_MODEL_SETTINGS,
  recordOf,
} from './reviewHost.ts';

const protocol = makeProtocol();

let session: ReviewSession | undefined;

afterEach(() => session?.dispose());

function AskForReview({ of }: Readonly<{ of: ReviewSession }>) {
  const openWizard = useStartReviewWizard(of);
  return (
    <button type="button" onClick={() => void openWizard()}>
      Ask for a review
    </button>
  );
}

const open = async (
  review: MemoryEditorHostOptions['review'],
  ui: (session: ReviewSession) => ReactNode,
  {
    edit,
    ...options
  }: Pick<MemoryEditorHostOptions, 'access' | 'numbersStages'> &
    Partial<Pick<ProtocolEditorHost, 'edit'>> = {},
) => {
  const memoryHost = createMemoryEditorHost({ protocol, review, ...options });
  const snapshot = createValue(memoryHost.protocol.getSnapshot());
  const host = {
    ...memoryHost,
    protocol: snapshot.readable,
    ...(edit && { edit }),
  };
  const opened = createReviewSession(host, { locale: () => 'en' });
  session = opened;
  await waitFor(() => expect(opened.getSnapshot().recordRead).toBe(true));
  renderWithEditorHost(ui(opened), { host });
  await act(async () => {});
  return {
    setAccess: (access: EditorAccess) =>
      act(() => snapshot.set({ ...snapshot.readable.getSnapshot(), access })),
  };
};

const openPanel = (
  review: MemoryEditorHostOptions['review'],
  options?: Parameters<typeof open>[2],
) =>
  open(
    review,
    (opened) => (
      <Popover open>
        <PopoverContent>
          <ReviewPopoverContent
            session={opened}
            onClose={() => undefined}
            onRequestReview={() => undefined}
            onRetryReview={() => undefined}
            onUseOwnModel={() => undefined}
            announce={() => undefined}
          />
        </PopoverContent>
      </Popover>
    ),
    options,
  );

const openDialog = async (
  review: MemoryEditorHostOptions['review'],
  options?: Parameters<typeof open>[2],
) => {
  await open(review, (opened) => <AskForReview of={opened} />, options);
  await userEvent.click(
    screen.getByRole('button', { name: 'Ask for a review' }),
  );
  const dialog = within(await screen.findByRole('dialog'));
  await dialog.findByRole('table');
  return dialog;
};

const toLastStep = async (dialog: ReturnType<typeof within>) => {
  for (const heading of [
    'Describe your study',
    'Who takes part, and how?',
    'What are your research questions?',
    /own model|Choose/,
  ]) {
    await userEvent.click(dialog.getByRole('button', { name: 'Continue' }));
    await dialog.findByRole('heading', { name: heading });
  }
};

const ownModel = {
  writer: 'own',
  ownModel: OWN_MODEL_SETTINGS,
} as const;

describe('what a host without its own service offers', () => {
  // A browser can remember a provider from an app that has the service.
  const hostedWriter = {
    writer: 'anthropic',
    ownModel: OWN_MODEL_SETTINGS,
  } as const;

  it('is only the researcher’s own model, and no limit of a service', async () => {
    const dialog = await openDialog({ settings: hostedWriter });
    await toLastStep(dialog);
    expect(
      dialog.getByRole('textbox', { name: 'Endpoint address' }),
    ).toHaveValue(OWN_MODEL_SETTINGS.address);
    expect(dialog.queryAllByRole('option')).toEqual([]);
    expect(dialog.queryByText(/reviews? left/i)).toBeNull();
  });

  it('is not the limit that is shown when the host has a service', async () => {
    const dialog = await openDialog({
      hosted: hostedService().service,
      settings: hostedWriter,
    });
    await toLastStep(dialog);
    expect(dialog.getByText(/reviews? left/i)).toBeInTheDocument();
  });

  it('is every provider beside it when the host has a service', async () => {
    const dialog = await openDialog({
      hosted: hostedService().service,
      settings: ownModel,
    });
    await toLastStep(dialog);
    expect(dialog.getAllByRole('option')).toHaveLength(3);
  });
});

describe('study details that could not be saved', () => {
  it('stay in the dialog, and are not saved later when the person goes back', async () => {
    const withdraw = vi.fn();
    const dialog = await openDialog(
      { hosted: hostedService().service, settings: ownModel },
      {
        edit: () =>
          Promise.resolve({ status: 'failed', retryable: true, withdraw }),
      },
    );
    await toLastStep(dialog);
    await userEvent.click(dialog.getByRole('button', { name: 'Start review' }));
    expect(await dialog.findByText(/Nothing was saved/)).toBeInTheDocument();
    expect(withdraw).not.toHaveBeenCalled();

    await userEvent.click(dialog.getByRole('button', { name: 'Back' }));
    await dialog.findByRole('heading', {
      name: 'What are your research questions?',
    });
    expect(withdraw).toHaveBeenCalledOnce();
  });
});

describe('what a host without feedback leaves out', () => {
  const record = recordOf(protocol, FINDINGS);
  const cases = [
    ['no', undefined, 0],
    ['a', FEEDBACK, 1],
  ] as const;

  it.each(cases)(
    'shows %s comment and rating control with feedback %o',
    async (_name, feedback, count) => {
      await openPanel({ settings: ownModel, record, feedback });
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(
        screen.queryAllByRole('button', { name: /feedback/i }),
      ).toHaveLength(count);
      await userEvent.click(
        screen.getByRole('button', { name: /does not say whom to name/ }),
      );
      await screen.findByRole('button', { name: 'Fix for me' });
      expect(screen.queryAllByText('Was this useful?')).toHaveLength(count);
    },
  );

  it.each(cases)(
    'shows %s sharing control with feedback %o',
    async (_name, feedback, count) => {
      const dialog = await openDialog({
        hosted: hostedService().service,
        settings: { writer: 'anthropic', ownModel: null },
        feedback,
      });
      expect(dialog.queryAllByRole('checkbox')).toHaveLength(count);
    },
  );
});

describe('the name of the stage that a problem is in', () => {
  const record = recordOf(protocol, FINDINGS);

  it('has a number, unless the host shows none', async () => {
    await openPanel({ settings: ownModel, record });
    expect(screen.getAllByText(/Stage \d · /)).toHaveLength(2);
  });

  it('is used alone where the host shows no numbers', async () => {
    await openPanel({ settings: ownModel, record }, { numbersStages: false });
    const [first] = protocol.stages;
    expect(
      screen.getByText(new RegExp(`${first?.label}$`)),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Stage \d/)).toBeNull();
  });
});

describe('a problem that a person who only reads opens', () => {
  const reason =
    'You are editing this protocol in another tab, so you can read it here but not change it.';

  it('has choices that say why they do nothing', async () => {
    await openPanel(
      { settings: ownModel, record: recordOf(protocol, FINDINGS) },
      { access: { state: 'readOnly', reason: { kind: 'ownOtherTab' } } },
    );
    await userEvent.click(
      screen.getByRole('button', { name: /does not say whom to name/ }),
    );
    for (const name of ['Fix for me', 'Fix it myself', 'Dismiss']) {
      const choice = await screen.findByRole('button', { name });
      expect(choice).toHaveAttribute('aria-disabled', 'true');
      expect(choice).toHaveAccessibleDescription(reason);
      await userEvent.click(choice);
    }
    expect(screen.getAllByText(reason)).toHaveLength(1);
    expect(session?.getSnapshot().findings.map(({ status }) => status)).toEqual(
      ['undecided', 'undecided'],
    );
  });

  it('keeps what was typed when only reading begins during an edit', async () => {
    const { setAccess } = await openPanel({
      settings: ownModel,
      record: recordOf(protocol, FINDINGS),
    });
    await userEvent.click(
      screen.getByRole('button', { name: /does not say whom to name/ }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const field = screen.getByRole('textbox');
    await userEvent.clear(field);
    await userEvent.type(field, 'People I trust');

    setAccess({ state: 'readOnly', reason: { kind: 'ownOtherTab' } });

    expect(screen.getByRole('textbox')).toHaveValue('People I trust');
    await userEvent.click(
      screen.getByRole('button', { name: 'Use suggestion' }),
    );
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });
});
