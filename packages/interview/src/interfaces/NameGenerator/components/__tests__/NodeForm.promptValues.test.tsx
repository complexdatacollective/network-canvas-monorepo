import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type Codebook,
  type Form as TForm,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../../contexts/CurrentStepContext';
import type { ProtocolPayload } from '../../../../contract/types';
import { writeSubmissionResult } from '../../../../forms/writeSubmissionResult';
import protocol from '../../../../store/modules/protocol';
import session, {
  addNode as addSessionNode,
  type SessionState,
} from '../../../../store/modules/session';
import ui from '../../../../store/modules/ui';
import type { StageProps } from '../../../../types';
import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import NodeForm from '../NodeForm';

vi.mock('../../../../hooks/useCelebrate', () => ({
  useCelebrate: () => vi.fn(),
}));

// jsdom lacks ResizeObserver; the dialog's ScrollArea observes its viewport.
class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
});

const NODE_TYPE = testTypeId('person');
const ANSWER = testVariableId('answer');
const GIVEN = testVariableId('given');
const FIELD_LABEL = 'Is this person close to you?';

const form: TForm = {
  title: { en: 'Add a person' },
  ...formOf([
    {
      id: testId('field-1'),
      variable: asEntityAttributeReference(ANSWER),
      prompt: { en: FIELD_LABEL },
    },
  ]),
};

// The prompt gives every new person `GIVEN: true`, and the form's one field
// must be the same as it.
const stage: StageProps<'NameGenerator'>['stage'] = {
  id: testId('name-generator-stage'),
  type: 'NameGenerator',
  label: { en: 'Add people' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  form,
  prompts: [
    {
      id: testId('prompt-1'),
      text: { en: 'Who do you know?' },
      additionalAttributes: [
        {
          id: testId('prompt-1-given'),
          variable: asEntityAttributeReference(GIVEN),
          value: true,
        },
      ],
    },
  ],
};

const codebook: Codebook = {
  node: {
    [NODE_TYPE]: nodeTypeFixture({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      icon: 'add-a-person',
      variables: {
        [ANSWER]: {
          name: 'Close',
          type: 'boolean',
          component: 'Boolean',
          validation: { sameAs: asEntityAttributeReference(GIVEN) },
        },
        [GIVEN]: { name: 'Named here', type: 'boolean' },
      },
    }),
  },
  edge: {},
  ego: { variables: {} },
};

const protocolPayload: ProtocolPayload = {
  id: 'protocol',
  hash: 'hash',
  importedAt: '2024-01-01T00:00:00.000Z',
  assets: [],
  name: 'Test protocol',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook,
  stages: [stage],
};

const emptySession: SessionState = {
  id: 'session',
  startTime: '2024-01-01T00:00:00.000Z',
  finishTime: null,
  exportTime: null,
  lastUpdated: '2024-01-01T00:00:00.000Z',
  network: {
    ego: {
      [entityPrimaryKeyProperty]: 'ego',
      [entityAttributesProperty]: {},
    },
    nodes: [],
    edges: [],
  },
};

function renderNodeForm() {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: { session: emptySession, protocol: protocolPayload },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

  render(
    <Provider store={store}>
      <TestProtocolLocalization>
        <CurrentStepProvider currentStep={0} onStepChange={vi.fn()}>
          <NodeForm
            selectedNode={null}
            form={form}
            disabled={false}
            onClose={vi.fn()}
            addNode={async (attributes) =>
              writeSubmissionResult(
                await store.dispatch(
                  addSessionNode({
                    type: NODE_TYPE,
                    attributeData: attributes,
                    currentStep: 0,
                  }),
                ),
              )
            }
          />
        </CurrentStepProvider>
      </TestProtocolLocalization>
    </Provider>,
  );

  return {
    stored: () =>
      store
        .getState()
        .session.network.nodes.map((node) => node[entityAttributesProperty]),
  };
}

describe('NodeForm compares its answers with the values that the prompt gives the new person', () => {
  it('refuses an answer that breaks a rule against a prompt value, as a quick-add field does', async () => {
    const { stored } = renderNodeForm();

    await userEvent.click(screen.getByRole('button', { name: 'Add a person' }));
    await screen.findByRole('dialog');

    // "No" is not the same as the prompt's `true`, so the form stays open and
    // nobody is added.
    await userEvent.click(screen.getByRole('radio', { name: 'No' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(
        screen.getByTestId(`${ANSWER}-field-error`),
      ).not.toBeEmptyDOMElement(),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(stored()).toEqual([]);

    // "Yes" is, so the person is added with the prompt's value.
    await userEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() =>
      expect(stored()).toEqual([{ [ANSWER]: true, [GIVEN]: true }]),
    );
  });
});
