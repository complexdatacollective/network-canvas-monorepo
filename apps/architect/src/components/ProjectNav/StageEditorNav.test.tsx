import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';
import type {
  StageProblemsStore,
  StageSection,
  StageSectionsStore,
} from '@codaco/protocol-builder/stage-editor-contract';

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

const renderToolbar = ({
  isStageInvalid,
  problems = NO_PROBLEMS,
}: {
  isStageInvalid: boolean;
  problems?: readonly string[];
}) => {
  const store = configureStore({ reducer: () => ({}) });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <FormStoreProvider>
        <ActionToolbarProvider>{children}</ActionToolbarProvider>
      </FormStoreProvider>
    </Provider>
  );
  return render(
    <StageEditorToolbar
      formId="stage-form"
      readOnly={false}
      problems={problemsStore(problems)}
      sections={sectionsStore}
      onCancel={() => undefined}
      onPreview={() => undefined}
      previewLabel="Preview"
      isStageInvalid={isStageInvalid}
      isOpeningPreview={false}
    />,
    { wrapper: Wrapper },
  );
};

/**
 * Preview is unavailable while the stage cannot be previewed, and says why:
 * the button gives no other sign of it, so a researcher who could not press
 * it was told nothing.
 */
describe('the Preview button', () => {
  it('says to fix the problems listed under Issues when the stage has problems', () => {
    renderToolbar({
      isStageInvalid: true,
      problems: ['This wording is shown under a title.'],
    });

    const preview = screen.getByRole('button', { name: 'Preview' });
    expect(preview).toHaveAttribute('aria-disabled', 'true');
    expect(preview).toHaveAccessibleDescription(
      'Fix the problems listed under Issues before you preview this stage.',
    );
    expect(
      screen.getByRole('button', { name: 'Issues (1)' }),
    ).toBeInTheDocument();
  });

  it('says to finish the stage when nothing is listed', () => {
    renderToolbar({ isStageInvalid: true });

    const preview = screen.getByRole('button', { name: 'Preview' });
    expect(preview).toHaveAttribute('aria-disabled', 'true');
    expect(preview).toHaveAccessibleDescription(
      'Finish this stage before you preview it.',
    );
  });

  it('says nothing more while the stage can be previewed', () => {
    renderToolbar({ isStageInvalid: false });

    const preview = screen.getByRole('button', { name: 'Preview' });
    expect(preview).not.toHaveAttribute('aria-disabled');
    expect(preview).toHaveAccessibleDescription('');
  });
});
