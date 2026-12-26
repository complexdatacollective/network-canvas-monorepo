import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { STAGE_LABEL_MAX_LENGTH } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import {
  type ProtocolBuilderProtocolContext,
  protocolContextFromSections,
} from '../../protocol-context.ts';
import { proposeStageLabel } from '../proposeStageLabel.ts';

const PERSON = testTypeId('person');
const FRIENDSHIP = testTypeId('friendship');
const DIABETES = testVariableId('diabetes');
const ASTHMA = testVariableId('asthma');
const CLOSENESS = testVariableId('closeness');

const informationStage = (id: string, label: string): SectionDoc => ({
  id,
  type: 'Information',
  label,
  content: { en: label },
});

/**
 * A protocol context built the way a host produces one — from section
 * documents, through the package's own reader — rather than assembled by hand.
 * A proposal reads the codebook, the asset manifest and the stage order, and a
 * hand-built context could hold a shape no host can serve.
 */
const contextWith = (
  sections: Readonly<Record<string, SectionDoc>> = {},
  localization: Readonly<{ defaultLocale: string; locales: string[] }> = {
    defaultLocale: 'en',
    locales: ['en', 'es'],
  },
): ProtocolBuilderProtocolContext =>
  protocolContextFromSections({
    [sectionId({ kind: 'settings' })]: { localization },
    [sectionId({ kind: 'stageOrder' })]: { stages: [] },
    [sectionId({ kind: 'codebookNode', typeId: PERSON })]: withDefaultNodeLabel(
      {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [DIABETES]: {
            name: 'Diabetes',
            type: 'boolean',
          },
          [ASTHMA]: { name: 'Asthma', type: 'boolean' },
        },
      },
    ),
    [sectionId({ kind: 'codebookEdge', typeId: FRIENDSHIP })]: {
      name: 'Friendship',
      variables: {
        [CLOSENESS]: {
          name: 'Closeness',
          type: 'scalar',
        },
      },
    },
    ...sections,
  });

const ordered = (...stages: SectionDoc[]): Record<string, SectionDoc> => ({
  [sectionId({ kind: 'stageOrder' })]: {
    stages: stages.map((stage) => stage.id),
  },
  ...Object.fromEntries(
    stages.map((stage) => [
      sectionId({ kind: 'stage', stageId: String(stage.id) }),
      stage,
    ]),
  ),
});

describe('proposeStageLabel', () => {
  it('names a stage after its interface when nothing else is decided', () => {
    expect(
      proposeStageLabel(
        { id: testId('stage-1'), type: 'NameGenerator' },
        contextWith(),
      ),
    ).toBe('Form Name Generator');
  });

  it('refines the name from the subject the stage collects', () => {
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'NameGenerator',
          subject: { entity: 'node', types: [PERSON] },
        },
        contextWith(),
      ),
    ).toBe('Person Form Name Generator');
  });

  it('qualifies a name generator by where its panels draw their people from', () => {
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'NameGenerator',
          panels: [{ dataSource: 'existing' }, { dataSource: 'roster-asset' }],
        },
        contextWith(),
      ),
    ).toBe('Form Name Generator with Panels');
  });

  it('names a finish stage after how the interview ends there', () => {
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'FinishSession',
          mode: 'confirmation',
          outcome: 'completed',
        },
        contextWith(),
      ),
    ).toBe('Finish Screen (Completed)');
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'FinishSession',
          mode: 'automatic',
          outcome: 'ineligible',
        },
        contextWith(),
      ),
    ).toBe('Finish Screen (Ineligible, Automatic)');
  });

  it('qualifies an Information stage from the asset manifest', () => {
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'Information',
          shownAssets: ['asset-video', 'asset-image'],
        },
        contextWith({
          [sectionId({ kind: 'assets' })]: {
            'asset-video': {
              name: 'A film',
              type: 'video',
              source: 'film.mp4',
            },
            'asset-image': {
              name: 'A photo',
              type: 'image',
              source: 'photo.png',
            },
          },
        }),
      ),
    ).toBe('Information with Image & Video');
  });

  it('avoids a name another stage in the interview already has', () => {
    expect(
      proposeStageLabel(
        { id: testId('stage-new'), type: 'Information' },
        contextWith(
          ordered(informationStage(testId('stage-other'), 'Information')),
        ),
      ),
    ).toBe('Information #2');
    expect(
      proposeStageLabel(
        { id: testId('stage-new'), type: 'Information' },
        contextWith(
          ordered(informationStage(testId('stage-other'), 'About the study')),
        ),
      ),
    ).toBe('Information');
  });

  /**
   * A host that has already written the stage into the protocol would
   * otherwise have every proposal collide with the stage's own last accepted
   * name and come back suffixed ` #2`, then ` #3`.
   */
  it('does not collide a stage with the name it already holds', () => {
    expect(
      proposeStageLabel(
        { id: testId('stage-edited'), type: 'Information' },
        contextWith(
          ordered(
            informationStage(testId('stage-other'), 'Something else'),
            informationStage(testId('stage-edited'), 'Information'),
          ),
        ),
      ),
    ).toBe('Information');
  });
});

