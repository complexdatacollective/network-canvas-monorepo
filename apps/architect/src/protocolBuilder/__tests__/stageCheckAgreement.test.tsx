import { Toast } from '@base-ui/react/toast';
import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect } from 'react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { ProtocolBuilder } from '@codaco/protocol-builder/ProtocolBuilder';
import type {
  StageCheck,
  StageEditorActionContext,
} from '@codaco/protocol-builder/stage-editor-contract';
import StageEditor from '@codaco/protocol-builder/StageEditor';
import {
  type StagedCodebookStore,
  useStagedCodebookStore,
} from '@codaco/protocol-builder/state/stagedCodebook';
import {
  fixtureStageId,
  fixtureStageIds,
  fixtureTypeId,
  fixtureVariableId,
} from '@codaco/protocol-builder/testing/protocolFixture';
import { testId } from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  CurrentProtocolSchema,
  validateProtocol,
} from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import { ActionToolbarProvider } from '~/components/ProjectNav/ActionToolbar';
import { architectStageEditors } from '~/components/StageEditor/architectStageEditors';
import StageEditorChrome, {
  StageEditorHeader,
} from '~/components/StageEditor/StageEditorChrome';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

import { ArchitectEditorHostProvider } from '../ArchitectEditorHostProvider';
import type { ArchitectStore } from '../architectStore';
import { useArchitectClient } from '../useArchitectClient';

/**
 * The stage editor's one check against what Architect then stores.
 *
 * The check judges a protocol it assembles itself: the stage as the form
 * holds it, placed and pruned as a save would leave it. Architect's own
 * validation (`validateProtocolAsync`, which raises the Protocol Validation
 * Failed dialog) judges the protocol that the save actually left. The two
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

/** Hands the test the codebook changes the open editor is holding. */
function StagedHandle({
  onStaged,
}: Readonly<{ onStaged: (staged: StagedCodebookStore | undefined) => void }>) {
  const staged = useStagedCodebookStore();
  useLayoutEffect(() => {
    onStaged(staged);
  });
  return null;
}

const mount = (protocol: CurrentProtocol, stageId: string) => {
  const held: { check?: StageCheck; staged?: StagedCodebookStore } = {};
  const chrome = (context: StageEditorActionContext) => {
    held.check = context.check;
    return (
      <>
        <StagedHandle
          onStaged={(staged) => {
            held.staged = staged;
          }}
        />
        <StageEditorChrome
          formId={context.formId}
          readOnly={context.readOnly}
          sections={context.sections}
          problems={context.problems}
          check={context.check}
          elsewhere={context.elsewhere}
          history={context.history}
          outlineHost={null}
          onCancel={() => undefined}
        />
      </>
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
      <Toast.Provider>
        <ActionToolbarProvider>
          <ArchitectEditorHostProvider>
            <Editor store={store} />
          </ArchitectEditorHostProvider>
        </ActionToolbarProvider>
      </Toast.Provider>
    </Provider>,
  );
  return {
    store,
    check: () => {
      if (held.check === undefined) throw new Error('no editor is mounted');
      return held.check;
    },
    staged: () => {
      if (held.staged === undefined) throw new Error('no editor is mounted');
      return held.staged;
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

/**
 * The fixture with its Information stage showing a file that is not one of
 * the protocol's resources: a problem inside that stage, which a save of it
 * is refused for.
 */
const showingAMissingFile = (stageId: string): CurrentProtocol => ({
  ...fixture,
  stages: fixture.stages.map((stage) =>
    stage.id === stageId && stage.type === 'Information'
      ? { ...stage, content: { [LANGUAGE]: '![A map](asset:missing-file)' } }
      : stage,
  ),
});

const MISSING_FILE =
  /This document shows a file that is not one of the protocol's resources/;

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('the check and what Architect stores', () => {
  it.each(fixtureStageIds())(
    'agree about the fixture stage %s',
    async (stageId) => {
      const { store, check } = mount(fixture, stageId);
      const label = storedStage(store, stageId)?.label ?? '';

      await rename(' 2');
      // The result for exactly the draft on screen, as Preview asks for it.
      const result = await check().settle();
      expect(result.accepted).toBe(true);
      const judged = result.preview?.protocol.stages[result.preview.stageIndex];

      await userEvent.click(await finishedEditing());

      await waitFor(() =>
        expect(storedStage(store, stageId)?.label).toBe(`${label} 2`),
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
    const { store, check } = mount(showingAMissingFile(stageId), stageId);

    await rename(' 2');
    const result = await check().settle();
    expect(result.accepted).toBe(false);
    const before = getProtocol(store.getState());

    await userEvent.click(await finishedEditing());

    await waitFor(() => expect(check().getSnapshot().reporting).toBe(true));
    expect(getProtocol(store.getState())).toBe(before);
  });
});

describe('a save refused for problems in the stage and elsewhere', () => {
  const PERSON = fixtureTypeId('node', 'person');
  const CONTACT_TYPE = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'contactType',
  );

  /**
   * Gives the people's contact type eleven options, as an options editor
   * would stage them. The fixture's Categorical Bin sorts people by it, and a
   * bin takes at most ten.
   */
  const stageElevenContactTypes = (staged: StagedCodebookStore) => {
    act(() => {
      staged.stage(
        sectionId({ kind: 'codebookNode', typeId: PERSON }),
        (document) => {
          const variables = document.variables as Record<string, SectionDoc>;
          const variable = variables[CONTACT_TYPE] ?? {};
          return {
            ...document,
            variables: {
              ...variables,
              [CONTACT_TYPE]: {
                ...variable,
                options: Array.from({ length: 11 }, (_, index) => ({
                  id: testId(`contact-type-${index}`),
                  value: `type${index}`,
                  label: { [LANGUAGE]: `Type ${index}` },
                })),
              },
            },
          };
        },
      );
    });
  };

  /**
   * The refusal above the fields says what is wrong in this stage first, then
   * the sentence that introduces the problems elsewhere, then a list of those
   * problems only.
   */
  it('names the problems in the stage, then introduces and lists the problems elsewhere', async () => {
    const stageId = fixtureStageId('information-1');
    const { store, staged } = mount(showingAMissingFile(stageId), stageId);
    const before = getProtocol(store.getState());

    await rename(' 2');
    stageElevenContactTypes(staged());
    await userEvent.click(await finishedEditing());

    const lead = await screen.findByText(
      'Your changes to this stage would cause the following problem in another part of the protocol, so the stage was not saved.',
    );
    const refusal = lead.closest('[role="alert"]');
    if (!(refusal instanceof HTMLElement)) {
      throw new Error(
        'the introduction is not in the refusal above the fields',
      );
    }
    const inTheStage = within(refusal).getByText(MISSING_FILE);
    const lists = within(refusal).queryAllByRole('list');
    const elsewhere = lists.at(-1);
    if (elsewhere === undefined) throw new Error('the refusal has no list');

    expect(inTheStage.compareDocumentPosition(lead)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(lead.compareDocumentPosition(elsewhere)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(lead.closest('li')).toBeNull();
    expect(elsewhere.contains(inTheStage)).toBe(false);
    expect(
      within(elsewhere)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([expect.stringMatching(/^Stage \d+: Categorical Bin/)]);
    expect(getProtocol(store.getState())).toBe(before);
  });
});
