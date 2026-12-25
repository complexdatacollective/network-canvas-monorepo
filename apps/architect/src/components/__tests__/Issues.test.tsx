import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useContext, useMemo } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';

import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  ElsewhereProblem,
  StageElsewhereStore,
  StageProblemsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import {
  createDefaultFinishSessionStage,
  createProtocolObjectId,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import {
  ActionToolbarProvider,
  useActionToolbar,
} from '~/components/ProjectNav/ActionToolbar';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import {
  dismissLanguageChooserNote,
  dismissMissingTranslations,
  getDismissedMissingTranslations,
  getLanguageChooserNoteDismissed,
  setActiveProtocolId,
} from '~/ducks/modules/app';
import { type RootState, rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import {
  protocolShowingUnplacedLayout,
  protocolWithReachableLayouts,
} from '~/templates/__tests__/layoutReadFixtures';

import {
  useIssuesToolbarControl,
  useProtocolIssuesToolbarControl,
} from '../Issues';

const PROTOCOL_ID = 'protocol-1';

const ENGLISH = { defaultLocale: 'en', locales: ['en'] };

/** Nothing to report: one language, and one stage with all its text. */
const quietProtocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: ENGLISH,
  assetManifest: {},
  codebook: {},
  stages: [
    createDefaultFinishSessionStage({
      id: createProtocolObjectId(),
      localization: ENGLISH,
    }),
  ],
};

/**
 * In English and French, with no Language Chooser stage and `count` stages
 * whose wording is not translated into French.
 */
const untranslatedProtocol = (count: number): CurrentProtocol => ({
  ...quietProtocol,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  stages: Array.from({ length: count }, (_, index) => ({
    id: createProtocolObjectId(),
    type: 'Information',
    label: `Stage ${index}`,
    content: { en: '# Hello' },
  })),
});

const createStore = (protocol: CurrentProtocol, app: RootState['app'] = {}) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { app },
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  store.dispatch(setActiveProtocol(protocol));
  return store;
};

/** Gives Architect's toolbar the control, as each page does. */
const usePublishedIssues = (issues: ReactNode) =>
  useActionToolbar(useMemo(() => ({ issues }), [issues]));

/**
 * A page as Architect draws one: the page reads the control inside the host,
 * and the toolbar that shows it is outside the host.
 */
const renderPage = (
  store: ReturnType<typeof createStore>,
  Page: () => ReactNode,
) => {
  const location = memoryLocation({ path: '/protocol', record: true });
  const view = render(
    <Provider store={store}>
      <Router hook={location.hook}>
        <h1 {...routeFocusTargetProps}>Stages</h1>
        <Toast.Provider>
          <ActionToolbarProvider>
            <ArchitectEditorHostProvider>
              <Page />
            </ArchitectEditorHostProvider>
          </ActionToolbarProvider>
        </Toast.Provider>
      </Router>
    </Provider>,
  );
  return { ...view, location };
};

const ISSUES_BUTTON = { name: /^\d+ issues?$/ };

const issueCount = () =>
  Number(
    screen
      .queryByRole('button', ISSUES_BUTTON)
      ?.textContent.match(/\d+/)?.[0] ?? 0,
  );

const EMPTY_STORE = {
  subscribe: () => () => undefined,
  getServerSnapshot: () => [],
};

const NO_PROBLEMS: readonly string[] = [];
const NO_PROBLEMS_ELSEWHERE: readonly ElsewhereProblem[] = [];
const TOO_MANY_BINS: readonly ElsewhereProblem[] = [
  {
    key: 'too-many-bins',
    place: {
      kind: 'stage',
      stageId: 'categorical-bin',
      position: 12,
      label: 'Categorical Bin',
    },
    placeName: 'Stage 12: How often do you see each of these people?',
    problem: 'A Categorical Bin can show at most 10 bins.',
  },
];

const problems: StageProblemsStore = {
  ...EMPTY_STORE,
  getSnapshot: () => NO_PROBLEMS,
};
const elsewhereStore = (
  rows: readonly ElsewhereProblem[],
): StageElsewhereStore => ({
  ...EMPTY_STORE,
  getSnapshot: () => rows,
});

