import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, useSyncExternalStore } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import SubmitButton from '@codaco/fresco-ui/form/SubmitButton';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import { ResourceClientProvider } from '../resources/client.tsx';
import BuilderSection from '../sections/BuilderSection.tsx';
import InterviewerGuidanceSection from '../sections/interviewer-guidance/InterviewerGuidanceSection.tsx';
import type {
  StageEditorActionContext,
  StageHistoryStore,
} from '../stage-editor-contract.ts';
import { StageEditSession } from '../stageEdit.tsx';
import { createInMemoryHost } from '../testing/host/createInMemoryHost.ts';
import HostStageTitle from '../testing/HostStageTitle.tsx';
import { SeedProtocolCache } from '../testing/seedProtocolCache.tsx';
import { REQUIRED } from './requiredField.ts';
import StageEditorShell from './StageEditorShell.tsx';

const STAGE_ID = 'welcome-screen';
const STAGE_SECTION = sectionId({ kind: 'stage', stageId: STAGE_ID });

/** The other tab, so a spectator's editor can name who has the stage. */
const COLLABORATOR = {
  sessionId: 'collaborator-tab',
  userId: 'collaborator',
  displayName: 'Robin',
};

const CONFIGURED: SectionDoc = {
  label: 'Welcome',
  title: 'Welcome to the study',
  items: [],
  interviewScript: 'Read the welcome text aloud before continuing.',
};

/** Slots are called as functions, so each is declared once at module scope. */
const renderHostTitle = () => <HostStageTitle />;

const renderSubmitButton = ({
  formId,
  readOnly: locked,
}: {
  formId: string;
  readOnly: boolean;
}) => (
  <div className="flex justify-end">
    <SubmitButton form={formId} disabled={locked}>
      Finished editing
    </SubmitButton>
  </div>
);

function HistoryButtons({ history }: Readonly<{ history: StageHistoryStore }>) {
  const { canUndo, canRedo } = useSyncExternalStore(
    history.subscribe,
    history.getSnapshot,
  );
  return (
    <div className="flex justify-end gap-2">
      <Button aria-disabled={!canUndo} onClick={() => history.undo()}>
        Undo
      </Button>
      <Button aria-disabled={!canRedo} onClick={() => history.redo()}>
        Redo
      </Button>
    </div>
  );
}

const renderWithHistory = (context: StageEditorActionContext) => (
  <>
    <HistoryButtons history={context.history} />
    {renderSubmitButton(context)}
  </>
);

/**
 * A host with no Redux, no router and no store of its own: it serves the
 * protocol over the package's own contract, renders the editor, and puts its
 * own button in the action slot.
 */
