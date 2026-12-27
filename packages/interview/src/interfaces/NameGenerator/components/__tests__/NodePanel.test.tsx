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

vi.mock('../../../../hooks/useStageSelector', () => ({
  useStageSelector: (selector: unknown) => {
    if (selector === panelNodesSelector) return panelNodesSelector();
    return stageSubject;
  },
}));

vi.mock('../../../../selectors/session', () => ({
  getStageSubject: 'getStageSubject',
}));

vi.mock('../../../../selectors/name-generator', () => ({
  getPanelNodes: () => panelNodesSelector,
}));

// NodeList pulls in heavy dnd/collection machinery; stub it to a marker that
// reports the number of items it was asked to render, and draws each item
// labelled by the Node number it was given for it.
vi.mock('../../../../components/NodeList', () => ({
  default: ({
    items,
    disabledKeys,
    nodeNumbers,
    renderItem,
  }: {
    items: NcNode[];
    disabledKeys?: string[];
    nodeNumbers?: ReadonlyMap<string, number>;
    renderItem?: (
      node: NcNode,
      itemProps: { ref: () => undefined },
      label: string,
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
            {renderItem(
              item,
              { ref: () => undefined },
              String(nodeNumbers?.get(item[entityPrimaryKeyProperty])),
            )}
          </div>
        ))}
    </>
  ),
}));

vi.mock('../ExternalNodeItem', () => ({
  default: ({ node, label }: { node: NcNode; label: string }) => (
    <div data-testid="external-node-item">
      {`${node[entityPrimaryKeyProperty]}: ${label}`}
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

const renderPanel = (isNodeDisabled: (node: NcNode) => boolean = () => false) =>
  render(
    <TestProtocolLocalization>
      <NodePanel
        panelConfig={externalPanelConfig}
        isNodeDisabled={isNodeDisabled}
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

  it('disables every panel node the stage says may not be added', () => {
    renderPanel(() => true);

    expect(
      screen.getByTestId('node-list').getAttribute('data-disabled-keys'),
    ).toBe('a,b');
  });

  it('disables only the panel nodes the stage says may not be added', () => {
    renderPanel((node) => node[entityPrimaryKeyProperty] === 'b');

    expect(
      screen.getByTestId('node-list').getAttribute('data-disabled-keys'),
    ).toBe('b');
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
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: {
            ego: { variables: { [NAME_VAR]: { name: 'name', type: 'text' } } },
          },
        }),
        session: () => ({
          network: {
            ego: { [entityAttributesProperty]: { [NAME_VAR]: 'Ada' } },
          },
        }),
        ui: () => ({
          today: '2026-12-24',
          stageDate: '2026-12-24',
          localePreference: null,
          requestedLocales: [],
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
              isNodeDisabled={() => false}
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
