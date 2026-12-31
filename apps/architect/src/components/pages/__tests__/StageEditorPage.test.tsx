import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionGlobalConfig } from 'motion/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from 'wouter';

import {
  type CurrentProtocol,
  CurrentProtocolSchema,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { AppUpdateProvider } from '~/components/AppUpdate/AppUpdateProvider';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import ProtocolGuardedRouter from '~/components/ProtocolGuardedRouter';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { store as appStore } from '~/ducks/store';
import { openStage } from '~/protocolBuilder/editorDrafts';
import { getProtocol } from '~/selectors/protocol';
import { setActiveProtocolScope } from '~/utils/activeProtocolScope';

import StageEditorPage from '../StageEditorPage';

const protocol: CurrentProtocol = CurrentProtocolSchema.parse(allInterfaces);
const index = protocol.stages.findIndex(({ type }) => type === 'Information');
const stage = protocol.stages[index];
if (stage === undefined) throw new Error('The fixture needs a stage');

const { openDialog } = globalThis.__architectDialogMocks;

/** The page at its own address, over a store with the protocol open. */
const openPage = async (path = `/protocol/stage/${stage.id}`) => {
  window.history.replaceState(null, '', path);
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocolId('library-row-1'));
  store.dispatch(setActiveProtocol(protocol));
  // The guard for unsaved work reads the store of the app itself.
  appStore.dispatch(setActiveProtocol(protocol));
  render(
    <Provider store={store}>
      <Toast.Provider>
        <AppUpdateProvider>
          <ActionToolbarProvider>
            <ProtocolGuardedRouter>
              <Route path="/protocol/stage/:stageId">
                <StageEditorPage />
              </Route>
            </ProtocolGuardedRouter>
          </ActionToolbarProvider>
        </AppUpdateProvider>
      </Toast.Provider>
    </Provider>,
  );
  const name = await screen.findByRole('textbox', { name: 'Stage name' });
  await waitFor(() => expect(name).not.toHaveAttribute('readonly'));
  return {
    store,
    name,
    user: userEvent.setup(),
    cancel: () => screen.getByRole('button', { name: 'Cancel' }),
    returnToStages: () =>
      screen.getByRole('button', { name: 'Return to Stages' }),
  };
};

