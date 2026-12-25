import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { interfaceTextShownBy } from '@codaco/interview/supplied-wording';
import { createEmptyProtocol } from '@codaco/protocol-builder-core/empty-protocol';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { useProtocolIssues } from '@codaco/protocol-builder/issues/useProtocolIssues';
import {
  asEntityAttributeReference,
  createDefaultFinishSessionStage,
  type CurrentProtocol,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';
import { createFakeClient } from '~/lib/protocol-editing/testing/createFakeClient';
import type { Issue } from '~/lib/protocol-editing/viewModels';

import { renderInWorkspace } from '../../_shell/__tests__/renderInWorkspace';
import { useIssues } from '../useIssues';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/protocols/study/draft/overview',
  useRouter: () => ({}),
}));
vi.mock('~/actions/locale', () => ({ updateLocale: vi.fn() }));
vi.mock('~/actions/draftSummary', () => ({ readDraftSummary: vi.fn() }));

type Stage = CurrentProtocol['stages'][number];

const protocolWith = (
  change: Partial<CurrentProtocol> = {},
): CurrentProtocol => ({
  ...createEmptyProtocol({ name: 'Study' }),
  ...change,
});

const PERSON = testTypeId('person');
const CATEGORY = testVariableId('category');
const LAYOUT = testVariableId('layout');
const finish = createDefaultFinishSessionStage({
  id: testId('finish'),
  localization: { defaultLocale: 'en', locales: ['en'] },
});

const codebookWith = (
  labels: [string, string],
): CurrentProtocol['codebook'] => ({
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      ...defaultNodeLabel(englishNodeLabelWording()),
      shape: { default: 'circle' },
      variables: {
        [CATEGORY]: {
          name: 'Category',
          type: 'categorical',
          component: 'CheckboxGroup',
          options: labels.map((label, index) => ({
            id: testOptionId(CATEGORY, `${index}`),
            label: { en: label },
            value: `${index}`,
          })),
        },
      },
    },
  },
  layouts: { [LAYOUT]: { name: 'Seating' } },
});

const form: Stage = {
  id: testId('form'),
  type: 'AlterForm',
  label: 'Form',
  subject: { entity: 'node', types: [PERSON] },
  form: {
    content: { en: `![](field:${testId('field')})` },
    fields: [
      {
        id: testId('field'),
        variable: asEntityAttributeReference(CATEGORY),
        prompt: { en: 'Answer' },
      },
    ],
  },
};
const bin: Stage = {
  id: testId('bin'),
  type: 'CategoricalBin',
  label: 'Bins',
  subject: { entity: 'node', types: [PERSON] },
  prompts: [
    {
      id: testId('prompt'),
      text: { en: 'Sort' },
      variable: asEntityAttributeReference(CATEGORY),
    },
  ],
};
const narrative: Stage = {
  id: testId('narrative'),
  type: 'Narrative',
  label: 'Narrative',
  subject: { entity: 'node', types: [PERSON] },
  background: { concentricCircles: 4 },
  presets: [{ id: testId('preset'), label: { en: 'Seating' }, layout: LAYOUT }],
};

/** A protocol in Swahili, in which Network Canvas has no wording. */
const swahili = (written: {
  finishText: boolean;
  builtInWording: boolean;
}): CurrentProtocol => {
  const stage: Stage = {
    ...createDefaultFinishSessionStage({
      id: testId('finish'),
      localization: { defaultLocale: 'sw', locales: ['sw'] },
    }),
    ...(written.finishText && {
      content: { sw: 'Asante' },
      finishedContent: { sw: 'Mwisho' },
    }),
    ...(written.builtInWording && {
      finishLabel: { sw: 'Maliza' },
      finishConfirmation: { sw: 'Maliza?' },
      finishFailed: { sw: 'Hitilafu' },
    }),
  };
  const protocol = protocolWith({
    localization: { defaultLocale: 'sw', locales: ['sw'] },
    stages: [stage],
  });
  if (!written.builtInWording) return protocol;
  const interfaceText: Record<string, Record<string, { sw: string }>> = {};
  for (const { group, key } of interfaceTextShownBy(protocol)) {
    (interfaceText[group] ??= {})[key] = { sw: 'Maneno' };
  }
  return { ...protocol, interfaceText };
};

