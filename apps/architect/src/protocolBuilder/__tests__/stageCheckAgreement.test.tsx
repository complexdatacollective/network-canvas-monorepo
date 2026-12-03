import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it } from 'vitest';

import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type {
  StageCheck,
  StageEditorActionContext,
} from '@codaco/protocol-builder/stage-editor-contract';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import {
  fixtureStageId,
  fixtureStageIds,
} from '@codaco/protocol-builder/testing/protocolFixture';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  validateProtocol,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { sectionId } from '@codaco/studio-sync/taxonomy';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import { architectStageEditors } from '~/components/StageEditor/architectStageEditors';
import StageEditorChrome, {
  StageEditorHeader,
} from '~/components/StageEditor/StageEditorChrome';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

import type { ArchitectStore } from '../architectStore';
import { useArchitectClient } from '../useArchitectClient';

/**
 * The stage editor's one check against what Architect then stores.
 *
 * The check judges a protocol it assembles itself: the stage as the form
 * holds it, placed and pruned as a save would leave it. Architect's own
 * validation (`validateProtocolAsync`, which raises the Misconfigured
 * Protocol dialog) judges the protocol that the save actually left. The two
 * have to agree, or a save the check accepted is refused afterwards, and the
 * researcher has no way back. So for every stage of the all-interfaces
 * fixture, saved through Architect's own host into its store: the check
 * accepts it, the stored protocol passes Architect's validation, and the
 * stored stage is exactly the stage the check judged. A draft the check
 * refuses leaves the store as it was.
 */
const PROTOCOL_ID = 'agreement-protocol';
const FORM_ID = 'agreement-form';
const LANGUAGE = 'en-US';

const fixture = CurrentProtocolSchema.parse(allInterfaces);

const mount = (protocol: CurrentProtocol, stageId: string) => {
  const held: { check?: StageCheck } = {};
  const chrome = (context: StageEditorActionContext) => {
    held.check = context.check;
    return (
      <StageEditorChrome
        formId={context.formId}
        readOnly={context.readOnly}
        sections={context.sections}
        problems={context.problems}
        check={context.check}
        elsewhere={context.elsewhere}
        outlineHost={null}
        onCancel={() => undefined}
      />
    );
  };
  const header = () => <StageEditorHeader stageId={stageId} />;
  function Editor({ store }: Readonly<{ store: ArchitectStore }>) {
    const { adapter } = useArchitectClient(store, 'Another tab');
    return (
      <ProtocolBuilder adapter={adapter} protocolId={PROTOCOL_ID}>
        <StageEditor
          target={{ sectionId: sectionId({ kind: 'stage', stageId }) }}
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
      <ActionToolbarProvider>
        <Editor store={store} />
      </ActionToolbarProvider>
    </Provider>,
  );
  return {
    store,
    check: () => {
      if (held.check === undefined) throw new Error('no editor is mounted');
      return held.check;
    },
  };
};

/** Renames the stage on screen, so there is a change to save. */
const rename = async (suffix: string) => {
  const name = await screen.findByRole('textbox', { name: 'Stage name' });
  await waitFor(() => expect(name).not.toHaveAttribute('readonly'));
  await userEvent.type(name, suffix);
};

const finishedEditing = () =>
  screen.findByRole('button', { name: 'Finished Editing' });

const storedStage = (store: ArchitectStore, stageId: string) =>
  getProtocol(store.getState())?.stages.find(({ id }) => id === stageId);

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('the check and what Architect stores', () => {
  it.each(fixtureStageIds())(
    'agree about the fixture stage %s',
    async (stageId) => {
      const { store, check } = mount(fixture, stageId);
      const label = storedStage(store, stageId)?.label[LANGUAGE] ?? '';

      await rename(' 2');
      // The result for exactly the draft on screen, as Preview asks for it.
      const result = await check().settle();
      expect(result.accepted).toBe(true);
      const judged = result.preview?.protocol.stages[result.preview.stageIndex];

      await userEvent.click(await finishedEditing());

      await waitFor(() =>
        expect(storedStage(store, stageId)?.label[LANGUAGE]).toBe(`${label} 2`),
      );
      const saved = getProtocol(store.getState());
      expect((await validateProtocol(saved, { draft: true })).success).toBe(
        true,
      );
      expect(storedStage(store, stageId)).toEqual(judged);
    },
    30_000,
  );

  it('leaves the store as it was for a draft the check refuses', async () => {
    const stageId = fixtureStageId('information-1');
    const protocol: CurrentProtocol = {
      ...fixture,
      stages: fixture.stages.map((stage) =>
        stage.id === stageId && stage.type === 'Information'
          ? {
              ...stage,
              content: { [LANGUAGE]: '![A map](asset:missing-file)' },
            }
          : stage,
      ),
    };
    const { store, check } = mount(protocol, stageId);

    await rename(' 2');
    const result = await check().settle();
    expect(result.accepted).toBe(false);
    const before = getProtocol(store.getState());

    await userEvent.click(await finishedEditing());

    await waitFor(() => expect(check().getSnapshot().reporting).toBe(true));
    expect(getProtocol(store.getState())).toBe(before);
  });
});