beforeEach(() => {
  openDialog.mockReset();
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('the stage editor’s page', () => {
  it('draws the shared parts, filled in by Architect', async () => {
    await openPage();

    expect(
      screen.getByRole('heading', { level: 1, name: stage.label }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Walkthrough' }),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('navigation', { name: 'Stage sections' }),
      ).getAllByRole('button').length,
    ).toBeGreaterThan(0);
    expect(openStage.openStageId()).toBe(stage.id);
  });

  it('opens the shared guide to the stage, below the navigation bar', async () => {
    const { user } = await openPage();
    await user.click(
      await screen.findByRole('button', { name: 'Walkthrough' }),
    );

    expect(
      await screen.findByRole('region', {
        name: 'What an information stage is',
      }),
    ).toBeInTheDocument();
    expect(
      document.querySelector(
        '[style*="--walkthrough-covered-top: calc(var(--architect-nav-height) + var(--architect-site-nav-shown))"]',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByRole('region', { name: 'Write the page heading' }),
    ).toBeInTheDocument();
    // The section list marks the section that the step is about.
    expect(
      within(
        screen.getByRole('navigation', { name: 'Stage sections' }),
      ).getByRole('button', { current: 'step' }),
    ).toHaveTextContent('Configure content');
  });

  it('keeps clear of the bars that Architect draws over the page', async () => {
    await openPage();
    const outline = screen
      .getByRole('navigation', { name: 'Stage sections' })
      .closest<HTMLElement>('[style*="--protocol-builder-covered-top"]');
    const page = outline?.parentElement?.closest<HTMLElement>(
      '[style*="--protocol-builder-covered-top"]',
    );
    const covered = (element: HTMLElement | null | undefined) =>
      ['top', 'bottom'].map((edge) =>
        element?.style.getPropertyValue(`--protocol-builder-covered-${edge}`),
      );
    const toolbar = 'var(--architect-action-toolbar-reach)';
    expect(covered(outline)).toEqual(['var(--architect-nav-height)', toolbar]);
    expect(covered(page)).toEqual(['var(--architect-nav-bar-reach)', toolbar]);
    // What the browser itself keeps clear, for a field that takes focus.
    expect(page?.style.scrollPaddingBlockStart).toBe(
      'var(--architect-nav-bar-reach)',
    );
    expect(page?.style.scrollPaddingBlockEnd).toBe(toolbar);
  });

  it('offers a return to the stages, which leaves at once, while nothing has changed', async () => {
    const { user, returnToStages } = await openPage();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Finished Editing' }),
    ).toBeNull();

    await user.click(returnToStages());

    await waitFor(() => expect(window.location.pathname).toBe('/protocol'));
    expect(openDialog).not.toHaveBeenCalled();
  });

  it('offers Cancel, before Finished Editing, only while there are changes', async () => {
    const { user, name, cancel, returnToStages } = await openPage();
    const leave = returnToStages();

    await user.type(name, '2');
    const finish = await screen.findByRole('button', {
      name: 'Finished Editing',
    });
    expect(cancel()).toBe(leave);
    expect(
      cancel().compareDocumentPosition(finish) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Return to Stages' }),
    ).toBeNull();

    act(() => leave.focus());
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(returnToStages()).toBe(leave));
    expect(leave).toHaveFocus();
    const announced = () =>
      screen.getAllByRole('status').map((status) => status.textContent);
    expect(announced()).toContain('Change undone.');
    expect(announced()).toContain('Return to Stages');
  });

  it('asks before Cancel discards changes, and stays when it is refused', async () => {
    const { store, user, name, cancel } = await openPage();
    await user.type(name, ' 2');
    await waitFor(() => expect(openStage.getSnapshot().dirty).toBe(true));

    openDialog.mockResolvedValueOnce(false);
    await user.click(cancel());
    await waitFor(() => expect(openDialog).toHaveBeenCalledTimes(1));
    expect(window.location.pathname).toBe(`/protocol/stage/${stage.id}`);
    expect(name).toHaveValue(`${stage.label} 2`);

    openDialog.mockResolvedValueOnce(true);
    await user.click(cancel());
    await waitFor(() => expect(window.location.pathname).toBe('/protocol'));
    expect(openStage.getSnapshot().open).toBe(false);
    expect(getProtocol(store.getState())?.stages[index]).toEqual(
      protocol.stages[index],
    );
  });

  it('asks before the browser’s Back button discards changes, and keeps them when it is refused', async () => {
    window.history.replaceState(null, '', '/protocol');
    window.history.pushState(null, '', '/protocol/codebook');
    const { user, name } = await openPage();
    await user.type(name, ' 2');
    await waitFor(() => expect(openStage.getSnapshot().dirty).toBe(true));

    openDialog.mockResolvedValueOnce(false);
    act(() => window.history.back());
    await waitFor(() => expect(openDialog).toHaveBeenCalledOnce());
    expect(window.location.pathname).toBe(`/protocol/stage/${stage.id}`);
    // The same field, and not one of an editor that was drawn again.
    expect(name).toBeInTheDocument();
    expect(name).toHaveValue(`${stage.label} 2`);
  });

  it('shows a new stage until the browser has taken its picture of it', async () => {
    const { name, store } = await openPage(
      '/protocol/stage/new?type=Information',
    );
    // A browser that can move parts. It has not asked for the next page yet.
    Object.assign(document, {
      startViewTransition: () => ({
        ready: Promise.resolve(),
        finished: Promise.resolve(),
      }),
    });
    MotionGlobalConfig.skipAnimations = false;
    try {
      act(() => window.history.pushState(null, '', '/protocol'));
      // The protocol changes in the same moment when a new stage is saved.
      act(() => {
        store.dispatch(setActiveProtocol({ ...protocol, name: 'Saved' }));
      });
      expect(name).toBeInTheDocument();
    } finally {
      MotionGlobalConfig.skipAnimations = true;
      Reflect.deleteProperty(document, 'startViewTransition');
    }
  });

  it('saves the change and returns to the timeline', async () => {
    const { store, user, name } = await openPage();
    await user.type(name, ' 2');

    await user.click(
      await screen.findByRole('button', { name: 'Finished Editing' }),
    );

    await waitFor(() => expect(window.location.pathname).toBe('/protocol'));
    expect(getProtocol(store.getState())?.stages[index]?.label).toBe(
      `${stage.label} 2`,
    );
  });

  it('hands the preview the stage as it is on screen, before it is saved', async () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    const popup = frame.contentWindow;
    if (popup === null) throw new Error('The frame needs a window');
    const post = vi.fn();
    popup.postMessage = post;
    const open = vi.spyOn(window, 'open').mockReturnValue(popup);
    setActiveProtocolScope('library-row-1');
    try {
      const { store, user, name } = await openPage();
      await user.type(name, ' 2');
      const preview = await screen.findByRole('button', { name: 'Preview' });
      await waitFor(() =>
        expect(preview).not.toHaveAttribute('aria-disabled', 'true'),
      );

      await user.click(preview);
      await waitFor(() => expect(open).toHaveBeenCalledOnce());
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'preview:ready' },
          source: popup,
          origin: window.location.origin,
        }),
      );

      expect(open.mock.calls[0]?.[0]).toBe('/preview/');
      expect(post).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          type: 'preview:payload',
          protocolId: 'library-row-1',
          startStage: index,
          protocol: expect.objectContaining({
            stages: protocol.stages.map((each, at) =>
              at === index
                ? expect.objectContaining({
                    id: stage.id,
                    label: `${stage.label} 2`,
                  })
                : expect.objectContaining({ id: each.id, label: each.label }),
            ),
          }),
        }),
        window.location.origin,
      );
      expect(getProtocol(store.getState())?.stages[index]?.label).toBe(
        stage.label,
      );
    } finally {
      setActiveProtocolScope(null);
      open.mockRestore();
      frame.remove();
    }
  });
});