const inLanguage = (defaultLocale: string, locales = [defaultLocale]) => ({
  defaultLocale,
  locales,
});

describe('the language a proposal is in', () => {
  /** What a Sociogram is called, for an interface shown in `appLocale`. */
  const sociogramIn = (
    appLocale: string | undefined,
    defaultLocale: string,
    locales?: string[],
  ) =>
    proposeStageLabel(
      { id: testId('stage-1'), type: 'Sociogram' },
      contextWith({}, inLanguage(defaultLocale, locales)),
      appLocale,
    );

  // The name is not translated, so it is written for the researcher who reads
  // it, whatever language the participant reads.
  it('is the language the interface is shown in, not the protocol’s', () => {
    expect(sociogramIn('en', 'es')).toBe('Sociogram');
    expect(sociogramIn('zh-Hant', 'en')).toBe('社會關係圖');
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'NameGenerator',
          subject: { entity: 'node', types: [PERSON] },
        },
        contextWith({}, inLanguage('en', ['en', 'es'])),
        'es',
      ),
    ).toBe('Generador de nombres (con formularios): Person');
  });

  it('is the protocol’s default language when Network Canvas has no wording in the interface’s', () => {
    expect(sociogramIn('sw', 'es', ['es', 'en'])).toBe('Sociograma');
    // No interface language at all, for a caller that has none.
    expect(sociogramIn(undefined, 'es', ['es', 'en'])).toBe('Sociograma');
  });

  // A region of a language Network Canvas supplies is named from the language.
  it('is the same wording for a region of the language it supplies', () => {
    for (const [locale, name] of [
      ['es-ES', 'Sociograma'],
      ['es-MX', 'Sociograma'],
      ['pt', 'Sociograma'],
      ['zh-TW', '社會關係圖'],
      ['en-US', 'Sociogram'],
      ['en-GB', 'Sociogram'],
    ] as const) {
      expect(sociogramIn(undefined, locale), locale).toBe(name);
      expect(sociogramIn(locale, 'sw'), locale).toBe(name);
    }
  });

  it('is none at all when Network Canvas has wording in neither language', () => {
    for (const locale of ['sw', 'fa', 'hu']) {
      // The protocol also has English; only its DEFAULT language counts.
      expect(sociogramIn(locale, locale, [locale, 'en'])).toBeUndefined();
      expect(sociogramIn(undefined, locale, [locale, 'en'])).toBeUndefined();
    }
  });

  it('needs the interface’s language while the protocol’s are not known', () => {
    const context = protocolContextFromSections({
      [sectionId({ kind: 'stageOrder' })]: { stages: [] },
    });
    expect(context.localization).toBeUndefined();
    const stage = { id: testId('stage-1'), type: 'EgoForm' } as const;
    expect(proposeStageLabel(stage, context, 'en')).toBe('Ego Form');
    expect(proposeStageLabel(stage, context)).toBeUndefined();
  });

  it('words the qualifiers in that language too', () => {
    expect(
      proposeStageLabel(
        {
          id: testId('stage-1'),
          type: 'FinishSession',
          mode: 'automatic',
          outcome: 'terminated',
        },
        contextWith({}, inLanguage('de')),
      ),
    ).toBe(
      'Abschlussbildschirm – Interview vorzeitig beendet, ohne Bestätigungsabfrage',
    );
  });

  it('avoids a name already taken, in whatever language it was written', () => {
    const spanish = (label: string) =>
      proposeStageLabel(
        { id: testId('stage-new'), type: 'Information' },
        contextWith(ordered(informationStage(testId('stage-other'), label))),
        'es',
      );
    expect(spanish('información')).toBe('Información #2');
    expect(spanish('Information')).toBe('Información');
  });

  it('holds to the schema’s limit in the language, dropping the subject that does not fit', () => {
    const longName = 'Persona'.repeat(20);
    const context = protocolContextFromSections({
      [sectionId({ kind: 'settings' })]: {
        localization: inLanguage('es'),
      },
      [sectionId({ kind: 'stageOrder' })]: { stages: [] },
      [sectionId({ kind: 'codebookNode', typeId: PERSON })]:
        withDefaultNodeLabel({
          name: longName,
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {},
        }),
    });
    const label = proposeStageLabel(
      {
        id: testId('stage-1'),
        type: 'NameGenerator',
        subject: { entity: 'node', types: [PERSON] },
      },
      context,
    );
    expect(label).toBe('Generador de nombres (con formularios)');
    expect(label?.length).toBeLessThanOrEqual(STAGE_LABEL_MAX_LENGTH);
  });
});
