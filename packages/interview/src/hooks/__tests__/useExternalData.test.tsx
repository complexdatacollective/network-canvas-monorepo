import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asEntityAttributeReference } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

const onRequestAsset = vi.fn<(assetId: string) => Promise<string>>();
const parseExternalNetworkAsset = vi.fn();
// Stable identity: this is an effect dependency, so a new function per render
// would re-run the read forever.
const captureException = vi.fn();

const contractHandlers = { onRequestAsset };

vi.mock('../../contract/context', () => ({
  useContractHandlers: () => contractHandlers,
}));

vi.mock('../../analytics/useTrack', () => ({
  useCaptureException: () => captureException,
}));

vi.mock('../../contract/rosterData', () => ({
  parseExternalNetworkAsset: (...args: unknown[]) =>
    parseExternalNetworkAsset(...args),
}));

vi.mock('../../store/modules/protocol', () => ({
  getAssetManifest: 'getAssetManifest',
  getCodebook: 'getCodebook',
}));

const assetManifest: Record<
  string,
  { assetId: string; name: string; source?: string }
> = {
  'asset-1': { assetId: 'asset-1', name: 'roster.csv', source: 'roster.csv' },
};

// Both results must keep a stable identity: they are effect dependencies, and
// a fresh object per render would re-run the read forever.
const codebook = {};

vi.mock('react-redux', () => ({
  useSelector: (selector: unknown) =>
    selector === 'getAssetManifest' ? assetManifest : codebook,
}));

import { testTypeId, testVariableId } from '../../__tests__/testIds';
import { InterviewQueryClientProvider } from '../../contexts/InterviewQueryClientProvider';
import useExternalData, { type ExternalDataStatus } from '../useExternalData';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const AGE = testVariableId('age');

const MAPPING = [
  { column: 'Name', variable: asEntityAttributeReference(NAME) },
];

function withQueryClient(children: ReactNode) {
  return (
    <InterviewQueryClientProvider protocolKey="test-protocol">
      {children}
    </InterviewQueryClientProvider>
  );
}

const SUBJECT = { entity: 'node', type: PERSON } as const;

const makeNode = (id: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type: PERSON,
});

type Observation = { state: ExternalDataStatus['state']; hasData: boolean };

function observe(dataSource: string) {
  const observations: Observation[] = [];

  function Probe() {
    const { externalData, status } = useExternalData(
      dataSource,
      SUBJECT,
      MAPPING,
    );
    observations.push({
      state: status.state,
      hasData: externalData !== null,
    });
    return null;
  }

  render(withQueryClient(<Probe />));
  return observations;
}

beforeEach(() => {
  onRequestAsset.mockReset();
  parseExternalNetworkAsset.mockReset();
  captureException.mockClear();
});

/**
 * The states a roster or panel passes through are what its interface tells the
 * participant. Collapsing "not started" into "loaded" is how a roster came to
 * report an empty list on its first frame — a statement about the researcher's
 * data, made before anything had been read.
 */
