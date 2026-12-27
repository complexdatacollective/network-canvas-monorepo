import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import {
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '@codaco/app-i18n/messages';
import { categoricalDynamicAttribute } from '@codaco/protocol-builder-core/testing/categoricalDynamicAttribute';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { EditorHostProvider } from '../../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../../testing/memoryEditorHost.tsx';
import type { FixTextEdit } from '../describeFix.ts';
import { useFixEditContexts } from '../fixEditText.tsx';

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
    const host = createMemoryEditorHost({ protocol });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <EditorHostProvider host={host}>{children}</EditorHostProvider>
    );

    const { result } = renderHook(() => useFixEditContexts([edit]), {
      wrapper,
    });

    expect(result.current[edit.path]).toBe(
      `Dynamic attribute › ${FSI}${ARABIC_NICKNAME}${PDI} › Option 1 label`,
    );
  });
});
