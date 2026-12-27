import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Variable,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { InterviewI18nProvider } from '../../i18n/InterviewI18nProvider';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  createEncryptionStore,
  NODE_TYPE,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import useSortedNodeList from '../useSortedNodeList';

const NAME = testVariableId('name');

const variables: Record<string, Variable> = {
  [NAME]: { name: 'name', type: 'text', component: 'Text' },
};

const named = (name: string): NcNode => ({
  [entityPrimaryKeyProperty]: name,
  type: NODE_TYPE,
  [entityAttributesProperty]: { [NAME]: name },
});

const nodes = [named('z'), named('ö'), named('a')];
const store = createEncryptionStore(nodes, undefined, variables);
const sortOrder = [
  {
    id: testId('sort-name'),
    property: asEntityAttributeReference(NAME),
    direction: 'asc' as const,
  },
];

const wrapperFor =
  (protocolLocale: string) =>
  ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <InterviewI18nProvider>
        <TestProtocolLocalization
          localization={{
            defaultLocale: protocolLocale,
            locales: [protocolLocale],
          }}
        >
          <CurrentStepProvider>{children}</CurrentStepProvider>
        </TestProtocolLocalization>
      </InterviewI18nProvider>
    </Provider>
  );

const names = (sorted: NcNode[]) =>
  sorted.map((node) => node[entityAttributesProperty][NAME]);

describe('useSortedNodeList', () => {
  it('alphabetises in the language the protocol is read in', () => {
    const swedish = renderHook(() => useSortedNodeList(nodes, sortOrder), {
      wrapper: wrapperFor('sv'),
    });
    expect(names(swedish.result.current)).toEqual(['a', 'z', 'ö']);

    const german = renderHook(() => useSortedNodeList(nodes, sortOrder), {
      wrapper: wrapperFor('de'),
    });
    expect(names(german.result.current)).toEqual(['a', 'ö', 'z']);
  });
});
