import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type {
  StageCheck,
  StageCheckSnapshot,
  StageEditorActionContext,
} from '@codaco/protocol-builder/stage-editor-contract';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import {
  type CurrentProtocol,
  createProtocolObjectId,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';
import { launchPreview } from '~/components/PreviewHost/launchPreview';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';

import { architectStageEditors } from '../architectStageEditors';
import StageEditorChrome, { StageEditorHeader } from '../StageEditorChrome';

vi.mock('~/components/PreviewHost/launchPreview', () => ({
  launchPreview: vi.fn(() => Promise.resolve({ kind: 'delivered' })),
}));

/**
 * Preview in Architect's stage editor: it launches what the editor's one
 * check accepted for the draft on screen, and nothing else, whatever the
 * button looked like when it was pressed.
 */
const PROTOCOL_ID = 'preview-protocol';
const STAGE_ID = ProtocolObjectIdSchema.parse(
  '3f1c2b4a-8d7e-4c6b-9a5f-1e2d3c4b5a69',
);
const FORM_ID = 'preview-form';

const protocol: CurrentProtocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: { node: {}, edge: {}, ego: {} },
  stages: [
    {
      id: STAGE_ID,
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Welcome to the study.' },
    },
    {
      id: createProtocolObjectId(),
      type: 'FinishSession',
      label: 'Finish',
      mode: 'confirmation',
      content: { en: '# All done\n\nThank you.' },
      finishedContent: { en: 'This interview is finished.' },
      finishLabel: { en: 'Finish' },
      finishConfirmation: { en: 'Finish this interview?' },
      finishFailed: { en: 'The interview could not be finished.' },
      outcome: 'completed',
    },
  ],
};

/**
 * Hands the chrome the editor's check, or one whose snapshot stays at the
 * first accepted result: the button as it looked a moment before the draft
 * changed, with `settle` still asking the real check about the draft.
 */
const checkFor = (
  real: StageCheck,
  frozen: { snapshot?: StageCheckSnapshot; freeze: boolean },
): StageCheck => {
  if (!frozen.freeze) return real;
  const snapshot = () => {
    const now = real.getSnapshot();
    if (frozen.snapshot === undefined && now.result?.accepted === true) {
      frozen.snapshot = now;
    }
    return frozen.snapshot ?? now;
  };
  return {
    subscribe: real.subscribe,
    getSnapshot: snapshot,
    getServerSnapshot: snapshot,
    settle: real.settle,
  };
};

const header = () => <StageEditorHeader stageId={STAGE_ID} />;

const mount = (freeze = false) => {
  const frozen: { snapshot?: StageCheckSnapshot; freeze: boolean } = {
    freeze,
  };
  const held: { check?: StageCheck } = {};
  const chrome = (context: StageEditorActionContext) => {
    held.check = context.check;
    return (
      <StageEditorChrome
        formId={context.formId}
        readOnly={context.readOnly}
        sections={context.sections}
        problems={context.problems}
        check={checkFor(context.check, frozen)}
        elsewhere={context.elsewhere}
        history={context.history}
        outlineHost={null}
        onCancel={() => undefined}
      />
    );
  };
  function Editor() {
    const { adapter } = useEditorHost();
    return (
      <ProtocolBuilder adapter={adapter} protocolId={PROTOCOL_ID}>
        <StageEditor
          target={{
            sectionId: sectionId({ kind: 'stage', stageId: STAGE_ID }),
          }}
          formId={FORM_ID}
          actions={chrome}
          header={header}
          registry={architectStageEditors}
        />
      </ProtocolBuilder>
    );
  }
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocolId(PROTOCOL_ID));
  store.dispatch(setActiveProtocol(protocol));
  render(
    <Provider store={store}>
      <Toast.Provider>
        <ActionToolbarProvider>
          <ArchitectEditorHostProvider>
            <Editor />
          </ArchitectEditorHostProvider>
        </ActionToolbarProvider>
      </Toast.Provider>
    </Provider>,
  );
  return {
    realCheck: () => {
      if (held.check === undefined) throw new Error('no editor is mounted');
      return held.check;
    },
  };
};

/** The Preview button, once the editor holds the stage and can save it. */
const previewButton = async () => {
  const name = await screen.findByRole('textbox', { name: 'Stage name' });
  await waitFor(() => expect(name).not.toHaveAttribute('readonly'));
  return screen.findByRole('button', { name: 'Preview' });
};

beforeEach(() => {
  vi.mocked(launchPreview).mockClear();
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('Preview in the stage editor', () => {
  it('launches the protocol the check accepted, at the stage on screen', async () => {
    const user = userEvent.setup();
    mount();
    const button = await previewButton();
    await waitFor(() => expect(button).toBeEnabled());

    await user.click(button);

    await waitFor(() => expect(launchPreview).toHaveBeenCalledTimes(1));
    const [launched] = vi.mocked(launchPreview).mock.calls[0] ?? [];
    expect(launched?.startStage).toBe(0);
    expect(launched?.protocol.stages.map(({ id }) => id)).toEqual(
      protocol.stages.map(({ id }) => id),
    );
  });

  it('launches nothing for a draft the check refuses, although the button was still enabled', async () => {
    const user = userEvent.setup();
    const { realCheck } = mount(true);
    const button = await previewButton();
    await waitFor(() => expect(button).toBeEnabled());

    // The stage loses its name, which the check refuses; the button still
    // shows the result from before the change.
    const name = await screen.findByRole('textbox', { name: 'Stage name' });
    await user.clear(name);
    await waitFor(async () =>
      expect((await realCheck().settle()).accepted).toBe(false),
    );
    const pressed = screen.getByRole('button', { name: 'Preview' });
    expect(pressed).toBeEnabled();

    await user.click(pressed);

    // The refusal is put on screen as a refused save puts it: the stage's
    // problems are listed from now on, and the list of them opens. Nothing is
    // launched, and no dialog asks the researcher anything.
    await waitFor(() => expect(realCheck().getSnapshot().reporting).toBe(true));
    const issues = await screen.findByRole('dialog');
    expect(issues).toHaveTextContent(/\d+ issues?/);
    expect(issues).toHaveTextContent('Stage name');
    expect(launchPreview).not.toHaveBeenCalled();
    expect(screen.getAllByRole('dialog')).toEqual([issues]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('does not send the researcher to Issues for a refusal that is not listed', async () => {
    const user = userEvent.setup();
    const { realCheck } = mount();
    const button = await previewButton();
    await waitFor(() => expect(button).toBeEnabled());

    // Switched on, skip logic needs an action and rules, and has neither. A
    // field left empty is not listed until a save or a preview is refused,
    // although the editor lists the problems of a stage that it already has.
    await user.click(screen.getByRole('switch', { name: 'Skip logic' }));
    await screen.findByRole('radio', { name: 'Skip this stage' });
    await waitFor(() =>
      expect(realCheck().getSnapshot().result?.accepted).toBe(false),
    );
    expect(realCheck().getSnapshot().reporting).toBe(true);

    expect(screen.queryByRole('button', { name: /^\d+ issues?$/ })).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Preview' }),
      ).toHaveAccessibleDescription('Finish this stage before you preview it.'),
    );
  });
});
