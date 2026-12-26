import { configureStore } from '@reduxjs/toolkit';
import { render, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { ArchitectEditorHostProvider } from '~/protocolBuilder/ArchitectEditorHostProvider';
import { developmentProtocol } from '~/templates/development-protocol';

vi.mock('~/utils/activeProtocolScope', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/activeProtocolScope')>()),
  getActiveProtocolScope: () => 'protocol-1',
}));

vi.mock('~/utils/assetUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/assetUtils')>()),
  getUnresolvedAssetIds: async () => [],
  getAssetById: async (id: string) => ({
    id,
    name: `${id}.png`,
    data: new Blob([id], { type: 'image/png' }),
  }),
}));

import Timeline from '../Timeline';

const renderTimeline = (protocol: CurrentProtocol) => {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });
  store.dispatch(protocolActions.setActiveProtocol(protocol));
  return render(
    <Provider store={store}>
      <ArchitectEditorHostProvider>
        <Timeline />
      </ArchitectEditorHostProvider>
    </Provider>,
  );
};

/** A stage of the development protocol with this type. */
const stageOfType = <T extends CurrentProtocol['stages'][number]['type']>(
  type: T,
) => {
  const stage = developmentProtocol.stages.find(
    (candidate): candidate is typeof candidate & { type: T } =>
      candidate.type === type,
  );
  if (!stage) throw new Error(`the development protocol has no ${type}`);
  return structuredClone(stage);
};

describe('the pictures on the timeline', () => {
  it('draw each stage in the color of the node type that it collects', () => {
    const stage = stageOfType('NameGenerator');
    const [nodeType] = stage.subject.types;
    const { codebook } = developmentProtocol;
    const definition = nodeType && codebook.node?.[nodeType];
    if (!definition) throw new Error('the stage collects no known node type');

    const { container } = renderTimeline({
      ...developmentProtocol,
      codebook: {
        ...codebook,
        node: {
          ...codebook.node,
          [nodeType]: { ...definition, color: 'node-color-seq-6' },
        },
      },
      stages: [stage],
    });

    expect(
      container
        .querySelector<SVGElement>(
          'svg[data-interface="NameGenerator"] [style]',
        )
        ?.style.getPropertyValue('--illustration-node-0'),
    ).toBe('var(--node-6)');
  });

  it('show the image that a canvas has as its background', async () => {
    const { container } = renderTimeline({
      ...developmentProtocol,
      assetManifest: {
        map: { type: 'image', name: 'Map', source: 'map.png' },
      },
      stages: [{ ...stageOfType('Sociogram'), background: { image: 'map' } }],
    });

    await waitFor(() =>
      expect(
        container
          .querySelector('svg[data-interface="Sociogram"] image')
          ?.getAttribute('href'),
      ).toBe(`data:image/png;base64,${btoa('map')}`),
    );
  });
});
