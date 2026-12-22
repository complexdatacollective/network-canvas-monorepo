import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useContext, useState, type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import { createMessageError } from '@codaco/app-i18n/messages';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import { SegmentedToolbar } from '@codaco/fresco-ui/SegmentedToolbar';
import { problemInLanguage } from '@codaco/protocol-builder/localization/problemLanguage';
import {
  ProtocolLocalizationProvider,
  useEditingLanguage,
} from '@codaco/protocol-builder/localization/ProtocolLocalization';
import type {
  ElsewhereProblem,
  StageElsewhereStore,
  StageProblemsStore,
  StageSection,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import {
  protocolShowingUnplacedLayout,
  protocolWithReachableLayouts,
} from '~/templates/__tests__/layoutReadFixtures';

import {
  useIssuesToolbarControl,
  useProtocolIssuesToolbarControl,
} from '../Issues';

type FormStoreApi = NonNullable<React.ContextType<typeof FormStoreContext>>;

/**
 * The panel over a bare form store.
 *
 * The stage editor's form is the protocol-builder package's now, and what this
 * panel reads of it is only what any Fresco form has: the field errors, and
 * whether a submission has been refused. `requestErrorFocus` is how a form
 * records the second — `useForm` ticks it for a submit its own validation
 * blocked and for one the host answered with errors — so a test drives it the
 * same way rather than through a stage editor.
 */
const renderStageForm = ({ children }: { children: ReactNode }) => {
  const store = configureStore({ reducer: () => ({}) });
  let storeApi: FormStoreApi | null = null;

  const Probe = () => {
    storeApi = useContext(FormStoreContext) ?? null;
    return null;
  };

  const view = render(
    <Provider store={store}>
      <FormStoreProvider>
        <Probe />
        {children}
      </FormStoreProvider>
    </Provider>,
  );

  const getStoreApi = () => {
    if (!storeApi) throw new Error('the form store was not captured');
    return storeApi;
  };

  return {
    ...view,
    getStoreApi,
    reportRefusedSubmit: () => {
      getStoreApi().getState().requestErrorFocus();
    },
  };
};

vi.mock('../../utils/scrollTo', () => ({ default: vi.fn() }));
const scrollTo = vi.mocked((await import('../../utils/scrollTo')).default);

const fieldErrors = {
  'foo': ['bar'],
  'baz[0].buzz': ['foo'],
  'baz[0].beep': ['boop'],
};

const NO_STAGE_PROBLEMS: readonly string[] = Object.freeze([]);

/** The stage-level refusals the editor publishes, over a standing-in store. */
const problemsStore = (
  problems: readonly string[] = NO_STAGE_PROBLEMS,
): StageProblemsStore => ({
  subscribe: () => () => undefined,
  getSnapshot: () => problems,
  getServerSnapshot: () => problems,
});

function IssuesHarness({
  problems = NO_STAGE_PROBLEMS,
}: {
  problems?: readonly string[];
}) {
  const { control } = useIssuesToolbarControl(problemsStore(problems));
  return control ? (
    <SegmentedToolbar aria-label="Stage editor actions">
      {control}
    </SegmentedToolbar>
  ) : null;
}

describe('<Issues />', () => {
  it('renders nothing while the form has no errors', () => {
    const { container } = renderStageForm({ children: <IssuesHarness /> });

    expect(container).toBeEmptyDOMElement();
  });

  it('renders one entry per field error once a submit has failed', async () => {
    const view = renderStageForm({ children: <IssuesHarness /> });

    act(() => {
      view.getStoreApi().getState().setErrors({ formErrors: [], fieldErrors });
      view.reportRefusedSubmit();
    });

    // Popover content lives in a portal mounted to document.body, and opens
    // automatically because submitFailed + hasIssues.
    expect(await screen.findAllByTestId('issue')).toHaveLength(3);
  });

  /**
   * A refusal about no field at all. This panel is the only place in Architect
   * one can be read: no control shows it and no section lists it. Dropped, the
   * researcher met a Save button that did nothing.
   */
  it('lists a stage refusal that belongs to no field', async () => {
    const view = renderStageForm({
      children: (
        <IssuesHarness
          problems={['A setting this editor does not show has no value.']}
        />
      ),
    });

    act(() => {
      view.reportRefusedSubmit();
    });

    const rows = await screen.findAllByTestId('issue');
    expect(rows).toHaveLength(1);
    // Its sentence and nothing else: the usual frame names a field.
    expect(rows[0]).toHaveTextContent(
      'A setting this editor does not show has no value.',
    );
    // And nowhere to send anybody, so it is not a link or a button.
    expect(within(rows[0] as HTMLElement).queryByRole('link')).toBeNull();
    expect(within(rows[0] as HTMLElement).queryByRole('button')).toBeNull();
  });

  /**
   * A problem the editor reports before any save: one that the stage was
   * opened with, which stops it being previewed. A stage with no changes
   * offers no save, so the control is the only place the researcher can read
   * it. It is listed, but the panel is not opened over the editor.
   */
  it('lists a problem the editor reports before any save', async () => {
    renderStageForm({
      children: (
        <IssuesHarness
          problems={['A setting this editor does not show has no value.']}
        />
      ),
    });

    const control = await screen.findByRole('button', { name: 'Issues (1)' });
    expect(control).toBeVisible();
    expect(screen.queryByTestId('issue')).toBeNull();

    fireEvent.click(control);
    const rows = await screen.findAllByTestId('issue');
    expect(rows[0]).toHaveTextContent(
      'A setting this editor does not show has no value.',
    );
  });

  /** Counted with the field errors, because a refused save is one event. */
  it('counts stage refusals alongside the field errors', async () => {
    const view = renderStageForm({
      children: <IssuesHarness problems={['Something else is wrong.']} />,
    });

    act(() => {
      view.getStoreApi().getState().setErrors({ formErrors: [], fieldErrors });
      view.reportRefusedSubmit();
    });

    expect(await screen.findAllByTestId('issue')).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Issues (4)' })).toBeVisible();
  });

  /**
   * The panel answers a refused save. Once the researcher has put every
   * problem right, a new problem that their next change brings (a field they
   * are still adding, say) is shown beside its field and counted on the
   * button, but does not open the panel and take the keyboard from them.
   */
  it('opens again only for the next refused save, not for a new problem', async () => {
    const view = renderStageForm({ children: <IssuesHarness /> });
    const state = () => view.getStoreApi().getState();

    act(() => {
      state().setErrors({ formErrors: [], fieldErrors: { foo: ['bar'] } });
      view.reportRefusedSubmit();
    });
    expect(await screen.findAllByTestId('issue')).toHaveLength(1);

    // Put right: the control goes with the problem.
    act(() => state().setErrors(null));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Issues/ })).toBeNull(),
    );

    // A new problem: counted, not opened.
    act(() =>
      state().setErrors({ formErrors: [], fieldErrors: { foo: ['bar'] } }),
    );
    expect(
      await screen.findByRole('button', { name: 'Issues (1)' }),
    ).toBeVisible();
    expect(screen.queryByTestId('issue')).toBeNull();

    // The next refused save opens it.
    act(() => view.reportRefusedSubmit());
    expect(await screen.findAllByTestId('issue')).toHaveLength(1);
  });

  describe('a field that fails several rules', () => {
    // A required text with a length limit that is over the limit and trims to
    // empty: `required` and `maxLength` both fail, and the form store keeps
    // every message.
    const FIELD = 'title';
    const LABEL = 'Title';
    const MESSAGES = [
      'This field is required.',
      'Too long. Enter fewer than 50 characters.',
    ];

    const renderTwoMessages = async () => {
      const view = renderStageForm({
        children: (
          <>
            <Field name={FIELD} label={LABEL} component={InputField} />
            <IssuesHarness />
          </>
        ),
      });

      const setErrors = () =>
        act(() => {
          view
            .getStoreApi()
            .getState()
            // A fresh object each time: the panel memoises on error identity.
            .setErrors({ formErrors: [], fieldErrors: { [FIELD]: MESSAGES } });
        });

      setErrors();
      act(() => view.reportRefusedSubmit());
      await screen.findAllByTestId('issue');

      // Deliberately NO second `setErrors()` here. Base UI mounts the
      // popover's portal after the pass that opened it, so re-emitting the
      // errors used to be the only thing that ran the harvest against mounted
      // rows — which meant these tests could not see that a real first open
      // showed raw field paths. The harvest now happens as each row's ref
      // attaches, so the first open is enough.
      return view;
    };

    const rowParts = () =>
      screen.getAllByTestId('issue').map((row) => {
        const anchor = row.querySelector('a');
        return {
          href: anchor?.getAttribute('href'),
          label: anchor?.querySelector('span')?.textContent,
          text: anchor?.textContent,
        };
      });

    it('renders one row per message, each showing its own message', async () => {
      await renderTwoMessages();

      const rows = rowParts();
      expect(rows).toHaveLength(2);
      expect(rows[0]!.text).toContain(MESSAGES[0]);
      expect(rows[1]!.text).toContain(MESSAGES[1]);
    });

    it('gives every row its own label ref, so none is left showing the raw field path', async () => {
      await renderTwoMessages();

      expect(rowParts().map((row) => row.label)).toEqual([LABEL, LABEL]);
    });

    it('shows the friendly label on the FIRST open, with no re-validation', async () => {
      // Regression: the harvest ran in an effect keyed on `open`, which fires
      // before Base UI mounts the popover's rows — so `issueRefs` was empty and
      // every row kept its raw internal path until something re-emitted the
      // errors. Confirmed in a real browser before the fix: an invalid
      // Information stage listed "title - This field is required." on first
      // open and only read "Title - …" after re-validating.
      await renderTwoMessages();

      for (const { label } of rowParts()) {
        expect(label).toBe(LABEL);
        expect(label).not.toBe(FIELD);
      }
    });

    it('renders the rows without React duplicate-key warnings', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);

      try {
        await renderTwoMessages();

        const messages = consoleError.mock.calls.map((call) =>
          call.map(String).join(' '),
        );
        expect(
          messages.filter((message) => message.includes('the same key')),
        ).toEqual([]);
      } finally {
        consoleError.mockRestore();
      }
    });

    // Clicking a row closes the popover, so each row gets its own render.
    it.each([0, 1])('scrolls to the field from row %i', async (index) => {
      scrollTo.mockClear();
      await renderTwoMessages();

      const [first, second] = rowParts().map((row) => row.href);
      expect(first).toBeDefined();
      expect(second).toBe(first);
      expect(document.querySelector(first!)).not.toBeNull();

      act(() => {
        screen.getAllByTestId('issue')[index]!.querySelector('a')!.click();
      });

      expect(scrollTo).toHaveBeenCalledExactlyOnceWith(
        document.querySelector(`[data-field-name="${FIELD}"] input`),
      );
    });
  });
});

