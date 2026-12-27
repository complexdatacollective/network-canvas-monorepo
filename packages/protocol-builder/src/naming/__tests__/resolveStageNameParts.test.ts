import { describe, expect, it } from 'vitest';

import { testTypeId } from '@codaco/protocol-builder-core/testing/testId';

import {
  resolveStageQualifier,
  resolveStageSubjectName,
} from '../resolveStageNameParts.ts';
import { stageNameLanguageOf } from '../stageNameLanguage.ts';

const PERSON = testTypeId('person');
const FRIENDSHIP = testTypeId('friendship');
const PET = testTypeId('pet');
const GHOST = testTypeId('ghost');

const languageOf = (defaultLocale: string) => {
  const language = stageNameLanguageOf({
    defaultLocale,
    locales: [defaultLocale],
  });
  if (language === undefined) throw new Error(`no wording in ${defaultLocale}`);
  return language;
};

const english = languageOf('en');

const nameByType: Record<string, string> = {
  [PERSON]: 'Person',
  [PET]: 'Pet',
  [FRIENDSHIP]: 'Friendship',
};
const resolveEntityName = (_entity: 'node' | 'edge', type: string) =>
  nameByType[type] ?? null;

describe('resolveStageSubjectName', () => {
  it('resolves a node subject', () => {
    expect(
      resolveStageSubjectName(
        { entity: 'node', types: [PERSON] },
        resolveEntityName,
      ),
    ).toBe('Person');
  });
  it('resolves an edge subject', () => {
    expect(
      resolveStageSubjectName(
        { entity: 'edge', type: FRIENDSHIP },
        resolveEntityName,
      ),
    ).toBe('Friendship');
  });
  it('returns null for a node subject that lists several known types', () => {
    expect(
      resolveStageSubjectName(
        { entity: 'node', types: [PERSON, PET] },
        resolveEntityName,
      ),
    ).toBeNull();
  });
  it('returns null for ego and for missing/unknown subjects', () => {
    expect(
      resolveStageSubjectName({ entity: 'ego' }, resolveEntityName),
    ).toBeNull();
    expect(resolveStageSubjectName(undefined, resolveEntityName)).toBeNull();
    expect(
      resolveStageSubjectName(
        { entity: 'node', types: [GHOST] },
        resolveEntityName,
      ),
    ).toBeNull();
  });
});

describe('resolveStageQualifier', () => {
  const resolvers = {
    resolveAssetType: () => null,
  };

  it('classifies name-generator panels by data source', () => {
    expect(
      resolveStageQualifier(
        {
          type: 'NameGenerator',
          panels: [{ dataSource: 'existing' }],
        },
        resolvers,
        english,
      )?.full,
    ).toBe('with Network Panels');
    expect(
      resolveStageQualifier(
        {
          type: 'NameGenerator',
          panels: [{ dataSource: 'roster-1' }],
        },
        resolvers,
        english,
      )?.full,
    ).toBe('with Roster Panels');
    expect(
      resolveStageQualifier(
        {
          type: 'NameGeneratorQuickAdd',
          panels: [{ dataSource: 'existing' }, { dataSource: 'roster-1' }],
        },
        resolvers,
        english,
      )?.full,
    ).toBe('with Panels');
    expect(
      resolveStageQualifier(
        { type: 'NameGenerator', panels: [] },
        resolvers,
        english,
      ),
    ).toBeNull();
  });

  it('lists Information asset media types via the manifest', () => {
    const r = {
      ...resolvers,
      resolveAssetType: (id: string) => (id === 'a1' ? 'video' : 'image'),
    };
    expect(
      resolveStageQualifier(
        {
          type: 'Information',
          shownAssets: ['a1'],
        },
        r,
        english,
      )?.full,
    ).toBe('with Video');
    // Media types are emitted in a canonical order (Image, Video, Audio), so
    // the same assets produce the same name regardless of the order the page shows them in.
    expect(
      resolveStageQualifier(
        {
          type: 'Information',
          shownAssets: ['a1', 'a2'],
        },
        r,
        english,
      )?.full,
    ).toBe('with Image & Video');
    expect(
      resolveStageQualifier(
        {
          type: 'Information',
          shownAssets: ['a2', 'a1'],
        },
        r,
        english,
      )?.full,
    ).toBe('with Image & Video');
    expect(
      resolveStageQualifier(
        {
          type: 'Information',
          shownAssets: [],
        },
        r,
        english,
      ),
    ).toBeNull();
  });

  it('qualifies a finish stage by its outcome, and says when it ends unasked', () => {
    expect(
      resolveStageQualifier(
        { type: 'FinishSession', mode: 'confirmation', outcome: 'completed' },
        resolvers,
        english,
      ),
    ).toEqual({ full: '(Completed)', summary: '(Completed)' });
    expect(
      resolveStageQualifier(
        { type: 'FinishSession', mode: 'automatic', outcome: 'terminated' },
        resolvers,
        english,
      ),
    ).toEqual({ full: '(Ended Early, Automatic)', summary: '(Ended Early)' });
    expect(
      resolveStageQualifier({ type: 'FinishSession' }, resolvers, english),
    ).toBeNull();
  });

  it('returns null for stage types without qualifiers', () => {
    expect(
      resolveStageQualifier({ type: 'Sociogram' }, resolvers, english),
    ).toBeNull();
  });
});

describe('a qualifier follows the language it is in', () => {
  const resolvers = { resolveAssetType: () => null };
  const media = (locale: string) => {
    const types: Record<string, string> = {
      a1: 'video',
      a2: 'image',
      a3: 'audio',
    };
    return resolveStageQualifier(
      {
        type: 'Information',
        shownAssets: ['a1', 'a2', 'a3'],
      },
      { resolveAssetType: (id: string) => types[id] ?? null },
      languageOf(locale),
    );
  };

  it('words panels in the default language', () => {
    expect(
      resolveStageQualifier(
        { type: 'NameGenerator', panels: [{ dataSource: 'roster-1' }] },
        resolvers,
        languageOf('es'),
      )?.full,
    ).toBe('con paneles de la lista');
  });

  it('lists every medium in the language, with its own conjunction', () => {
    expect(media('en')).toEqual({
      full: 'with Image, Video & Audio',
      summary: 'with Media',
    });
    expect(media('de')).toEqual({
      full: 'mit Bild, Video und Audio',
      summary: 'mit Medien',
    });
    expect(media('zh-Hans')).toEqual({
      full: '含图像、视频和音频',
      summary: '含多媒体',
    });
  });

  it('words how a finish stage ends in the language', () => {
    expect(
      resolveStageQualifier(
        { type: 'FinishSession', mode: 'automatic', outcome: 'completed' },
        resolvers,
        languageOf('fr'),
      ),
    ).toEqual({
      full: 'entretien terminé, sans demande de confirmation',
      summary: 'entretien terminé',
    });
    expect(
      resolveStageQualifier(
        { type: 'FinishSession', mode: 'automatic' },
        resolvers,
        languageOf('es'),
      ),
    ).toEqual({
      full: 'sin pedir confirmación',
      summary: 'sin pedir confirmación',
    });
  });
});
