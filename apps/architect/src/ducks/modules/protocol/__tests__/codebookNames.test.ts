import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import developmentProtocol from '@codaco/protocols/development';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import {
  createTypeAsync,
  updateTypeAsync,
} from '~/ducks/modules/protocol/codebook';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

const PERSON = 'person_node_type';

const makeStore = () => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });

  store.dispatch(
    protocolActions.setActiveProtocol(
      structuredClone(developmentProtocol) as unknown as CurrentProtocol,
    ),
  );

  return store;
};

type Store = ReturnType<typeof makeStore>;

describe('type names', () => {
  const typeNames = (store: Store) =>
    Object.values(getProtocol(store.getState())?.codebook.node ?? {}).map(
      ({ name }) => name,
    );

  it('saves a new type name in any script, trimmed and composed', async () => {
    const store = makeStore();

    await store
      .dispatch(
        createTypeAsync({
          entity: 'node',
          configuration: { name: ' amigo cercano ' },
        }),
      )
      .unwrap();
    await store
      .dispatch(
        createTypeAsync({
          entity: 'node',
          configuration: { name: 'Colle\u0300gue' },
        }),
      )
      .unwrap();
    await store
      .dispatch(
        createTypeAsync({ entity: 'node', configuration: { name: '友人' } }),
      )
      .unwrap();

    expect(typeNames(store)).toEqual(
      expect.arrayContaining(['amigo cercano', 'Collègue', '友人']),
    );
  });

  it('saves a renamed type trimmed and composed', async () => {
    const store = makeStore();

    await store
      .dispatch(
        updateTypeAsync({
          entity: 'node',
          type: PERSON,
          configuration: { name: ' Colle\u0300gue ' },
        }),
      )
      .unwrap();

    expect(getProtocol(store.getState())?.codebook.node?.[PERSON]?.name).toBe(
      'Collègue',
    );
  });
});