const bothLanguages: CurrentProtocol['localization'] = {
  defaultLocale: 'en',
  locales: ['en', 'fr'],
};
const chooser: Stage = {
  id: testId('chooser'),
  type: 'LanguageChooser',
  label: 'Language',
};

/** The issues in short, and how many the shared Issues panel lists. */
const read = (protocol: CurrentProtocol) => {
  const seen: { issues: readonly Issue[]; count: number } = {
    issues: [],
    count: 0,
  };
  const Probe = () => {
    const issues = useIssues();
    const { count } = useProtocolIssues();
    Object.assign(seen, { issues, count });
    return null;
  };
  const client = createFakeClient({ protocol });
  renderInWorkspace(<Probe />, { client });
  return { seen, preferences: client.host('draft').preferences };
};

beforeEach(() => vi.clearAllMocks());

describe('the issues of the draft', () => {
  it.each<[string, CurrentProtocol, Partial<Issue>[]]>([
    ['nothing', protocolWith(), []],
    [
      'missing text of the finish stage, before a missing fallback language',
      swahili({ finishText: false, builtInWording: false }),
      [
        {
          id: 'defaultLanguage',
          place: { page: 'stage', stageId: testId('finish') },
        },
      ],
    ],
    [
      'missing built-in wording, before a missing fallback language',
      swahili({ finishText: true, builtInWording: false }),
      [
        {
          id: 'defaultLanguage',
          place: {
            page: 'translations',
            missing: { kind: 'language', locale: 'sw' },
          },
        },
      ],
    ],
    [
      'a missing fallback language',
      swahili({ finishText: true, builtInWording: true }),
      [{ id: 'defaultLanguage', place: { page: 'languages' } }],
    ],
    [
      'equal labels',
      protocolWith({ codebook: codebookWith(['Friend', 'Friend']) }),
      [{ id: 'labels' }],
    ],
    [
      'the Mapbox key for tests, which is also not used',
      protocolWith({
        assetManifest: {
          key: { type: 'apikey', name: 'Key', value: TESTING_MAPBOX_TOKEN },
        },
      }),
      [{ id: 'mapboxKey' }, { id: 'unusedResources' }],
    ],
    [
      'a variable with and without validation',
      protocolWith({
        codebook: codebookWith(['Friend', 'Family']),
        stages: [form, bin, finish],
      }),
      [{ id: 'variableRoles' }],
    ],
    [
      'a layout without positions',
      protocolWith({
        codebook: codebookWith(['Friend', 'Family']),
        stages: [narrative, finish],
      }),
      [{ id: 'layouts' }],
    ],
    [
      'missing translations',
      protocolWith({
        localization: bothLanguages,
        stages: [chooser, { ...finish, content: { en: 'Thank you' } }],
      }),
      [{ id: 'missingTranslations' }],
    ],
    [
      'no language chooser',
      protocolWith({
        localization: bothLanguages,
        stages: [{ ...finish, content: { en: 'Thank you' } }],
      }),
      [{ id: 'missingTranslations' }, { id: 'languageChooser' }],
    ],
  ])('are the ones in the Issues panel: %s', (_name, protocol, expected) => {
    const { seen } = read(protocol);
    expect(seen.issues).toEqual(
      expected.map((issue) => expect.objectContaining(issue)),
    );
    expect(seen.count).toBe(expected.length);
  });

  it('leave out the notes that are dismissed, as the Issues panel does', () => {
    const { seen, preferences } = read(
      protocolWith({
        localization: bothLanguages,
        stages: [{ ...finish, content: { en: 'Thank you' } }],
      }),
    );
    act(() => preferences.dismissLanguageChooserNote());
    expect(seen.issues.map(({ id }) => id)).toEqual(['missingTranslations']);
    expect(seen.count).toBe(1);

    act(() => preferences.dismissMissingTranslations(1000));
    expect(seen).toEqual({ issues: [], count: 0 });
  });
});
