import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useContext } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, type Mock, vi } from 'vitest';

import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import type {
  StageHistoryStore,
  StageProblemsStore,
  StageSection,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import type { PreviewBlock } from '@codaco/protocol-builder/stagePage/previewBlock';
import { createMemoryEditorHost } from '@codaco/protocol-builder/testing/memoryEditorHost';

import { ActionToolbarProvider } from './ActionToolbar';
import { StageEditorToolbar } from './StageEditorToolbar';

// What the toolbar reads of the rest of Architect, none of which decides
// what the Preview button says.
vi.mock('@codaco/protocol-builder/form/stageEditorContext', () => ({
  useStageEditorForm: () => ({ creation: undefined }),
}));
vi.mock('~/protocolBuilder/editorDrafts', () => ({
  useStageDraft: () => false,
}));
vi.mock('~/components/ProtocolReview/ReviewProtocolAction', () => ({
  useReviewProtocolToolbarAction: () => undefined,
}));
vi.mock('~/hooks/useProtocolAccessMode', () => ({
  useProtocolAccessMode: () => 'editable',
}));

const editorHost = createMemoryEditorHost({
  // With no issue of its own, so that each test counts the stage's alone.
  protocol: {
    name: 'Test protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook: {},
    stages: [],
  },
});

const NO_PROBLEMS: readonly string[] = Object.freeze([]);
const NO_SECTIONS: readonly StageSection[] = Object.freeze([]);

const problemsStore = (problems: readonly string[]): StageProblemsStore => ({
  subscribe: () => () => undefined,
  getSnapshot: () => problems,
  getServerSnapshot: () => problems,
});

const sectionsStore: StageSectionsStore = {
  subscribe: () => () => undefined,
  getSnapshot: () => NO_SECTIONS,
  getServerSnapshot: () => NO_SECTIONS,
};

/** A history whose Undo and Redo do what a step does to what is offered. */
const historyStore = (
  initial = { canUndo: false, canRedo: false },
): StageHistoryStore & { undo: Mock; redo: Mock } => {
  let steps = initial;
  const listeners = new Set<() => void>();
  const move = (next: typeof steps) => {
    steps = next;
    for (const listener of listeners) listener();
    return true;
  };
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => steps,
    getServerSnapshot: () => steps,
    undo: vi.fn(() => move({ canUndo: false, canRedo: true })),
    redo: vi.fn(() => move({ canUndo: true, canRedo: false })),
  };
};

type FormStoreApi = NonNullable<React.ContextType<typeof FormStoreContext>>;

const renderToolbar = ({
  previewBlock,
  problems = NO_PROBLEMS,
  history = historyStore(),
}: {
  previewBlock?: PreviewBlock;
  history?: StageHistoryStore;
  problems?: readonly string[];
}) => {
  const store = configureStore({ reducer: () => ({}) });
  let form: FormStoreApi | undefined;
  const Probe = () => {
    form = useContext(FormStoreContext) ?? undefined;
    return null;
  };
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <FormStoreProvider>
        <Probe />
        <Toast.Provider>
          <ActionToolbarProvider>
            <EditorHostProvider host={editorHost}>
              {children}
            </EditorHostProvider>
          </ActionToolbarProvider>
        </Toast.Provider>
      </FormStoreProvider>
    </Provider>
  );
  const view = render(
    <StageEditorToolbar
      formId="stage-form"
      readOnly={false}
      problems={problemsStore(problems)}
      sections={sectionsStore}
      history={history}
      onCancel={() => undefined}
      onPreview={() => undefined}
      previewBlock={previewBlock}
      previewStart={undefined}
      isOpeningPreview={false}
    />,
    { wrapper: Wrapper },
  );
  return {
    ...view,
    form: () => {
      if (form === undefined) throw new Error('no form store');
      return form.getState();
    },
  };
};

const previewButton = () => screen.getByRole('button', { name: 'Preview' });

/**
 * Preview is unavailable while the editor's check refuses the stage, and says
 * why, from the check's own answer: the button gives no other sign of it, so a
 * researcher who could not press it was told nothing.
 */