describe('useExternalData reports where the read has got to', () => {
  it('is loading from its first render, before the read has settled', () => {
    onRequestAsset.mockReturnValue(new Promise(() => undefined));

    const observations = observe('asset-1');

    expect(observations[0]).toEqual({ state: 'loading', hasData: false });
  });

  it('is idle for a source that is not external', () => {
    const observations = observe('existing');

    expect(observations.at(-1)).toEqual({ state: 'idle', hasData: false });
    expect(onRequestAsset).not.toHaveBeenCalled();
  });

  it("never reports one source's data as another's", async () => {
    assetManifest['asset-2'] = {
      assetId: 'asset-2',
      name: 'other.csv',
      source: 'other.csv',
    };
    const nodes = [makeNode('a')];
    onRequestAsset.mockImplementation((assetId) =>
      assetId === 'asset-1'
        ? Promise.resolve('blob:roster')
        : new Promise(() => undefined),
    );
    parseExternalNetworkAsset.mockResolvedValue(nodes);

    const observations: Observation[] = [];
    function Probe({ dataSource }: { dataSource: string }) {
      const { externalData, status } = useExternalData(
        dataSource,
        SUBJECT,
        MAPPING,
      );
      observations.push({
        state: status.state,
        hasData: externalData !== null,
      });
      return null;
    }
    const { rerender } = render(
      withQueryClient(<Probe dataSource="asset-1" />),
    );
    await waitFor(() => {
      expect(observations.at(-1)).toEqual({ state: 'ready', hasData: true });
    });

    const switchedAt = observations.length;
    rerender(withQueryClient(<Probe dataSource="asset-2" />));

    // From the first render with the new source, the first source's data is
    // gone and the new source is loading; its read never settles here.
    expect(observations.slice(switchedAt)).not.toHaveLength(0);
    for (const observation of observations.slice(switchedAt)) {
      expect(observation).toEqual({ state: 'loading', hasData: false });
    }
    delete assetManifest['asset-2'];
  });

  it('never claims to be ready without the data', async () => {
    const nodes = [makeNode('a'), makeNode('b')];
    onRequestAsset.mockResolvedValue('blob:roster');
    parseExternalNetworkAsset.mockResolvedValue(nodes);

    const observations = observe('asset-1');

    await waitFor(() => {
      expect(observations.at(-1)?.state).toBe('ready');
    });
    for (const observation of observations) {
      if (observation.state === 'ready') expect(observation.hasData).toBe(true);
    }
    // And it did pass through loading, so "ready" was earned rather than
    // being the initial value under another name.
    expect(observations.map((o) => o.state)).toContain('loading');
  });

  it('reports an unknown asset as an error, not as an empty list', async () => {
    const observations = observe('asset-missing');

    await waitFor(() => {
      expect(observations.at(-1)?.state).toBe('error');
    });
    expect(observations.map((o) => o.state)).not.toContain('ready');
    expect(onRequestAsset).not.toHaveBeenCalled();
  });

  it('reports a failed read as an error, not as an empty list', async () => {
    onRequestAsset.mockRejectedValue(new Error('asset unavailable'));

    const observations = observe('asset-1');

    await waitFor(() => {
      expect(observations.at(-1)?.state).toBe('error');
    });
    expect(observations.map((o) => o.state)).not.toContain('ready');
    expect(captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'asset unavailable' }),
      { feature: 'external-data' },
    );
  });
});

describe('useExternalData reads the columns that the mapping names', () => {
  it('passes the mapping to the parse', async () => {
    onRequestAsset.mockResolvedValue('blob:roster');
    parseExternalNetworkAsset.mockResolvedValue([makeNode('a')]);

    const observations = observe('asset-1');

    await waitFor(() => {
      expect(observations.at(-1)?.state).toBe('ready');
    });
    expect(parseExternalNetworkAsset).toHaveBeenCalledWith(
      expect.objectContaining({ columnMapping: MAPPING }),
    );
  });

  it('reads the file again when the mapping changes', async () => {
    onRequestAsset.mockResolvedValue('blob:roster');
    parseExternalNetworkAsset.mockResolvedValue([makeNode('a')]);
    const wider = [
      ...MAPPING,
      { column: 'Age', variable: asEntityAttributeReference(AGE) },
    ];

    const states: ExternalDataStatus['state'][] = [];
    function Probe({ mapping }: { mapping: typeof wider }) {
      const { status } = useExternalData('asset-1', SUBJECT, mapping);
      states.push(status.state);
      return null;
    }
    const { rerender } = render(withQueryClient(<Probe mapping={MAPPING} />));
    await waitFor(() => {
      expect(states.at(-1)).toBe('ready');
    });

    rerender(withQueryClient(<Probe mapping={wider} />));

    await waitFor(() => {
      expect(parseExternalNetworkAsset).toHaveBeenLastCalledWith(
        expect.objectContaining({ columnMapping: wider }),
      );
    });
    expect(parseExternalNetworkAsset).toHaveBeenCalledTimes(2);
  });
});
