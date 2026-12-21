import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  DEFAULT_NODE_LABEL_WORDING,
  defaultNodeLabel,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import {
  suppliedInterfaceText,
  TestProtocolLocalization,
} from '../__tests__/TestProtocolLocalization';
import useItems from './useItems';

const PERSON_TYPE = testTypeId('person');
const NAME_VAR = testVariableId('name');
const sourceNodes = [
  {
    [entityPrimaryKeyProperty]: 'first-unnamed-item',
    type: PERSON_TYPE,
    [entityAttributesProperty]: {},
  },
  {
    [entityPrimaryKeyProperty]: 'named-item',
    type: PERSON_TYPE,
    [entityAttributesProperty]: { [NAME_VAR]: 'Zoë Álvarez' },
  },
  {
    [entityPrimaryKeyProperty]: 'second-unnamed-item',
    type: PERSON_TYPE,
    [entityAttributesProperty]: {},
  },
];
// The node type's Label is the starting Label, worded in English and in
// Spanish: the whole message, with its logic.
const typeDefinition = {
  ...nodeTypeFixture({
    name: 'person_internal',
    variables: {
      [NAME_VAR]: { name: 'name', type: 'text' },
    },
  }),
  ...defaultNodeLabel({
    en: DEFAULT_NODE_LABEL_WORDING.en,
    es: '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nodo {number}}}}}',
  }),
};

vi.mock('../../hooks/useExternalData', () => ({
  default: () => ({ externalData: sourceNodes, status: { state: 'ready' } }),
}));
vi.mock('../../hooks/useStageSelector', () => ({
  useStageSelector: (selector: () => unknown) => selector(),
}));
vi.mock('../../selectors/session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../selectors/session')>()),
  getNodeTypeDefinition: () => typeDefinition,
  getNetworkNodes: () => [],
}));
vi.mock('../../selectors/name-generator', () => ({
  getStageCardOptions: () => ({ additionalProperties: [] }),
}));

function RosterLabels() {
  const { items } = useItems({
    stage: {
      id: testId('stage'),
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
      panelTitle: { en: 'Available to add' },
      label: 'Authored stage',
      subject: { entity: 'node', types: [PERSON_TYPE] },
      dataSource: 'source',
      columnMapping: [
        { column: 'name', variable: asEntityAttributeReference(NAME_VAR) },
      ],
      prompts: [{ id: testId('prompt'), text: { en: 'Authored prompt' } }],
    },
    getNavigationHelpers: () => ({
      moveForward: () => {},
      moveBackward: () => {},
    }),
  });
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>{item.props.label}</li>
      ))}
    </ul>
  );
}

const bilingual = { defaultLocale: 'en', locales: ['en', 'es'] };
const interfaceText = suppliedInterfaceText(bilingual, [
  { type: 'NameGeneratorRoster' },
]);

const createRosterStore = () =>
  configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [],
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: bilingual,
        codebook: { node: { [PERSON_TYPE]: typeDefinition } },
        stages: [],
      } as never,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });

describe('roster card labels', () => {
  it('labels each card by its type’s Label, numbering one without a name by its place in the list, in the interview language', () => {
    const before = structuredClone(sourceNodes);
    const store = createRosterStore();
    const tree = (locale: string) => (
      <Provider store={store}>
        <InterviewI18nProvider>
          <TestProtocolLocalization
            localization={bilingual}
            locale={locale}
            interfaceText={interfaceText}
          >
            <RosterLabels />
          </TestProtocolLocalization>
        </InterviewI18nProvider>
      </Provider>
    );
    const labels = () =>
      screen.getAllByRole('listitem').map((item) => item.textContent);
    const { rerender } = render(tree('en'));
    expect(labels()).toEqual(['Node 1', 'Zoë Álvarez', 'Node 3']);
    rerender(tree('es'));
    expect(labels()).toEqual(['Nodo 1', 'Zoë Álvarez', 'Nodo 3']);
    expect(sourceNodes).toEqual(before);
    rerender(tree('en'));
    expect(labels()).toEqual(['Node 1', 'Zoë Álvarez', 'Node 3']);
  });
});
