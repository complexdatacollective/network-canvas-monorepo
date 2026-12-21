import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import FormStoreProvider from '@codaco/fresco-ui/form/store/formStoreProvider';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  CurrentProtocolSchema,
  dynamicValueNameFor,
  ProtocolObjectIdSchema,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';

import TranslationTable from '../TranslationTable';

const PERSON = testTypeId('person');
const CLOSE = testVariableId('close');
const NAME = testVariableId('name');
const LAYOUT = testId('layout');
const CLOSE_ENOUGH = testId('condition/close');
const IF = dynamicValueNameFor({
  kind: 'condition',
  conditionId: CLOSE_ENOUGH,
});

const protocol = CurrentProtocolSchema.parse({
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en', 'fr'] },
  assetManifest: {},
  codebook: {
    node: {
      [PERSON]: {
        name: 'person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        ...defaultNodeLabel(englishNodeLabelWording()),
        variables: {
          [CLOSE]: { name: 'close', type: 'boolean' },
          [NAME]: { name: 'name', type: 'text' },
        },
      },
    },
    edge: {},
    ego: { variables: {} },
    layouts: { [LAYOUT]: { name: 'layout' } },
  },
  stages: [
    {
      id: ProtocolObjectIdSchema.parse('5b0c2a4e-1f7d-4c3a-8e9b-0a1b2c3d4e11'),
      type: 'NetworkComposer',
      label: 'Network',
      layout: LAYOUT,
      background: { concentricCircles: 4 },
      conditions: {
        [CLOSE_ENOUGH]: {
          about: 'node',
          rules: [
            {
              id: testId('rule/close'),
              type: 'node',
              options: {
                type: PERSON,
                attribute: CLOSE,
                operator: 'EXACTLY',
                value: true,
              },
            },
          ],
        },
      },
      nodes: [
        {
          id: testId('entry'),
          subject: { entity: 'node', type: PERSON },
          label: { en: 'Person', fr: 'Personne' },
          quickAdd: NAME,
          form: {
            fields: [
              {
                id: testId('field'),
                variable: CLOSE,
                component: 'Boolean',
                label: {
                  en: `{${IF}, select, true {Still close?} other {Close?}}`,
                },
              },
            ],
          },
        },
      ],
    },
    {
      id: ProtocolObjectIdSchema.parse('5b0c2a4e-1f7d-4c3a-8e9b-0a1b2c3d4e12'),
      type: 'FinishSession',
      mode: 'confirmation',
      outcome: 'completed',
      label: 'Finish',
      content: { en: 'Finish', fr: 'Fin' },
      finishedContent: { en: 'Done', fr: 'Terminé' },
      finishLabel: { en: 'Finish', fr: 'Fin' },
      finishConfirmation: { en: 'Finish?', fr: 'Fin ?' },
      finishFailed: { en: 'Failed', fr: 'Échec' },
    },
  ],
});

describe('TranslationTable: an “If” in a Network Composer node entry’s form', () => {
  // A Network Composer has no stage subject: its conditions are asked of the
  // node types its node entries add, so a node rule names the type and the
  // attribute it compares.
  it('describes a node rule by the names of its node type and attribute', async () => {
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    store.dispatch(setActiveProtocol(structuredClone(protocol)));
    render(
      <Provider store={store}>
        <FormStoreProvider>
          <TranslationTable onSaved={vi.fn()} onCancel={vi.fn()} />
        </FormStoreProvider>
      </Provider>,
    );
    const user = userEvent.setup();

    const cell = screen.getByRole('button', { name: /Question English$/ });
    const row = cell.closest('td');
    await user.click(cell);

    expect(
      await screen.findAllByText(
        'If: person where close is exactly equal to true',
      ),
    ).not.toHaveLength(0);
    expect(row).not.toHaveTextContent(PERSON);
  });
});