describe('the Issues control outside the stage editor', () => {
  const ProtocolPage = () => {
    usePublishedIssues(useProtocolIssuesToolbarControl());
    return null;
  };

  it('is absent while the protocol has no issue', () => {
    renderPage(createStore(quietProtocol), ProtocolPage);

    expect(screen.queryByRole('button', ISSUES_BUTTON)).not.toBeInTheDocument();
  });

  it('warns when a stage shows a layout that no stage places its nodes in', async () => {
    const reachable = renderPage(
      createStore(protocolWithReachableLayouts()),
      ProtocolPage,
    );
    const before = issueCount();
    reachable.unmount();

    renderPage(
      createStore(protocolShowingUnplacedLayout().protocol),
      ProtocolPage,
    );

    expect(issueCount()).toBe(before + 1);
    fireEvent.click(screen.getByRole('button', ISSUES_BUTTON));
    const panel = await screen.findByRole('dialog', ISSUES_BUTTON);
    expect(
      within(panel).getByText('No stage places some nodes in a layout'),
    ).toBeInTheDocument();
  });

  it('follows a link in a note to the page of Architect that it names', async () => {
    const { location } = renderPage(
      createStore(untranslatedProtocol(1)),
      ProtocolPage,
    );
    await userEvent.click(screen.getByRole('button', ISSUES_BUTTON));

    await userEvent.click(
      await screen.findByRole('link', { name: 'Show missing translations' }),
    );

    expect(location.history.at(-1)).toBe(
      '/protocol/localization?table=open&missing=any',
    );
  });

  it('remembers the dismissed notes with the protocol, and goes with the last one', async () => {
    const store = createStore(untranslatedProtocol(1));
    renderPage(store, ProtocolPage);
    await userEvent.click(screen.getByRole('button', { name: '2 issues' }));

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Dismiss the note about missing translations',
      }),
    );
    expect(getDismissedMissingTranslations(store.getState(), PROTOCOL_ID)).toBe(
      1,
    );
    expect(getLanguageChooserNoteDismissed(store.getState(), PROTOCOL_ID)).toBe(
      false,
    );

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Dismiss the note that participants can’t choose a language',
      }),
    );
    expect(getLanguageChooserNoteDismissed(store.getState(), PROTOCOL_ID)).toBe(
      true,
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', ISSUES_BUTTON),
      ).not.toBeInTheDocument(),
    );
  });

  it('keeps the notes dismissed after a reload, but not for another protocol', () => {
    const store = createStore(untranslatedProtocol(1));
    store.dispatch(dismissMissingTranslations(PROTOCOL_ID, 1));
    store.dispatch(dismissLanguageChooserNote(PROTOCOL_ID));

    const reloaded = createStore(
      untranslatedProtocol(1),
      structuredClone(store.getState().app),
    );
    renderPage(reloaded, ProtocolPage);
    expect(issueCount()).toBe(0);

    act(() => {
      reloaded.dispatch(setActiveProtocolId('protocol-2'));
    });
    expect(issueCount()).toBe(2);
  });

  it('shows the notes when what was saved about them cannot be read', () => {
    renderPage(
      createStore(untranslatedProtocol(1), {
        dismissedLanguageChooserNotes: 'garbage',
        dismissedMissingTranslations: 'garbage',
      }),
      ProtocolPage,
    );

    expect(issueCount()).toBe(2);
  });
});

describe('the Issues control in the stage editor', () => {
  type FormStoreApi = NonNullable<React.ContextType<typeof FormStoreContext>>;

  const renderStagePage = (
    protocol: CurrentProtocol,
    rows: readonly ElsewhereProblem[] = NO_PROBLEMS_ELSEWHERE,
  ) => {
    let form: FormStoreApi | undefined;
    const elsewhere = elsewhereStore(rows);
    const StageToolbar = () => {
      form = useContext(FormStoreContext) ?? undefined;
      const { control } = useIssuesToolbarControl(
        problems,
        undefined,
        elsewhere,
      );
      usePublishedIssues(control);
      return null;
    };
    const view = renderPage(createStore(protocol), () => (
      <FormStoreProvider>
        <Field name="title" label="Title" component={InputField} />
        <StageToolbar />
      </FormStoreProvider>
    ));
    return {
      ...view,
      refuseSave: () => {
        if (!form) throw new Error('The form store was not captured.');
        form.getState().setErrors({
          formErrors: [],
          fieldErrors: { title: ['This field is required.'] },
        });
        form.getState().requestErrorFocus();
      },
    };
  };

  it('opens on a refused save, and lists the notes about the protocol after the stage’s issues', async () => {
    const { refuseSave } = renderStagePage(untranslatedProtocol(1));

    act(refuseSave);

    const panel = await screen.findByRole('dialog', { name: '3 issues' });
    expect(within(panel).getByTestId('issue')).toHaveTextContent(
      'Title - This field is required.',
    );
    expect(
      within(panel).getByText('Notes about the whole protocol'),
    ).toBeInTheDocument();
  });

  it('leads from a row to its field, clear of the whole header', async () => {
    const scrolledWith: string[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (
      this: Element,
    ) {
      if (this instanceof HTMLElement) {
        scrolledWith.push(this.style.scrollMarginTop);
      }
    });
    const { refuseSave } = renderStagePage(quietProtocol);
    act(refuseSave);

    await userEvent.click(await screen.findByRole('link', { name: /^Title/ }));

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: /Title/ })).toHaveFocus(),
    );
    expect(scrolledWith.join()).toContain('var(--architect-nav-height)');
  });

  /**
   * A problem elsewhere is long, because it names the stage first, and the
   * popup's own limit is the whole window. jsdom draws nothing, so the limit is
   * read from the surface that contains the rows.
   */
  it('keeps the panel to a reading width, however long a row is', async () => {
    renderStagePage(quietProtocol, TOO_MANY_BINS);

    fireEvent.click(screen.getByRole('button', { name: '1 issue' }));

    const row = await screen.findByTestId('issue-elsewhere');
    const surface = screen.getByRole('dialog').firstElementChild;
    expect(surface).toContainElement(row);
    expect(surface).toHaveClass(
      'max-w-[min(var(--available-width),var(--container-2xl))]',
    );
    expect(surface).not.toHaveClass('max-w-(--available-width)');
  });
});
