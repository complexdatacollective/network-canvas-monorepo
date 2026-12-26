import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';

import { labelCollisionsOf } from '@codaco/protocol-builder-core/derived/issues';
import { DownloadRefusedError } from '@codaco/protocol-builder-core/download/bundleProtocol';
import { findDownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
import { testOptionId } from '@codaco/protocol-builder-core/testing/testId';
import ProtocolIssueList from '@codaco/protocol-builder/issues/ProtocolIssueList';
import {
  type CurrentProtocol,
  validateProtocol,
} from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { setActiveProtocolId } from '~/ducks/modules/app';
import { rootReducer } from '~/ducks/modules/root';
import { editProtocol } from '~/protocolBuilder/__tests__/editProtocol';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { getProtocol } from '~/selectors/protocol';
import { BUNDLED_TEMPLATES } from '~/templates';
import {
  templateTypeId,
  templateVariableId,
} from '~/templates/__tests__/templateCodebookIds';
import { bundleStoredProtocol } from '~/utils/downloadNetcanvas';

vi.mock('~/utils/assetUtils', () => ({
  getAssetById: vi.fn(() => Promise.resolve(new Blob(['asset']))),
}));

const template = BUNDLED_TEMPLATES.find(
  ({ id }) => id === 'eco-genetic-relationship-maps',
)?.protocol;

if (!template) throw new Error('Missing the eco-genetic template');
const PERSON = templateTypeId(template, 'node', 'Person');
const LIVING_STATUS = templateVariableId(
  template,
  { entity: 'node', typeName: 'Person' },
  'living_status',
);

const OPTIONS_PATH = [
  'codebook',
  'node',
  PERSON,
  'variables',
  LIVING_STATUS,
  'options',
] as const;

/**
 * A protocol in English, French and Spanish, written in English, with nothing
 * missing in French, whose living-status options are labelled `{ en: 'A', fr:
 * 'B' }` and `{ en: 'C', es: 'B' }`: different in every language while
 * English is the default. Made French's default, a Spanish reader sees the
 * first option's French label "B", which is the second option's Spanish one.
 */
const trilingual = (): CurrentProtocol => {
  const protocol = structuredClone(template);
  protocol.localization = { defaultLocale: 'en', locales: ['en', 'fr', 'es'] };
  // Every text with an English translation has a French one, so French can
  // be the default without leaving any text missing in it.
  const fill = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(fill);
      return;
    }
    if (typeof node !== 'object' || node === null) return;
    const record = node as Record<string, unknown>;
    const values = Object.values(record);
    if (
      typeof record.en === 'string' &&
      values.every((value) => typeof value === 'string')
    ) {
      record.fr ??= record.en;
      return;
    }
    values.forEach(fill);
  };
  fill(protocol.stages);
  fill(protocol.codebook);
  fill(protocol.interfaceText);
  const livingStatus =
    protocol.codebook.node?.[PERSON]?.variables?.[LIVING_STATUS];
  if (livingStatus?.type !== 'categorical') throw new Error('No options');
  const held = livingStatus.options;
  // Each option keeps the id the fixture gave it.
  const idOf = (value: string) =>
    held.find((option) => option.value === value)?.id ??
    testOptionId(LIVING_STATUS, value);
  livingStatus.options = [
    { id: idOf('living'), value: 'living', label: { en: 'A', fr: 'B' } },
    { id: idOf('deceased'), value: 'deceased', label: { en: 'C', es: 'B' } },
  ];
  return protocol;
};

const makeStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
  store.dispatch(setActiveProtocolId('protocol-1'));
  store.dispatch(setActiveProtocol(trilingual()));
  return store;
};

const current = (store: ReturnType<typeof makeStore>) => {
  const protocol = getProtocol(store.getState());
  if (!protocol) throw new Error('No protocol');
  return protocol;
};

const renderAlert = (store: ReturnType<typeof makeStore>) =>
  render(
    <Provider store={store}>
      <Router hook={memoryLocation({ path: '/protocol' }).hook}>
        <ArchitectEditorHostProvider>
          <ProtocolIssueList />
        </ArchitectEditorHostProvider>
      </Router>
    </Provider>,
  );

describe('a change of default language that makes two labels read the same', () => {
  it('starts from a protocol whose labels a participant can tell apart', async () => {
    const store = makeStore();
    expect(labelCollisionsOf(current(store))).toEqual([]);
    expect(
      await validateProtocol(current(store), { draft: true }),
    ).toMatchObject({ success: true });
  });

  it('is made, and leaves a protocol that can still be written', async () => {
    const store = makeStore();
    editProtocol(store, { type: 'setDefaultLocale', locale: 'fr' });

    const protocol = current(store);
    expect(protocol.localization.defaultLocale).toBe('fr');
    expect(
      (await validateProtocol(protocol, { draft: true })).error?.issues,
    ).toBeUndefined();
  });

  it('is listed as an issue naming the attribute, both labels and the language', () => {
    const store = makeStore();
    editProtocol(store, { type: 'setDefaultLocale', locale: 'fr' });
    renderAlert(store);

    expect(screen.getByText('Some labels are the same')).toBeVisible();
    expect(
      screen.getByText(
        'Options 1 and 2 of the attribute “living_status” have the same label in Spanish: “B” and “B”.',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Edit the translations into Spanish' }),
    ).toHaveAttribute('href', '/protocol/localization?table=open&language=es');
  });

  it('stops the protocol being downloaded', async () => {
    const store = makeStore();
    editProtocol(store, { type: 'setDefaultLocale', locale: 'fr' });
    const protocol = current(store);

    expect(findDownloadRefusal(protocol)).toEqual({ kind: 'labelCollisions' });
    await expect(bundleStoredProtocol(protocol)).rejects.toBeInstanceOf(
      DownloadRefusedError,
    );
  });

  it('clears once one of the two labels is changed', async () => {
    const store = makeStore();
    editProtocol(store, { type: 'setDefaultLocale', locale: 'fr' });
    renderAlert(store);
    expect(screen.getByText('Some labels are the same')).toBeVisible();

    act(() => {
      editProtocol(store, {
        type: 'setLocalizedStrings',
        updates: [
          {
            path: [...OPTIONS_PATH, 1, 'label'],
            value: { en: 'C', es: 'D' },
          },
        ],
      });
    });

    expect(labelCollisionsOf(current(store))).toEqual([]);
    expect(screen.queryByText('Some labels are the same')).toBeNull();
    expect(findDownloadRefusal(current(store))).toBeNull();
    await expect(bundleStoredProtocol(current(store))).resolves.toBeInstanceOf(
      Blob,
    );
  });
});
