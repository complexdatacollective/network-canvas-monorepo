import { describe, expect, it } from 'vitest';

import {
  type SectionDoc,
  contentHash,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  type CurrentProtocol,
  escapeMessageText,
  ProtocolObjectIdSchema,
} from '@codaco/protocol-validation';

import { type SectionSet, diffProtocolSections } from '../diff.ts';
import { sectionizeProtocol } from '../sectionize.ts';
import {
  BASE_CODEBOOK_IDS,
  BASE_PROTOCOL_IDS,
  baseProtocol,
  testVariableId,
} from './helpers.ts';

type Stage = CurrentProtocol['stages'][number];
type Variable = NonNullable<
  NonNullable<CurrentProtocol['codebook']['node']>[string]['variables']
>[string];
type Asset = NonNullable<CurrentProtocol['assetManifest']>[string];

const INFO_STAGE_ID = ProtocolObjectIdSchema.parse(
  '0f9c4a52-4d6e-4b0a-9f3e-2c8b7d1a6e40',
);

function sectionSetOf(sections: Record<string, SectionDoc>): {
  set: SectionSet;
  docs: Map<string, SectionDoc>;
} {
  const set: SectionSet = {};
  const docs = new Map<string, SectionDoc>();
  for (const [id, doc] of Object.entries(sections)) {
    const hash = contentHash(doc);
    set[id] = hash;
    docs.set(hash, doc);
  }
  return { set, docs };
}

function diffSections(
  a: Record<string, SectionDoc>,
  b: Record<string, SectionDoc>,
) {
  const left = sectionSetOf(a);
  const right = sectionSetOf(b);
  return diffProtocolSections(left.set, right.set, (hash) => {
    const doc = left.docs.get(hash) ?? right.docs.get(hash);
    if (doc === undefined) throw new Error(`no doc for ${hash}`);
    return doc;
  });
}

function diff(a: CurrentProtocol, b: CurrentProtocol) {
  return diffSections(sectionizeProtocol(a), sectionizeProtocol(b));
}

function nameGenerator(protocol: CurrentProtocol) {
  const stage = protocol.stages[0];
  if (stage?.type !== 'NameGenerator') {
    throw new Error('the base protocol opens with its name generator');
  }
  return stage;
}

function informationStage(label: Stage['label']): Stage {
  return {
    id: INFO_STAGE_ID,
    type: 'Information',
    label,
    content: { en: '# About this study\n\nWelcome.' },
  };
}

