import { configureStore } from '@reduxjs/toolkit';
import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  type Panel as PanelType,
  type Stage,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../../__tests__/testIds';
import type { usePassphrase } from '../../../Anonymisation/usePassphrase';

type Passphrase = ReturnType<typeof usePassphrase>;

const externalDataMock = vi.fn();

vi.mock('../../../../hooks/useExternalData', () => ({
  default: (...args: unknown[]) => externalDataMock(...args),
}));

// getStageSubject returns the stage subject; getPanelNodes returns a selector.
// The component calls useStageSelector several times, so dispatch by the
// selector ref.
const PERSON_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('name');
const stageSubject = { entity: 'node', type: PERSON_TYPE };
const panelNodesSelector = vi.fn();
const stageVariables: Record<string, unknown> = {};

vi.mock('../../../../hooks/useStageSelector', () => ({
  useStageSelector: (selector: unknown) => {
    if (selector === panelNodesSelector) return panelNodesSelector();
    if (selector === 'getCodebookVariablesForSubjectType') {
      return stageVariables;
    }
    return stageSubject;
  },
}));

vi.mock('../../../../selectors/session', () => ({
  getStageSubject: 'getStageSubject',
}));

vi.mock('../../../../selectors/protocol', () => ({
  getCodebookVariablesForSubjectType: 'getCodebookVariablesForSubjectType',
}));

const passphraseState = { unlocked: false };
const requirePassphrase = vi.fn();

vi.mock('../../../Anonymisation/usePassphrase', async () => {
  const { runtimeMessages } = await import('../../../../i18n/runtimeMessages');
  return {
    usePassphrase: (): Passphrase => ({
      unlocked: passphraseState.unlocked,
      passphraseChosen: true,
      lockedNotice: runtimeMessages.protectedAnswersLocked,
      unlock: vi.fn<Passphrase['unlock']>(),
      submitPassphrase: vi.fn<Passphrase['submitPassphrase']>(),
      requirePassphrase,
      showPassphrasePrompter: false,
    }),
  };
});

vi.mock('../../../../selectors/name-generator', () => ({
  getPanelNodes: () => panelNodesSelector,
}));

// NodeList pulls in heavy dnd/collection machinery; stub it to a marker that
// reports the number of items it was asked to render.
vi.mock('../../../../components/NodeList', () => ({
  default: ({
    items,
    disabledKeys,
    renderItem,
  }: {
    items: NcNode[];
    disabledKeys?: string[];
    renderItem?: (
      node: NcNode,
      itemProps: { ref: () => undefined },
    ) => React.ReactNode;
  }) => (
    <>
      <div
        data-testid="node-list"
        data-disabled-keys={disabledKeys ? disabledKeys.join(',') : undefined}
      >
        {items.length}
      </div>
      {renderItem &&
        items.map((item) => (
          <div key={item[entityPrimaryKeyProperty]}>
            {renderItem(item, { ref: () => undefined })}
          </div>
        ))}
    </>
  ),
}));

vi.mock('../ExternalNodeItem', () => ({
  default: ({ node, nodeNumber }: { node: NcNode; nodeNumber?: number }) => (
    <div data-testid="external-node-item">
      {`${node[entityPrimaryKeyProperty]}: ${nodeNumber}`}
    </div>
  ),
}));

import { StageDynamicValues } from '../../../../dynamicValues/DynamicValueScope';
import { TestProtocolLocalization } from '../../../__tests__/TestProtocolLocalization';
import NodePanel from '../NodePanel';

const externalPanelConfig: PanelType = {
  id: testId('panel-1'),
  title: { en: 'External Panel' },
  dataSource: 'asset-1',
  columnMapping: [
    { column: 'Name', variable: asEntityAttributeReference(NAME_VAR) },
  ],
};

const makeNode = (id: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type: PERSON_TYPE,
});

const renderPanel = (disableDragging = false) =>
  render(
    <TestProtocolLocalization>
      <NodePanel
        panelConfig={externalPanelConfig}
        disableDragging={disableDragging}
        accepts={[]}
        panelNumber={0}
        minimize={false}
        onDrop={vi.fn()}
        onUpdate={vi.fn()}
        id="panel-1"
      />
    </TestProtocolLocalization>,
  );

