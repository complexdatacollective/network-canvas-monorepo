import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import { type ReactNode, useContext } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import FormStoreProvider, {
  FormStoreContext,
} from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  StageProblemsStore,
  StageSection,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';
import type { PreviewBlock } from '~/components/StageEditor/previewBlock';

import { ActionToolbarProvider } from './ActionToolbar';
import { StageEditorToolbar } from './StageEditorNav';

// What the toolbar reads of the rest of Architect, none of which decides
// what the Preview button says.
vi.mock('@codaco/protocol-builder/form/stageEditorContext', () => ({
  useStageEditorForm: () => ({ creation: undefined }),
}));
vi.mock('~/components/StageEditor/stageDraftBeacon', () => ({
  useStageDraft: () => false,
}));
vi.mock('~/components/ProtocolReview/ReviewProtocolAction', () => ({
  useReviewProtocolToolbarAction: () => undefined,
}));
vi.mock('~/hooks/useProtocolAccessMode', () => ({
  useProtocolAccessMode: () => 'editable',
}));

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

type FormStoreApi = NonNullable<React.ContextType<typeof FormStoreContext>>;

const renderToolbar = ({
  previewBlock,
  problems = NO_PROBLEMS,
}: {
  previewBlock: PreviewBlock | undefined;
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
          <ActionToolbarProvider>{children}</ActionToolbarProvider>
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