describe('diffProtocolSections', () => {
  it('reports nothing for identical content', () => {
    expect(diff(baseProtocol(), baseProtocol())).toEqual([]);
  });

  it('produces the canonical example: prompt text changed, variable added', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    nameGenerator(after).prompts[0]!.text = {
      en: 'Who do you spend time with?',
    };
    const person = after.codebook.node![BASE_CODEBOOK_IDS.person]!;
    person.variables = {
      ...person.variables,
      [testVariableId('close_friend')]: {
        name: 'close_friend',
        type: 'boolean',
      },
    };

    const changes = diff(before, after);
    expect(changes).toHaveLength(2);

    const stageChange = changes.find(
      (change) => change.kind === 'stage-changed',
    );
    expect(stageChange).toMatchObject({
      stageId: BASE_PROTOCOL_IDS.nameGenerator,
      stageType: 'NameGenerator',
      changes: [
        {
          path: ['prompts', BASE_PROTOCOL_IDS.namePrompt, 'text'],
          change: 'changed',
        },
      ],
    });

    const entityChange = changes.find(
      (change) => change.kind === 'entity-changed',
    );
    expect(entityChange).toMatchObject({
      entity: 'node',
      typeId: BASE_CODEBOOK_IDS.person,
      name: 'Person',
      changes: [],
      variables: [
        {
          variableId: testVariableId('close_friend'),
          name: 'close_friend',
          change: 'added',
        },
      ],
    });
  });

  it('reports an Information screen whose text changed at its content', () => {
    const before = baseProtocol();
    before.stages = [informationStage({ en: 'About' }), ...before.stages];
    const after = baseProtocol();
    after.stages = [informationStage({ en: 'About' }), ...after.stages];
    const screen = after.stages[0]!;
    if (screen.type !== 'Information') throw new Error('an Information stage');
    screen.content = { en: '# About this study\n\nWelcome back.' };

    expect(diff(before, after)).toMatchObject([
      {
        kind: 'stage-changed',
        stageId: INFO_STAGE_ID,
        stageType: 'Information',
        changes: [{ path: ['content'], change: 'changed' }],
      },
    ]);
  });

  it('reports stage add and remove with position and identity', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    after.stages = [
      after.stages[0]!,
      informationStage({ en: 'About this study' }),
      after.stages[1]!,
      after.stages[2]!,
    ];

    const added = diff(before, after);
    expect(added).toEqual([
      {
        kind: 'stage-added',
        stageId: INFO_STAGE_ID,
        stageType: 'Information',
        label: 'About this study',
        index: 1,
      },
    ]);

    const removed = diff(after, before);
    expect(removed).toEqual([
      {
        kind: 'stage-removed',
        stageId: INFO_STAGE_ID,
        stageType: 'Information',
        label: 'About this study',
      },
    ]);
  });

  it('shows a localized stage label as plain text in the default language', () => {
    const localization = { defaultLocale: 'fr', locales: ['en', 'fr'] };
    const before = baseProtocol();
    before.localization = localization;
    const after = baseProtocol();
    after.localization = localization;
    // In front of the finish stage, where a new stage goes.
    after.stages = [
      after.stages[0]!,
      after.stages[1]!,
      informationStage({
        en: 'About this study',
        fr: escapeMessageText("L'étude {pilote}"),
      }),
      after.stages[2]!,
    ];

    expect(diff(before, after)).toEqual([
      {
        kind: 'stage-added',
        stageId: INFO_STAGE_ID,
        stageType: 'Information',
        label: "L'étude {pilote}",
        index: 2,
      },
    ]);
    expect(diff(after, before)).toEqual([
      {
        kind: 'stage-removed',
        stageId: INFO_STAGE_ID,
        stageType: 'Information',
        label: "L'étude {pilote}",
      },
    ]);
  });

  it('passes over a blank translation', () => {
    const localization = { defaultLocale: 'fr', locales: ['de', 'en', 'fr'] };
    const before = baseProtocol();
    before.localization = localization;
    const after = baseProtocol();
    after.localization = localization;
    after.stages = [
      ...after.stages,
      informationStage({ de: ' ', en: 'About this study' }),
    ];

    expect(diff(before, after)).toMatchObject([
      { kind: 'stage-added', label: 'About this study' },
    ]);
  });

  it.each<{
    fallback: string;
    localization: { defaultLocale: string; locales: string[] };
    label: Record<string, string>;
    expected: string;
  }>([
    {
      fallback: 'a language closely related to the default',
      localization: {
        defaultLocale: 'pt-PT',
        locales: ['pt-PT', 'en', 'pt-BR'],
      },
      label: { 'en': 'About this study', 'pt-BR': 'Sobre o estudo' },
      expected: 'Sobre o estudo',
    },
    {
      fallback: 'the first language by tag, whatever the declared order',
      localization: { defaultLocale: 'fr', locales: ['fr', 'es', 'en'] },
      label: { es: 'Sobre este estudio', en: 'About this study' },
      expected: 'About this study',
    },
  ])('falls back to $fallback', ({ localization, label, expected }) => {
    const before = baseProtocol();
    before.localization = localization;
    const after = baseProtocol();
    after.localization = localization;
    after.stages = [...after.stages, informationStage(label)];

    expect(diff(before, after)).toMatchObject([
      { kind: 'stage-added', label: expected },
    ]);
  });

  it('shows a plain-string label from a stored schema-8 version as it is', () => {
    const settings = { name: 'Legacy', schemaVersion: 8 };
    const before = {
      settings,
      stageOrder: { stages: [] },
    };
    const after = {
      'settings': settings,
      'stageOrder': { stages: ['info1'] },
      'stage:info1': {
        id: 'info1',
        type: 'Information',
        label: 'About this study',
        title: 'About this study',
        items: [],
      },
    };

    expect(diffSections(before, after)).toEqual([
      {
        kind: 'stage-added',
        stageId: 'info1',
        stageType: 'Information',
        label: 'About this study',
        index: 0,
      },
    ]);
  });

  it('reports a pure reorder as exactly one stage-moved', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    after.stages = [after.stages[1]!, after.stages[0]!, after.stages[2]!];

    const changes = diff(before, after);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ kind: 'stage-moved' });
  });

  it('reports a prompt reorder that leaves every prompt unchanged', () => {
    const before = baseProtocol();
    nameGenerator(before).prompts = [
      { id: BASE_PROTOCOL_IDS.namePrompt, text: { en: 'Who do you know?' } },
      { id: BASE_PROTOCOL_IDS.secondPrompt, text: { en: 'Anyone else?' } },
    ];
    const after = baseProtocol();
    nameGenerator(after).prompts = [
      { id: BASE_PROTOCOL_IDS.secondPrompt, text: { en: 'Anyone else?' } },
      { id: BASE_PROTOCOL_IDS.namePrompt, text: { en: 'Who do you know?' } },
    ];

    const changes = diff(before, after);
    expect(changes).toEqual([
      {
        kind: 'stage-changed',
        stageId: BASE_PROTOCOL_IDS.nameGenerator,
        stageType: 'NameGenerator',
        changes: [{ path: ['prompts'], change: 'changed' }],
      },
    ]);
  });

  it('classifies a variable named after a prototype member', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    const person = after.codebook.node![BASE_CODEBOOK_IDS.person]!;
    // Annotated apart: a literal key named `constructor` is not contextually
    // typed by the record it is assigned to.
    const variable: Variable = {
      name: 'constructor',
      type: 'boolean',
    };
    person.variables = { ...person.variables, constructor: variable };

    const changes = diff(before, after);
    expect(changes).toEqual([
      {
        kind: 'entity-changed',
        entity: 'node',
        typeId: BASE_CODEBOOK_IDS.person,
        name: 'Person',
        changes: [],
        variables: [
          { variableId: 'constructor', name: 'constructor', change: 'added' },
        ],
      },
    ]);
  });

  it('classifies an asset named after a prototype member', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    const asset: Asset = {
      id: 'constructor',
      type: 'image',
      name: 'a.png',
      source: 'a.png',
    };
    after.assetManifest = { constructor: asset };

    expect(diff(before, after)).toEqual([
      {
        kind: 'assets-changed',
        added: ['constructor'],
        removed: [],
        changed: [],
      },
    ]);
  });

  it('describes a full reversal with the endpoints that moved', () => {
    const before = baseProtocol();
    const third = informationStage({ en: 'About this study' });
    before.stages = [before.stages[0]!, before.stages[1]!, third];
    const after = baseProtocol();
    after.stages = [third, before.stages[1]!, before.stages[0]!];

    const changes = diff(before, after);
    expect(changes).toEqual([
      {
        kind: 'stage-moved',
        stageId: BASE_PROTOCOL_IDS.nameGenerator,
        from: 0,
        to: 2,
      },
      { kind: 'stage-moved', stageId: INFO_STAGE_ID, from: 2, to: 0 },
    ]);
  });

  it('reports settings and asset changes', () => {
    const before = baseProtocol();
    before.assetManifest = {
      asset1: {
        id: 'asset1',
        type: 'image',
        name: 'a.png',
        source: 'a.png',
      },
    };

    const after = baseProtocol();
    after.description = 'Updated description';
    after.assetManifest = {
      asset2: {
        id: 'asset2',
        type: 'image',
        name: 'b.png',
        source: 'b.png',
      },
    };

    const changes = diff(before, after);
    expect(changes).toContainEqual({
      kind: 'settings-changed',
      changes: [{ path: ['description'], change: 'added' }],
    });
    expect(changes).toContainEqual({
      kind: 'assets-changed',
      added: ['asset2'],
      removed: ['asset1'],
      changed: [],
    });
  });

  it('reports an added layout', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    const travel = testVariableId('travel');
    after.codebook.layouts = {
      ...after.codebook.layouts,
      [travel]: { name: 'Travel' },
    };

    expect(diff(before, after)).toEqual([
      { kind: 'layout-added', layoutId: travel, name: 'Travel' },
    ]);
  });

  it('reports a removed and a renamed layout', () => {
    const before = baseProtocol();
    const travel = testVariableId('travel');
    before.codebook.layouts = {
      ...before.codebook.layouts,
      [travel]: { name: 'Travel' },
    };
    const after = baseProtocol();
    after.codebook.layouts = {
      [BASE_CODEBOOK_IDS.layoutPosition]: { name: 'Seating' },
    };

    const changes = diff(before, after);
    expect(changes).toHaveLength(2);
    expect(changes).toContainEqual({
      kind: 'layout-removed',
      layoutId: travel,
      name: 'Travel',
    });
    expect(changes).toContainEqual({
      kind: 'layout-changed',
      layoutId: BASE_CODEBOOK_IDS.layoutPosition,
      name: 'Seating',
      changes: [{ path: ['name'], change: 'changed' }],
    });
  });

  it('reports a change to the declared languages as a settings change', () => {
    const before = baseProtocol();
    const after = baseProtocol();
    after.localization = { defaultLocale: 'en', locales: ['en', 'fr'] };

    expect(diff(before, after)).toEqual([
      {
        kind: 'settings-changed',
        changes: [{ path: ['localization'], change: 'changed' }],
      },
    ]);
  });
});