function StageEditorHost({
  readOnly,
  fields,
  history = false,
}: {
  readOnly: boolean;
  fields: SectionDoc;
  /** Draws Undo and Redo in the action slot, as a host may. */
  history?: boolean;
}) {
  const [host] = useState(() => {
    const built = createInMemoryHost({
      sections: {
        [sectionId({ kind: 'settings' })]: {
          name: 'Protocol builder proof host',
          schemaVersion: 9,
          localization: { defaultLocale: 'en-US', locales: ['en-US'] },
        },
        [sectionId({ kind: 'stageOrder' })]: { stages: [STAGE_ID] },
        [sectionId({ kind: 'assets' })]: {},
        [STAGE_SECTION]: { id: STAGE_ID, type: 'Information', ...fields },
      },
    });
    if (readOnly) built.store.acquire(STAGE_SECTION, COLLABORATOR);
    return built;
  });

  return (
    <DialogProvider>
      <ProtocolBuilder adapter={host.adapter} protocolId={host.protocolId}>
        <SeedProtocolCache store={host.store}>
          <ResourceClientProvider>
            <StageEditSession target={{ sectionId: STAGE_SECTION }}>
              <main className="mx-auto max-w-6xl p-6">
                <StageEditorShell
                  // The header slot: above the form element and inside the
                  // form's provider, which is what a title needs.
                  header={renderHostTitle}
                  actions={history ? renderWithHistory : renderSubmitButton}
                >
                  <BuilderSection
                    sectionKey="page-content"
                    title="Page content"
                    description="What this screen shows the participant."
                  >
                    <Field
                      name="title"
                      label="Page heading"
                      component={InputField}
                      required={REQUIRED}
                    />
                  </BuilderSection>
                  <InterviewerGuidanceSection />
                </StageEditorShell>
              </main>
            </StageEditSession>
          </ResourceClientProvider>
        </SeedProtocolCache>
      </ProtocolBuilder>
    </DialogProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Stage editor shell',
  component: StageEditorHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The one form every stage editor is built inside. It owns the form store, the register of which sections are mounted and how each one stands, and the submit that hands the whole section back; the host supplies only the action chrome and reads the form id from the slot. It draws one column and no list of the sections: the slot is handed a store of them — each with its title, its state, and anything the protocol refused that no field is already showing — for a host to draw wherever its own page has room.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorHost>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Editing: Story = {
  args: {
    readOnly: false,
    fields: { label: 'Welcome', title: '', items: [] },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // The sections are there to be read…
    await expect(
      canvas.getByRole('textbox', { name: 'Page heading' }),
    ).toBeInTheDocument();
    // …and the editor lists none of them. Where a list of the sections belongs
    // on the page is the host's, so the shell is one column with no navigation
    // of its own; the sections are published on the action slot instead.
    await expect(canvas.queryByRole('navigation')).not.toBeInTheDocument();

    /*
      The rhythm between SECTIONS, measured rather than asserted about classes
      — a class list is the source written out twice, and jsdom resolves no
      Tailwind at all, so this only means anything in the browser the
      `storybook` project runs.

      `Section`'s own `mb-10` — 2.5rem — and nothing else: the sections are
      flat children of one `<form>`, so a `gap-*` on the form would push them
      apart as well and this is what refuses it. What sits ABOVE the first
      section is the host's stage title, which this shell does not draw and
      does not space; Architect's own `StageTitle` story measures that.
    */
    const first = canvas.getByRole('region', { name: 'Page content' });
    const second = canvas.getByRole('region', { name: 'Interviewer guidance' });
    const betweenSections =
      second.getBoundingClientRect().top - first.getBoundingClientRect().bottom;
    await expect(betweenSections).toBeCloseTo(40, 0);

    // And the name the host drew is a field of THIS form, though it is not
    // inside the `<form>` element: the store is React state, so a control
    // rendered anywhere under the provider participates in the draft.
    const nameField = canvas.getByRole('textbox', { name: 'Stage name' });
    await expect(canvasElement.querySelector('form')?.contains(nameField)).toBe(
      false,
    );
    await expect(nameField).toHaveValue('Welcome');
  },
};

/** A stage that already has its optional interviewer guidance switched on. */
export const AlreadyConfigured: Story = {
  args: { readOnly: false, fields: CONFIGURED },
};

/** Someone else holds the lock: every control is inert and saving is refused. */
export const Spectating: Story = {
  args: { readOnly: true, fields: CONFIGURED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // The interviewer script is the one field here with a toolbar, and its
    // buttons used to be the only controls on the page that still looked and
    // read as available while the lock was held elsewhere.
    //
    // Each button's own state is read and compared rather than asserted with
    // `toBeDisabled`, which reports a pass here on a button that is not
    // disabled. Naming the offenders is also the more useful failure: it says
    // which control is still on offer.
    const toolbar = canvas.getByRole('toolbar');
    const buttons = within(toolbar).getAllByRole<HTMLButtonElement>('button');
    await expect(buttons.length).toBeGreaterThan(1);
    // A control is still on offer only when NEITHER mechanism has taken it
    // away, because either one alone makes it unavailable. The `||` this was
    // written with counted a button as available unless it carried BOTH — so
    // it could not pass wrongly, and would have started failing the day the
    // toolbar dropped the `aria-disabled` it puts on a natively disabled
    // button. It also said the opposite of the sentence above it, which is
    // how a check that agrees with its comment only by accident survives.
    const stillAvailable = buttons
      .filter(
        (button) =>
          !button.disabled && button.getAttribute('aria-disabled') !== 'true',
      )
      .map((button) => button.getAttribute('aria-label'));
    await expect(stillAvailable).toEqual([]);

    // Unavailable to edit, not unavailable to read.
    const script = canvas.getByRole('textbox', {
      name: 'Interviewer script text',
    });
    await expect(script.textContent).toBe(
      'Read the welcome text aloud before continuing.',
    );
  },
};

/**
 * Undo and Redo over what is not saved yet: the title typed, the optional
 * section switched on, and the script written in it are a step each, and a
 * rich text editor shows the text that a step puts back.
 */
export const UndoAndRedo: Story = {
  args: {
    readOnly: false,
    history: true,
    fields: { label: 'Welcome', title: 'Hello', items: [] },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    // The toolbar of the script's editor has an Undo and a Redo of its own.
    const button = (name: string) => canvas.getByText(name, { exact: true });
    const title = canvas.getByRole('textbox', { name: 'Page heading' });
    const guidance = () =>
      canvas.getByRole('switch', { name: 'Interviewer guidance' });
    const script = () =>
      canvas.queryByRole('textbox', { name: 'Interviewer script text' });

    await userEvent.type(title, ' there');
    await userEvent.click(guidance());
    const editor = await canvas.findByRole('textbox', {
      name: 'Interviewer script text',
    });
    await userEvent.click(editor);
    await userEvent.keyboard('Read this');
    await waitFor(() => expect(editor).toHaveTextContent('Read this'));

    await userEvent.click(button('Undo'));
    await waitFor(() => expect(script()).not.toHaveTextContent('Read this'));
    await userEvent.click(button('Undo'));
    await waitFor(() => expect(script()).toBeNull());
    await expect(guidance()).not.toBeChecked();
    await expect(title).toHaveValue('Hello there');
    await userEvent.click(button('Undo'));
    await expect(title).toHaveValue('Hello');

    for (let step = 0; step < 3; step += 1) {
      await userEvent.click(button('Redo'));
    }
    await expect(title).toHaveValue('Hello there');
    await waitFor(() => expect(script()).toHaveTextContent('Read this'));
  },
};