describe('the Preview button', () => {
  it('says to fix the issues listed in the toolbar when the check refuses what is listed', () => {
    renderToolbar({
      previewBlock: { reason: 'refused' },
      problems: ['This wording is shown under a title.'],
    });

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription(
      'Fix the issues listed in the toolbar before you preview this stage.',
    );
    expect(screen.getByRole('button', { name: '1 issue' })).toBeInTheDocument();
  });

  it('says to finish the stage when the check refuses what is not listed yet', () => {
    renderToolbar({ previewBlock: { reason: 'refused' } });

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription(
      'Finish this stage before you preview it.',
    );
  });

  it('says to fix the issues listed in the toolbar for a field error on screen before any save', () => {
    // A new stage with a value the field's own rule refuses: the check shows
    // the error at its field at once, so it is listed, and the tooltip says so.
    const view = renderToolbar({ previewBlock: { reason: 'refused' } });
    act(() =>
      view.form().setErrors({
        formErrors: [],
        fieldErrors: { label: ['Enter a shorter name.'] },
      }),
    );

    expect(screen.getByRole('button', { name: '1 issue' })).toBeInTheDocument();
    expect(previewButton()).toHaveAccessibleDescription(
      'Fix the issues listed in the toolbar before you preview this stage.',
    );
  });

  it('says the stage is being checked before the first check finishes', () => {
    renderToolbar({ previewBlock: { reason: 'checking' } });

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription(
      'Checking this stage for problems…',
    );
  });

  it('says the rest of the protocol has problems when only those stand in the way', () => {
    renderToolbar({ previewBlock: { reason: 'standing' } });

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription(
      'This protocol has problems outside this stage, so this stage cannot be previewed.',
    );
  });

  it('gives the check’s own reason when nothing could be checked', () => {
    renderToolbar({
      previewBlock: {
        reason: 'unchecked',
        message: 'The protocol could not be read.',
      },
    });

    expect(previewButton()).toHaveAttribute('aria-disabled', 'true');
    expect(previewButton()).toHaveAccessibleDescription(
      'The protocol could not be read.',
    );
  });

  it('says nothing more while the stage can be previewed', () => {
    renderToolbar({ previewBlock: undefined });

    expect(previewButton()).not.toHaveAttribute('aria-disabled');
    expect(previewButton()).toHaveAccessibleDescription('');
  });
});

describe('Undo and Redo of the open stage', () => {
  const undoButton = () => screen.getByRole('button', { name: 'Undo' });
  const redoButton = () => screen.getByRole('button', { name: 'Redo' });

  it('are not there until something has been changed', () => {
    renderToolbar({});

    expect(
      screen.getByRole('button', { name: 'Return to Stages' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Redo' })).toBeNull();
  });

  it('come before the way out, and stay, with focus, as they step', async () => {
    const user = userEvent.setup();
    const history = historyStore({ canUndo: true, canRedo: false });
    renderToolbar({ history });

    expect(
      undoButton().compareDocumentPosition(
        screen.getByRole('button', { name: 'Return to Stages' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(redoButton()).toHaveAttribute('aria-disabled', 'true');

    const undo = undoButton();
    await user.click(undo);

    expect(history.undo).toHaveBeenCalledOnce();
    expect(undoButton()).toBe(undo);
    expect(undo).toHaveFocus();
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    expect(redoButton()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('answer the keys outside a control that text is typed into', async () => {
    const user = userEvent.setup();
    const history = historyStore({ canUndo: true, canRedo: false });
    renderToolbar({ history });

    await user.click(screen.getByRole('button', { name: 'Return to Stages' }));
    await user.keyboard('{Meta>}z{/Meta}');
    expect(history.undo).toHaveBeenCalledTimes(1);
    await user.keyboard('{Meta>}{Shift>}Z{/Shift}{/Meta}');
    expect(history.redo).toHaveBeenCalledTimes(1);
    await user.keyboard('{Control>}z{/Control}');
    expect(history.undo).toHaveBeenCalledTimes(2);
    await user.keyboard('{Control>}y{/Control}');
    expect(history.redo).toHaveBeenCalledTimes(2);
  });

  it('answer the keys on the Undo button once it has nothing left to undo', async () => {
    const user = userEvent.setup();
    const history = historyStore({ canUndo: true, canRedo: false });
    renderToolbar({ history });

    await user.click(undoButton());
    expect(undoButton()).toHaveFocus();
    expect(undoButton()).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Meta>}{Shift>}Z{/Shift}{/Meta}');

    expect(history.redo).toHaveBeenCalledOnce();
  });

  it('leave the keys to a text box, and to a dialog over the stage', async () => {
    const user = userEvent.setup();
    const history = historyStore({ canUndo: true, canRedo: false });
    renderToolbar({ history });
    const box = document.createElement('input');
    const text = document.createElement('div');
    text.setAttribute('contenteditable', 'true');
    text.tabIndex = 0;
    document.body.append(box, text);

    for (const control of [box, text]) {
      control.focus();
      await user.keyboard('{Meta>}z{/Meta}');
    }
    expect(history.undo).not.toHaveBeenCalled();

    // A button that the editor draws in its text is not the text.
    const island = document.createElement('div');
    island.setAttribute('contenteditable', 'false');
    const inText = document.createElement('button');
    island.append(inText);
    text.append(island);
    inText.focus();
    await user.keyboard('{Meta>}z{/Meta}');
    expect(history.undo).toHaveBeenCalledOnce();
    history.undo.mockClear();

    screen.getByRole('button', { name: 'Return to Stages' }).focus();
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.append(dialog);
    await user.keyboard('{Meta>}z{/Meta}');
    expect(history.undo).not.toHaveBeenCalled();

    // The same press, once the dialog is closed, though still in the page.
    dialog.hidden = true;
    await user.keyboard('{Meta>}z{/Meta}');
    expect(history.undo).toHaveBeenCalledOnce();
    dialog.remove();
    box.remove();
    text.remove();
  });
});