/**
 * A field the way the stage editor actually renders one.
 *
 * Every field in the stage editor comes from `@codaco/protocol-builder`, which
 * builds on fresco-ui's `Field`. A LIST is the shape that broke: the control fresco-ui names
 * is the list as a whole, and the only thing inside it a person can operate is
 * an add button that is named by its own words rather than by the field's
 * label. Stood in for here rather than mounting the real `ArrayField`, which
 * needs a dialog host and an announcer of its own; what the panel reads — a
 * labelled `Field` container whose operable control carries no
 * `aria-labelledby` — is the same either way.
 */
function ListControl(_props: Record<string, unknown>) {
  return (
    <div>
      <p>No items have been created yet.</p>
      <button type="button">Create new prompt</button>
    </div>
  );
}

describe('a field the stage editor renders itself', () => {
  const FIELD = 'prompts';
  const MESSAGE = 'Create at least one prompt.';

  const renderListIssue = async () => {
    const view = renderStageForm({
      children: (
        <>
          <Field<typeof ListControl>
            name={FIELD}
            label="Prompts"
            component={ListControl}
          />
          <IssuesHarness />
        </>
      ),
    });

    act(() => {
      view
        .getStoreApi()
        .getState()
        .setErrors({ formErrors: [], fieldErrors: { [FIELD]: [MESSAGE] } });
      view.reportRefusedSubmit();
    });
    await screen.findAllByTestId('issue');
    return view;
  };

  const row = () => screen.getAllByTestId('issue')[0]!;

  it('names the field the way the researcher does, not by its store key', async () => {
    // Before this, the panel could only name a field by reading a `data-name`
    // off an anchor Architect drew beside its own fields, or an
    // `aria-labelledby` off the control. A list
    // has neither, so every row in the stage editor read out the store's
    // internal path: "prompts", "quickAdd", "subject".
    await renderListIssue();

    expect(row()).toHaveTextContent(`Prompts - ${MESSAGE}`);
    expect(row().textContent).not.toContain(FIELD);
  });

  it('links to an element that is actually on the page', async () => {
    // The row's `href` was composed as `#field_prompts` — an id only that
    // anchor ever rendered, and nothing in the stage editor does. It was
    // announced as a link, offered to open in a new tab, and went nowhere.
    await renderListIssue();

    const href = row().querySelector('a')?.getAttribute('href');
    expect(href).toBeDefined();
    expect(document.querySelector(href!)).not.toBeNull();
  });

  it('sends the researcher to the field when the row is taken', async () => {
    scrollTo.mockClear();
    await renderListIssue();

    act(() => {
      row().querySelector('a')!.click();
    });

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
  });

  it('is not a link at all when the field is nowhere on the page', async () => {
    // A field inside a section that is not mounted cannot be navigated to. The
    // row still has to say what is wrong — it is the only account the
    // researcher gets of a refused save — but offering it as a link is a
    // promise nothing can keep.
    const view = renderStageForm({ children: <IssuesHarness /> });
    act(() => {
      view
        .getStoreApi()
        .getState()
        .setErrors({ formErrors: [], fieldErrors: { [FIELD]: [MESSAGE] } });
      view.reportRefusedSubmit();
    });
    await screen.findAllByTestId('issue');

    expect(row()).toHaveTextContent(MESSAGE);
    expect(row().querySelector('a')).toBeNull();
  });

  it('names a field that has come onto the page by the next open', async () => {
    // The page is read again on every open: a field inside a section the
    // researcher expanded after the panel first opened is found then.
    function CollapsedSection() {
      const [expanded, setExpanded] = useState(false);
      return expanded ? (
        <Field<typeof ListControl>
          name={FIELD}
          label="Prompts"
          component={ListControl}
        />
      ) : (
        <button type="button" onClick={() => setExpanded(true)}>
          Expand the section
        </button>
      );
    }
    const view = renderStageForm({
      children: (
        <>
          <CollapsedSection />
          <IssuesHarness />
        </>
      ),
    });
    act(() => {
      view
        .getStoreApi()
        .getState()
        .setErrors({ formErrors: [], fieldErrors: { [FIELD]: [MESSAGE] } });
      view.reportRefusedSubmit();
    });
    await screen.findAllByTestId('issue');
    expect(row().querySelector('a')).toBeNull();

    const trigger = screen.getByRole('button', { name: 'Issues (1)' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'false'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand the section' }));
    fireEvent.click(trigger);
    await screen.findAllByTestId('issue');

    expect(row()).toHaveTextContent(`Prompts - ${MESSAGE}`);
    const href = row().querySelector('a')?.getAttribute('href');
    expect(href).toBeDefined();
    expect(document.querySelector(href!)).not.toBeNull();
  });
});

/**
 * An issue row is a promise to take the researcher to the thing they have to
 * correct. Before this it only scrolled: the scroll target was an `sr-only`
 * anchor with no control in it, so Base UI's popover handed focus straight
 * back to the "Issues (n)" button, and a keyboard or screen-reader user was
 * left exactly where they started with the invalid control somewhere below.
 */
describe('<Issues /> focus', () => {
  const TITLE = 'title';
  const TEXT = 'content';

  const renderTwoInvalidFields = async () => {
    const view = renderStageForm({
      children: (
        <>
          <Field
            name={TITLE}
            label="Title"
            component={InputField}
            initialValue=""
            required
          />
          <Field
            name={TEXT}
            label="Content"
            component={InputField}
            initialValue=""
            required
          />
          <IssuesHarness />
        </>
      ),
    });

    act(() => {
      view
        .getStoreApi()
        .getState()
        .setErrors({
          formErrors: [],
          fieldErrors: {
            [TITLE]: ['This field is required.'],
            [TEXT]: ['This field is required.'],
          },
        });
      view.reportRefusedSubmit();
    });
    await screen.findAllByTestId('issue');
    return view;
  };

  const controlFor = (fieldName: string) =>
    document.querySelector(`[data-field-name="${fieldName}"] input`);

  const clickRow = (index: number) => {
    act(() => {
      screen.getAllByTestId('issue')[index]!.querySelector('a')!.click();
    });
  };

  it.each([
    [0, TITLE],
    [1, TEXT],
  ])('focuses the control the row at index %i names', async (index, field) => {
    await renderTwoInvalidFields();

    clickRow(index);

    expect(document.activeElement).toBe(controlFor(field));
  });

  it('focuses the row that was clicked, not the one an invalid submit chose', async () => {
    // The panel auto-opens on a failed save, with focus already on whatever
    // `focusFirstError` picked — the FIRST invalid control. Clicking the
    // second issue used to restore that first control on close, so the
    // researcher was silently sent to a different problem than the one they
    // asked for.
    await renderTwoInvalidFields();
    act(() => {
      (controlFor(TITLE) as HTMLElement).focus();
    });

    clickRow(1);

    expect(document.activeElement).toBe(controlFor(TEXT));
    expect(document.activeElement).not.toBe(controlFor(TITLE));
  });

  it('still scrolls, and to the field it focused', async () => {
    scrollTo.mockClear();
    await renderTwoInvalidFields();

    clickRow(1);

    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(controlFor(TEXT));
  });

  it('returns focus to the trigger when the panel is merely dismissed', async () => {
    // `finalFocus` is a live ref, so a row click leaves it pointing at that
    // row's control. Opening the panel again and dismissing it (Escape, a
    // click outside) must NOT drop the researcher back on a control they did
    // not ask for — every open clears the ref, and `true` is Base UI's own
    // "restore the default", which is the trigger.
    await renderTwoInvalidFields();

    clickRow(1);
    expect(document.activeElement).toBe(controlFor(TEXT));

    const trigger = screen.getByRole('button', { name: 'Issues (2)' });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  /**
   * A problem with the wording in one language leads to that language: the
   * row switches the editor to it before it focuses the control, so the
   * control shows the wording that has the problem.
   */
  describe('a problem with the wording in another language', () => {
    const SPANISH_PROBLEM = problemInLanguage(
      'This wording refers to an attribute that no longer exists.',
      'es',
      'Spanish',
    );

    /** The language every localized field is editing. */
    const EditingLanguageProbe = () => (
      <output data-testid="editing-language">
        {useEditingLanguage().locale}
      </output>
    );

    const sectionsStore = (
      sections: readonly StageSection[],
    ): StageSectionsStore => ({
      subscribe: () => () => undefined,
      getSnapshot: () => sections,
      getServerSnapshot: () => sections,
    });

    function LocalizedIssuesHarness({
      sections = [],
    }: {
      sections?: readonly StageSection[];
    }) {
      const { control } = useIssuesToolbarControl(
        problemsStore(),
        sectionsStore(sections),
      );
      return control ? (
        <SegmentedToolbar aria-label="Stage editor actions">
          {control}
        </SegmentedToolbar>
      ) : null;
    }

    const renderInEnglishAndSpanish = (children: ReactNode) =>
      renderStageForm({
        children: (
          <ProtocolLocalizationProvider
            localization={{ defaultLocale: 'en', locales: ['en', 'es'] }}
          >
            <EditingLanguageProbe />
            {children}
          </ProtocolLocalizationProvider>
        ),
      });

    it('switches the editing language to the language of a field’s problem, then focuses the field', async () => {
      const view = renderInEnglishAndSpanish(
        <>
          <Field name="content" label="Content" component={InputField} />
          <LocalizedIssuesHarness />
        </>,
      );
      act(() => {
        view
          .getStoreApi()
          .getState()
          .setErrors({
            formErrors: [],
            fieldErrors: { content: [SPANISH_PROBLEM] },
          });
        view.reportRefusedSubmit();
      });

      const [row] = await screen.findAllByTestId('issue');
      expect(row).toHaveTextContent(
        'Content - This wording refers to an attribute that no longer exists. The problem is in the Spanish wording.',
      );
      expect(screen.getByTestId('editing-language')).toHaveTextContent('en');

      fireEvent.click(within(row as HTMLElement).getByRole('link'));

      expect(screen.getByTestId('editing-language')).toHaveTextContent('es');
      expect(screen.getByRole('textbox', { name: 'Content' })).toHaveFocus();
    });

    it('lists a section’s problem that no field states, and leads to the section in its language', async () => {
      const view = renderInEnglishAndSpanish(
        <>
          <section id="section-form" tabIndex={-1} aria-label="Form" />
          <LocalizedIssuesHarness
            sections={[
              {
                id: 'section-form',
                sectionKey: 'form-fields',
                title: 'Form',
                status: 'error',
                problems: [SPANISH_PROBLEM],
              },
            ]}
          />
        </>,
      );
      act(() => view.reportRefusedSubmit());

      const rows = await screen.findAllByTestId('issue');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent(
        'Form - This wording refers to an attribute that no longer exists. The problem is in the Spanish wording.',
      );

      fireEvent.click(within(rows[0] as HTMLElement).getByRole('button'));

      expect(screen.getByTestId('editing-language')).toHaveTextContent('es');
      expect(screen.getByRole('region', { name: 'Form' })).toHaveFocus();
    });

    it('keeps the editing language for a problem in the language being edited', async () => {
      const view = renderInEnglishAndSpanish(
        <>
          <Field name="content" label="Content" component={InputField} />
          <LocalizedIssuesHarness />
        </>,
      );
      act(() => {
        view
          .getStoreApi()
          .getState()
          .setErrors({
            formErrors: [],
            fieldErrors: {
              content: [
                problemInLanguage('Something is wrong.', 'en', 'English'),
              ],
            },
          });
        view.reportRefusedSubmit();
      });

      const [row] = await screen.findAllByTestId('issue');
      fireEvent.click(within(row as HTMLElement).getByRole('link'));

      expect(screen.getByTestId('editing-language')).toHaveTextContent('en');
      expect(screen.getByRole('textbox', { name: 'Content' })).toHaveFocus();
    });
  });
});

/**
 * The problems the stage's unsaved changes cause in another part of the
 * protocol. A save is refused for them, and no part of the editor answers for
 * them, so they are listed at once, in a group of their own.
 */
describe('<Issues /> problems elsewhere', () => {
  const CATEGORICAL_BIN = createMessageError(
    {
      id: 'issuesTest.placeStage',
      defaultMessage: 'Stage {position, number}: {stageName}',
    },
    { position: 12, stageName: 'Categorical Bin' },
  );

  const elsewhereStore = (
    problems: readonly ElsewhereProblem[],
  ): StageElsewhereStore => ({
    subscribe: () => () => undefined,
    getSnapshot: () => problems,
    getServerSnapshot: () => problems,
  });

  const TOO_MANY_BINS: ElsewhereProblem = {
    key: 'too-many-bins',
    place: {
      kind: 'stage',
      stageId: 'categorical-bin',
      position: 12,
      label: 'Categorical Bin',
    },
    placeName: CATEGORICAL_BIN,
    problem: 'A Categorical Bin can show at most 10 bins.',
  };

  function ElsewhereHarness({
    elsewhere,
  }: Readonly<{ elsewhere: readonly ElsewhereProblem[] }>) {
    const { control } = useIssuesToolbarControl(
      problemsStore(),
      undefined,
      elsewhereStore(elsewhere),
    );
    return control ? (
      <SegmentedToolbar aria-label="Stage editor actions">
        {control}
      </SegmentedToolbar>
    ) : null;
  }

  it('lists them before any save, under their own heading, naming where each is', async () => {
    renderStageForm({
      children: <ElsewhereHarness elsewhere={[TOO_MANY_BINS]} />,
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Issues (1)' }));

    expect(
      await screen.findByText(
        'Problems that your changes cause in other parts of the protocol',
      ),
    ).toBeVisible();
    const [row] = screen.getAllByTestId('issue-elsewhere');
    expect(row).toHaveTextContent(
      'Stage 12: Categorical Bin - A Categorical Bin can show at most 10 bins.',
    );
    // Going to the other stage would leave this one, and lose the change that
    // causes the problem with it: the row leads nowhere.
    expect(within(row as HTMLElement).queryByRole('link')).toBeNull();
    expect(within(row as HTMLElement).queryByRole('button')).toBeNull();
  });

  it('is the only list when nothing inside the stage is listed, named by its heading', async () => {
    renderStageForm({
      children: <ElsewhereHarness elsewhere={[TOO_MANY_BINS]} />,
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Issues (1)' }));

    const lists = await screen.findAllByRole('list');
    expect(lists).toHaveLength(1);
    expect(lists[0]).toHaveAccessibleName(
      'Problems that your changes cause in other parts of the protocol',
    );
    expect(screen.getAllByRole('separator')).toHaveLength(1);
  });

  /**
   * A problem elsewhere is long — it names the stage first — and the popup's
   * own cap is the whole window, so the panel used to stretch across the
   * screen. jsdom draws nothing, so the cap is read off the surface that
   * holds the rows, as `Definition`'s test reads its own.
   */
  it('keeps the panel to a reading width, however long a row is', async () => {
    renderStageForm({
      children: <ElsewhereHarness elsewhere={[TOO_MANY_BINS]} />,
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Issues (1)' }));

    const row = await screen.findByTestId('issue-elsewhere');
    const dialog = screen.getByRole('dialog');
    // The surface: the element inside the popup that holds every row.
    const surface = dialog.firstElementChild;
    expect(surface).toContainElement(row);
    expect(surface).toHaveClass(
      'max-w-[min(var(--available-width),var(--container-2xl))]',
    );
    expect(surface).not.toHaveClass('max-w-(--available-width)');
  });

  it('numbers every row through the content utility', async () => {
    // jsdom computes no generated content, so the class is the oracle. An
    // arbitrary `before:[content:…]` property loses to the `content:
    // var(--tw-content)` that `before:[counter-increment:issue]` also
    // writes, which left every row with an empty marker and no number;
    // `before:content-[…]` sets `--tw-content` itself.
    const view = renderStageForm({
      children: <ElsewhereHarness elsewhere={[TOO_MANY_BINS]} />,
    });
    act(() => {
      view.getStoreApi().getState().setErrors({ formErrors: [], fieldErrors });
      view.reportRefusedSubmit();
    });
    await screen.findByRole('button', { name: 'Issues (4)' });

    const rows = [
      ...screen.getAllByTestId('issue'),
      ...screen.getAllByTestId('issue-elsewhere'),
    ];
    expect(rows).toHaveLength(4);
    for (const row of rows) {
      const marker = row.firstElementChild;
      expect(marker).toHaveClass("before:content-[counter(issue)_'.']");
      expect(marker?.className).not.toContain('before:[content:');
    }
  });

  it('counts them with the problems inside the stage', async () => {
    const view = renderStageForm({
      children: <ElsewhereHarness elsewhere={[TOO_MANY_BINS]} />,
    });

    act(() => {
      view.getStoreApi().getState().setErrors({ formErrors: [], fieldErrors });
      view.reportRefusedSubmit();
    });

    expect(
      await screen.findByRole('button', { name: 'Issues (4)' }),
    ).toBeVisible();
    expect(screen.getAllByTestId('issue')).toHaveLength(3);
    expect(screen.getAllByTestId('issue-elsewhere')).toHaveLength(1);
    expect(
      screen.getByRole('list', {
        name: 'Problems that your changes cause in other parts of the protocol',
      }),
    ).toContainElement(screen.getByTestId('issue-elsewhere'));
  });
});

describe('the notes about the whole protocol, outside the stage editor', () => {
  const ProtocolIssues = () => {
    const control = useProtocolIssuesToolbarControl();
    return control ? (
      <SegmentedToolbar aria-label="Page actions">{control}</SegmentedToolbar>
    ) : null;
  };

  const renderWith = (
    protocol: ReturnType<typeof protocolWithReachableLayouts>,
  ) => {
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    store.dispatch(protocolActions.setActiveProtocol(protocol));
    return render(
      <Provider store={store}>
        <ProtocolIssues />
      </Provider>,
    );
  };

  it('warn when a stage shows a layout no stage places its nodes in', async () => {
    const title = 'No stage places some nodes in a layout';
    const countOf = () =>
      Number(
        screen
          .queryByRole('button', { name: /^Issues/ })
          ?.getAttribute('aria-label')
          ?.match(/\d+/)?.[0] ?? 0,
      );

    const reachable = renderWith(protocolWithReachableLayouts());
    const others = countOf();
    reachable.unmount();

    renderWith(protocolShowingUnplacedLayout().protocol);
    expect(countOf()).toBe(others + 1);
    fireEvent.click(screen.getByRole('button', { name: /^Issues/ }));
    expect(await screen.findByText(title)).toBeInTheDocument();
  });
});
