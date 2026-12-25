import { configureStore } from '@reduxjs/toolkit';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '@codaco/app-i18n/messages';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { setActiveProtocol } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import type { FixTextEdit } from '~/protocolReview/describeFix';
import { categoricalDynamicAttribute } from '~/templates/__tests__/categoricalDynamicAttribute';

import { useFixEditContexts } from '../fixEditText';

const PERSON = testTypeId('person');
const NICKNAME = testVariableId('nickname');
// Its full stop belongs at the end of the Arabic name, on its left.
const ARABIC_NICKNAME = 'اللقب.';

const protocol = {
  name: 'Study',
  schemaVersion: 9,
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {},
        ...categoricalDynamicAttribute({
          id: NICKNAME,
          name: ARABIC_NICKNAME,
          options: [
            {
              id: testId('option/friend'),
              value: 'friend',
              label: { en: 'Friend' },
            },
            {
              id: testId('option/relative'),
              value: 'relative',
              label: { en: 'Relative' },
            },
          ],
          rule: {
            id: testId('rule/friend'),
            type: 'node',
            options: { type: PERSON, operator: 'EXISTS' },
          },
          about: 'node',
        }),
      },
    },
    edge: {},
    ego: { variables: {} },
  },
  stages: [],
} as unknown as CurrentProtocol;

const textPath = [
  'codebook',
  'node',
  PERSON,
  'dynamicAttributes',
  NICKNAME,
  'options',
  0,
  'label',
];

const edit: FixTextEdit = {
  kind: 'text',
  path: `/${textPath.join('/')}/en`,
  now: 'Friend',
  after: 'Close friend',
  locale: 'en',
  otherTranslations: [],
  markdown: false,
  singleLine: true,
  textPath,
  editable: true,
};

describe('the heading over an edit of a fix', () => {
  it('isolates each step of the name of the text, in an English interface', () => {
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware({ serializableCheck: false }),
    });
    store.dispatch(setActiveProtocol(protocol));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <Provider store={store}>{children}</Provider>
    );

    const { result } = renderHook(() => useFixEditContexts([edit]), {
      wrapper,
    });

    expect(result.current[edit.path]).toBe(
      `Dynamic attribute › ${FSI}${ARABIC_NICKNAME}${PDI} › Option 1 label`,
    );
  });
});