describe('NodePanel external-data status handling', () => {
  beforeEach(() => {
    panelNodesSelector.mockReturnValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  // The first frame of every external panel, before the effect that reads the
  // asset has run. Rendering the (empty) list here shows the participant a
  // panel with nothing in it, which is a claim about the researcher's data
  // made before any of it has been looked at.
  it('renders a loading indicator before the read has started', () => {
    externalDataMock.mockReturnValue({
      externalData: null,
      status: { state: 'idle' },
    });

    renderPanel();

    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByTestId('node-list')).toBeNull();
  });

  it('renders a loading indicator while external data is loading', () => {
    externalDataMock.mockReturnValue({
      externalData: null,
      status: { state: 'loading' },
    });

    renderPanel();

    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByTestId('node-list')).toBeNull();
  });

  it('renders an error message when external data fails to load', () => {
    externalDataMock.mockReturnValue({
      externalData: null,
      status: { state: 'error', error: new Error('Unknown asset id: xyz') },
    });

    renderPanel();

    expect(screen.getByText(/External data could not be loaded/i)).toBeTruthy();
    expect(screen.queryByTestId('node-list')).toBeNull();
    // Error UI must be visibly distinct from a successfully-loaded empty panel.
    expect(screen.queryByText('Loading…')).toBeNull();
  });

  it('renders the node list once external data has loaded successfully', () => {
    const rows = [makeNode('a'), makeNode('b')];
    externalDataMock.mockReturnValue({
      externalData: rows,
      status: { state: 'ready' },
    });
    panelNodesSelector.mockReturnValue(rows);

    renderPanel();

    const list = screen.getByTestId('node-list');
    expect(list.textContent).toBe('2');
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(screen.queryByText(/External data could not be loaded/i)).toBeNull();
  });

  it("reads the panel's data file through the panel's column mapping", () => {
    externalDataMock.mockReturnValue({
      externalData: null,
      status: { state: 'loading' },
    });

    renderPanel();

    expect(externalDataMock).toHaveBeenCalledWith(
      'asset-1',
      expect.anything(),
      externalPanelConfig.columnMapping,
    );
  });

  it('numbers each row by its position in the data file', () => {
    const rows = [makeNode('a'), makeNode('b')];
    externalDataMock.mockReturnValue({
      externalData: rows,
      status: { state: 'ready' },
    });
    panelNodesSelector.mockReturnValue(rows);

    renderPanel();

    expect(
      screen
        .getAllByTestId('external-node-item')
        .map((item) => item.textContent),
    ).toEqual(['a: 1', 'b: 2']);
  });

  it('keeps each row’s number when an earlier row has been added', () => {
    const rows = [makeNode('a'), makeNode('b'), makeNode('c')];
    externalDataMock.mockReturnValue({
      externalData: rows,
      status: { state: 'ready' },
    });
    // `b` is in the network now, so the panel no longer lists it.
    panelNodesSelector.mockReturnValue([rows[0], rows[2]]);

    renderPanel();

    expect(
      screen
        .getAllByTestId('external-node-item')
        .map((item) => item.textContent),
    ).toEqual(['a: 1', 'c: 3']);
  });
});

describe('NodePanel node limit enforcement', () => {
  const rows = [makeNode('a'), makeNode('b')];

  beforeEach(() => {
    externalDataMock.mockReturnValue({
      externalData: rows,
      status: { state: 'ready' },
    });
    panelNodesSelector.mockReturnValue(rows);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('leaves panel nodes draggable when the node limit has not been reached', () => {
    renderPanel();

    expect(
      screen.getByTestId('node-list').getAttribute('data-disabled-keys'),
    ).toBeNull();
  });

  it('disables every panel node once the node limit has been reached', () => {
    renderPanel(true);

    expect(
      screen.getByTestId('node-list').getAttribute('data-disabled-keys'),
    ).toBe('a,b');
  });
});

describe('NodePanel external data with encrypted values', () => {
  const rows: NcNode[] = [
    {
      [entityPrimaryKeyProperty]: 'a',
      [entityAttributesProperty]: { [NAME_VAR]: 'Alice' },
      type: PERSON_TYPE,
    },
  ];

  beforeEach(() => {
    stageVariables[NAME_VAR] = { name: 'name', type: 'text', encrypted: true };
    externalDataMock.mockReturnValue({
      externalData: rows,
      status: { state: 'ready' },
    });
    panelNodesSelector.mockReturnValue(rows);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    delete stageVariables[NAME_VAR];
    passphraseState.unlocked = false;
  });

  it('asks for the passphrase and holds the rows back until one is entered', () => {
    renderPanel();

    expect(requirePassphrase).toHaveBeenCalled();
    expect(screen.queryByTestId('node-list')).toBeNull();
    expect(screen.getByText(/enter your passphrase/i)).toBeTruthy();
  });

  it('offers the rows once the passphrase has been entered', () => {
    passphraseState.unlocked = true;

    renderPanel();

    expect(requirePassphrase).not.toHaveBeenCalled();
    expect(screen.getByTestId('node-list').textContent).toBe('1');
  });
});

describe('NodePanel title with a dynamic value', () => {
  beforeEach(() => {
    externalDataMock.mockReturnValue({
      externalData: [],
      status: { state: 'ready' },
    });
    panelNodesSelector.mockReturnValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('marks the value out, isolates it and announces it', () => {
    const store = configureStore({
      reducer: {
        protocol: () => ({
          codebook: {
            ego: { variables: { [NAME_VAR]: { name: 'name', type: 'text' } } },
          },
        }),
        session: () => ({
          network: {
            ego: { [entityAttributesProperty]: { [NAME_VAR]: 'Ada' } },
          },
        }),
      },
    });
    const stage = { id: 'stage', type: 'NameGenerator' } as unknown as Stage;
    const name = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: NAME_VAR,
    });

    render(
      <Provider store={store}>
        <TestProtocolLocalization>
          <StageDynamicValues stage={stage}>
            <NodePanel
              panelConfig={{
                ...externalPanelConfig,
                title: {
                  en: `{${name}, select, missing {People} other {People {${name}} knows}}`,
                },
              }}
              disableDragging={false}
              accepts={[]}
              panelNumber={0}
              minimize={false}
              onDrop={vi.fn()}
              onUpdate={vi.fn()}
              id="panel-1"
            />
          </StageDynamicValues>
        </TestProtocolLocalization>
      </Provider>,
    );

    const heading = screen.getByRole('heading', { level: 3 });
    expect(heading).toHaveAccessibleName('People Ada knows');
    const value = heading.querySelector('[data-dynamic-value] bdi');
    expect(value?.textContent).toBe('Ada');
  });
});
