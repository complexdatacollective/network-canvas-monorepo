import { get, set } from 'es-toolkit/compat';
import { describe, expect, it } from 'vitest';

import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  dynamicValueNameFor,
  type InterfaceTextUpdate,
  type LocalizationDeclaration,
  optionCaseKey,
  validateProtocol,
} from '@codaco/protocol-validation';
import base from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import { newStageFields } from '../../../interfaces/templates.ts';
import { isStageType, STAGE_TYPES } from '../../../stage-types.ts';
import { SHARED_WORDING_PATH } from '../../../stageDocument.ts';
import {
  NOTHING_STAGED,
  type StagedCodebook,
} from '../../../state/stagedCodebook.ts';
import { sectionsFromProtocol } from '../../../testing/host/sectionsFromProtocol.ts';
import { readMessage } from '../../../testing/i18n.ts';
import { stageAsSaved } from '../../stageAsSaved.ts';
import { checkStageDraft, type StageCheckVerdict } from '../checkStageDraft.ts';
import { standingProblems } from '../standingProblems.ts';

/**
 * The one check that Preview, the list of problems and Save read, judged on
 * the all-interfaces protocol: every rule the protocol states refuses a draft
 * that breaks it, anchored where the researcher can act on it, and a problem
 * outside the open stage refuses only when the draft causes it.
 *
 * The cases are those of the investigation that found Preview and Save
 * judging a stage by two different checks.
 */

type Json = Record<string, unknown>;
type Path = readonly (string | number)[];

const isJson = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const clone = (): Json => structuredClone(base);

/** The value at `path` in a protocol no schema has checked. */
const at = (protocol: Json, path: Path): unknown => get(protocol, [...path]);

/** Writes `value` at `path`, as a researcher's edit (or a stored document) would. */
const put = (protocol: Json, path: Path, value: unknown): void => {
  set(protocol, [...path], value);
};

const stagesOf = (protocol: Json): unknown[] => {
  const { stages } = protocol;
  if (!Array.isArray(stages)) throw new Error('the protocol has no stages');
  return stages;
};

const PERSON = 'f7a9fa56-4b42-57df-865a-ea1fc6569f42';
const FAMILY_MEMBER = 'd2904722-c463-5fe3-8f6d-032114d8ed55';
const GENDER_IDENTITY = '619462a8-74c2-5d6a-88c4-db0179409f69';
const RELATIONSHIP = 'd7a3e732-a445-58b9-9293-58a01d3fcf19';
const HIGHLIGHTED = 'c5612235-bc7e-5f25-bf5f-ecaa548db445';
const CONTACT_TYPE = 'c85d3510-7891-5c8d-a5c3-78129528cd29';
const EGO_NAME = '63dd79a3-4154-52ad-b515-fb3cc8d24811';
const FN = '0b7c3c3e-5d2a-4c1e-9d3e-2f6a1b0c9d01';
const COND = '0b7c3c3e-5d2a-4c1e-9d3e-2f6a1b0c9d02';
const MISSING = (n: number) =>
  `0b7c3c3e-5d2a-4c1e-9d3e-2f6a1b0c9d${String(n).padStart(2, '0')}`;

const INFORMATION = 2;
const NAME_GENERATOR = 3;
const QUICK_ADD = 4;
const ROSTER = 5;
const SOCIOGRAM = 6;
const CATEGORICAL_BIN = 11;
const ALTER_FORM = 12;
const FAMILY_PEDIGREE = 15;
const NARRATIVE_PEDIGREE = 16;

const stage = (index: number, ...path: Path): Path => [
  'stages',
  index,
  ...path,
];

const localizationOf = (protocol: Json): LocalizationDeclaration => {
  const localization = at(protocol, ['localization']);
  const defaultLocale = at(protocol, ['localization', 'defaultLocale']);
  const locales = at(protocol, ['localization', 'locales']);
  if (
    !isJson(localization) ||
    typeof defaultLocale !== 'string' ||
    !Array.isArray(locales)
  ) {
    throw new Error('the protocol declares no languages');
  }
  return { defaultLocale, locales: locales.map(String) };
};

type CheckOptions = Readonly<{
  /** The stored protocol, when it differs from the draft's protocol. */
  stored?: Json;
  staged?: StagedCodebook;
  wording?: readonly InterfaceTextUpdate[];
  fieldVerdicts?: Readonly<Record<string, readonly string[]>>;
  stageNumbers?: boolean;
  creation?: Readonly<{ position?: number }>;
}>;

/**
 * Checks stage `stageIndex` of `draft` as the editor would with it open: the
 * stored protocol is `options.stored` (the fixture by default), and the open
 * stage is `draft`'s, as a save would write it.
 */
async function check(
  draft: Json,
  stageIndex: number,
  options: CheckOptions = {},
): Promise<StageCheckVerdict> {
  const stored = sectionsFromProtocol(options.stored ?? clone());
  const opened = stagesOf(draft)[stageIndex];
  if (!isJson(opened)) throw new Error(`no stage at ${stageIndex}`);
  const { id, type, ...rest } = opened;
  if (typeof id !== 'string' || !isStageType(type)) {
    throw new Error(`stage ${stageIndex} has no identity`);
  }
  const identity = { id, type };
  const localization = localizationOf(draft);
  const staged = options.staged ?? NOTHING_STAGED;
  return checkStageDraft({
    stored,
    identity,
    fields: stageAsSaved(identity, rest, { localization, staged }),
    wording: options.wording ?? [],
    staged,
    creation: options.creation,
    stageNumbers: options.stageNumbers,
    standing: await standingProblems(stored),
    fieldVerdicts: options.fieldVerdicts ?? {},
    localization,
  });
}

/** Checks a draft whose only change is in its open stage. */
const checkChanged = (
  stageIndex: number,
  mutate: (protocol: Json) => void,
  options: CheckOptions = {},
) => {
  const draft = clone();
  mutate(draft);
  return check(draft, stageIndex, options);
};

/** Checks the open stage of a stored protocol that is itself changed. */
const checkStored = (stageIndex: number, mutate: (protocol: Json) => void) => {
  const stored = clone();
  mutate(stored);
  return check(stored, stageIndex, { stored });
};

const paths = (verdict: StageCheckVerdict) =>
  verdict.stage.map((issue) => issue.path.join('.'));

const refused = (verdict: StageCheckVerdict) => {
  expect(verdict.status).toBe('checked');
  expect(verdict.accepted).toBe(false);
  expect(verdict.previewable).toBe(false);
  expect(verdict.preview).toBeUndefined();
};

const nodeValue = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });

/** `count` options shaped like `first`, each with an id from `prefix`. */
const optionsLike = (first: unknown, count: number, prefix: string) =>
  Array.from({ length: count }, (_, i) => ({
    ...(isJson(first) ? first : {}),
    id: `0b7c3c3e-5d2a-4c1e-9d3e-2f6a1b0c${prefix}${String(i).padStart(2, '0')}`,
    value: `opt${i}`,
    label: { 'en-US': `Option ${i}` },
  }));

const fieldIdAt = (protocol: Json, index: number): string =>
  String(at(protocol, stage(ALTER_FORM, 'form', 'fields', index, 'id')));

describe('the stored all-interfaces protocol', () => {
  it('is accepted and previewable at every stage, and previews that stage', async () => {
    const parsed = await validateProtocol(clone(), { draft: true });
    expect(parsed.success).toBe(true);
    for (const [index] of stagesOf(clone()).entries()) {
      const verdict = await check(clone(), index);
      expect({ index, accepted: verdict.accepted }).toEqual({
        index,
        accepted: true,
      });
      expect(verdict.previewable).toBe(true);
      expect(verdict.preview?.stageIndex).toBe(index);
      // The stored protocol, with the open stage as a save writes it (which
      // leaves out wording equal to Network Canvas's own).
      expect(verdict.preview?.protocol.stages.map(({ id }) => id)).toEqual(
        parsed.data?.stages.map(({ id }) => id),
      );
      expect(verdict.preview?.protocol.codebook).toEqual(parsed.data?.codebook);
      expect(verdict.standing).toBe(0);
    }
  });

  // Guards the control above: a stage the protocol refuses is not accepted.
  it('is refused once a stage loses its name', async () => {
    const verdict = await checkChanged(INFORMATION, (p) => {
      put(p, stage(INFORMATION, 'label'), {});
    });
    refused(verdict);
  });
});

describe('a rule only the whole protocol states refuses the open stage', () => {
  it.each([
    [
      'an asset block naming a missing asset',
      INFORMATION,
      (p: Json) => {
        put(p, stage(INFORMATION, 'content'), {
          'en-US': '# Welcome\n\n![](asset:gone-file)',
        });
      },
      'content.en-US',
    ],
    [
      'an asset block naming the wrong kind of asset',
      INFORMATION,
      (p: Json) => {
        put(p, stage(INFORMATION, 'content'), {
          'en-US': '# Welcome\n\n![](asset:roster_data)',
        });
      },
      'content.en-US',
    ],
    [
      'an asset block inside a quotation',
      INFORMATION,
      (p: Json) => {
        put(p, ['assetManifest', 'pic'], {
          name: 'Pic',
          type: 'image',
          source: 'p.png',
        });
        put(p, stage(INFORMATION, 'content'), {
          'en-US': '# Welcome\n\n> ![](asset:pic)',
        });
      },
      'content.en-US',
    ],
    [
      'a form naming a field it does not have',
      ALTER_FORM,
      (p: Json) => {
        put(p, stage(ALTER_FORM, 'form', 'content'), {
          'en-US': `![](field:${fieldIdAt(p, 0)})\n\n![](field:${fieldIdAt(p, 1)})\n\n![](field:${MISSING(95)})`,
        });
      },
      'form.content.en-US',
    ],
    [
      'a prompt with no wording',
      NAME_GENERATOR,
      (p: Json) => {
        put(p, stage(NAME_GENERATOR, 'prompts', 0, 'text'), {});
      },
      'prompts.0.text',
    ],
    [
      'wording in a language the protocol does not declare',
      INFORMATION,
      (p: Json) => {
        put(p, stage(INFORMATION, 'content'), {
          'en-US': '# Welcome\n\nWelcome to this interview.',
          'fr': '# Bienvenue',
        });
      },
      'content.fr',
    ],
    [
      'a function reading a deleted attribute',
      NAME_GENERATOR,
      (p: Json) => {
        put(p, stage(NAME_GENERATOR, 'functions'), {
          [FN]: {
            function: 'initials',
            from: { value: nodeValue(MISSING(94)) },
          },
        });
        put(p, stage(NAME_GENERATOR, 'form', 'fields', 0, 'prompt'), {
          'en-US': `Name of person {${dynamicValueNameFor({ kind: 'function', id: FN })}}?`,
        });
      },
      `functions.${FN}.from.value`,
    ],
    [
      'a skip destination earlier than the stage',
      NAME_GENERATOR,
      (p: Json) => {
        put(p, stage(NAME_GENERATOR, 'skipLogic'), {
          action: 'SKIP',
          filter: {
            rules: [
              {
                id: MISSING(10),
                type: 'ego',
                options: { attribute: EGO_NAME, operator: 'EXISTS' },
              },
            ],
          },
          destination: { type: 'stage', stageId: at(p, stage(1, 'id')) },
        });
      },
      'skipLogic.destination.stageId',
    ],
    [
      'a subject type the codebook does not have',
      NAME_GENERATOR,
      (p: Json) => {
        put(p, stage(NAME_GENERATOR, 'subject'), {
          entity: 'node',
          type: MISSING(97),
        });
      },
      'subject',
    ],
    [
      'a form field naming a missing attribute',
      ALTER_FORM,
      (p: Json) => {
        put(p, stage(ALTER_FORM, 'form', 'fields', 0, 'variable'), MISSING(96));
      },
      'form.fields.0.variable',
    ],
    [
      'a highlight attribute of the wrong type',
      SOCIOGRAM,
      (p: Json) => {
        put(
          p,
          stage(SOCIOGRAM, 'prompts', 1, 'highlight', 0, 'variable'),
          RELATIONSHIP,
        );
      },
      'prompts.1.highlight.0.variable',
    ],
    [
      'a quick-add attribute of the wrong type',
      QUICK_ADD,
      (p: Json) => {
        put(p, stage(QUICK_ADD, 'quickAdd'), HIGHLIGHTED);
      },
      'quickAdd',
    ],
    [
      'a missing background image',
      SOCIOGRAM,
      (p: Json) => {
        put(p, stage(SOCIOGRAM, 'background'), { image: 'gone-image' });
      },
      'background.image',
    ],
    [
      'a missing roster data source',
      ROSTER,
      (p: Json) => {
        put(p, stage(ROSTER, 'dataSource'), 'gone-roster');
      },
      'dataSource',
    ],
  ] as const)('%s', async (_name, stageIndex, mutate, expected) => {
    const verdict = await checkChanged(stageIndex, mutate);
    refused(verdict);
    expect(paths(verdict)).toContain(expected);
    expect(verdict.elsewhere).toEqual([]);
  });

  it('files a rule about logic under the text that contains the logic', async () => {
    const verdict = await checkChanged(INFORMATION, (p) => {
      put(p, stage(INFORMATION, 'conditions'), {
        [COND]: {
          rules: [
            {
              type: 'ego',
              id: MISSING(13),
              options: { attribute: MISSING(93), operator: 'EXISTS' },
            },
          ],
        },
      });
      put(p, stage(INFORMATION, 'content'), {
        'en-US': `Welcome. {${dynamicValueNameFor({ kind: 'condition', conditionId: COND })}, select, true {Hi} other {Hello}}`,
      });
    });
    refused(verdict);
    expect(paths(verdict)).toEqual(['content.en-US']);
  });

  it('refuses a Categorical Bin over an attribute with 11 options, at the prompt', async () => {
    const verdict = await checkStored(CATEGORICAL_BIN, (p) => {
      const options = ['codebook', 'node', PERSON, 'variables', CONTACT_TYPE];
      put(
        p,
        [...options, 'options'],
        optionsLike(at(p, [...options, 'options', 0]), 11, '9e'),
      );
    });
    refused(verdict);
    const [issue] = verdict.stage;
    expect(issue?.path).toEqual(['prompts', 0, 'variable']);
    expect(issue?.object?.path).toEqual(['prompts', 0]);
  });

  it('refuses a Narrative Pedigree that comes before its source', async () => {
    const verdict = await checkStored(FAMILY_PEDIGREE, (p) => {
      const stages = stagesOf(p);
      const [familyPedigree, narrative] = [
        stages[FAMILY_PEDIGREE],
        stages[NARRATIVE_PEDIGREE],
      ];
      stages[FAMILY_PEDIGREE] = narrative;
      stages[NARRATIVE_PEDIGREE] = familyPedigree;
    });
    refused(verdict);
    expect(paths(verdict)).toContain('sourceStageId');
  });
});

/** The fixture with its Categorical Bin sorting family members by gender. */
const withBinOverGender = (p: Json) => {
  put(p, stage(CATEGORICAL_BIN, 'subject'), {
    entity: 'node',
    types: [FAMILY_MEMBER],
  });
  put(p, stage(CATEGORICAL_BIN, 'prompts', 0, 'variable'), GENDER_IDENTITY);
};

/** The family member type with `count` gender identity options, staged. */
const stagedGenderOptions = (stored: Json, count: number): StagedCodebook => {
  const id = sectionId({ kind: 'codebookNode', typeId: FAMILY_MEMBER });
  const current = at(stored, ['codebook', 'node', FAMILY_MEMBER]);
  if (!isJson(current)) throw new Error('the fixture has no family members');
  const edited = structuredClone(current);
  const options = ['variables', GENDER_IDENTITY, 'options'];
  const held = at(edited, options);
  const existing = Array.isArray(held) ? held : [];
  put(edited, options, [
    ...existing,
    ...Array.from({ length: count - existing.length }, (_, i) => ({
      id: `0b7c3c3e-5d2a-4c1e-9d3e-2f6a1b0c8f${String(i).padStart(2, '0')}`,
      value: `extra${i}`,
      label: { 'en-US': `Extra ${i}` },
    })),
  ]);
  return { [id]: { base: current, edited } };
};

describe('a problem the draft causes in another part of the protocol', () => {
  it('refuses the draft and names the other stage', async () => {
    const stored = clone();
    withBinOverGender(stored);
    expect((await validateProtocol(stored, { draft: true })).success).toBe(
      true,
    );

    const verdict = await check(stored, FAMILY_PEDIGREE, {
      stored,
      staged: stagedGenderOptions(stored, 11),
    });

    refused(verdict);
    expect(verdict.elsewhere).toHaveLength(1);
    expect(verdict.elsewhere[0]?.place).toEqual({
      kind: 'stage',
      stageId: at(stored, stage(CATEGORICAL_BIN, 'id')),
      position: CATEGORICAL_BIN + 1,
      label: 'Categorical Bin',
    });
    expect(readMessage(verdict.elsewhere[0]?.problem ?? '')).toMatch(
      /^Prompt 1 would show 11 bins for the options of the attribute "[^"]+", but at most 10 bins fit on the screen\./,
    );
  });

  it('accepts the draft with no more options than the bin can draw', async () => {
    const stored = clone();
    withBinOverGender(stored);

    const verdict = await check(stored, FAMILY_PEDIGREE, {
      stored,
      staged: stagedGenderOptions(stored, 10),
    });

    expect(verdict.elsewhere).toEqual([]);
    expect(verdict.accepted).toBe(true);
    expect(verdict.previewable).toBe(true);
  });

  it('names a codebook type the draft breaks', async () => {
    const stored = clone();
    const id = sectionId({ kind: 'codebookNode', typeId: PERSON });
    const current = at(stored, ['codebook', 'node', PERSON]);
    if (!isJson(current)) throw new Error('the fixture has no people');
    const edited = structuredClone(current);
    put(edited, ['variables', CONTACT_TYPE, 'options'], []);

    const verdict = await check(stored, INFORMATION, {
      stored,
      staged: { [id]: { base: current, edited } },
    });

    refused(verdict);
    expect(verdict.elsewhere.map(({ place }) => place.kind)).toContain(
      'codebook',
    );
    // Listed after the codebook type's name, so no sentence says "this stage"
    // or "this editor", which the reader takes to be the open stage.
    const sentences = verdict.elsewhere.map(({ problem }) =>
      readMessage(problem),
    );
    expect(sentences).not.toContainEqual(
      expect.stringMatching(/this stage|this editor/),
    );
  });

  it('says that a required setting elsewhere has no value', async () => {
    const stored = clone();
    const id = sectionId({ kind: 'codebookNode', typeId: PERSON });
    const current = at(stored, ['codebook', 'node', PERSON]);
    if (!isJson(current)) throw new Error('the fixture has no people');
    const edited = structuredClone(current);
    put(edited, ['name'], '');

    const verdict = await check(stored, INFORMATION, {
      stored,
      staged: { [id]: { base: current, edited } },
    });

    refused(verdict);
    expect(
      verdict.elsewhere.map(({ problem }) => readMessage(problem)),
    ).toContain('A required setting has no value.');
  });
});

/** The family member type with the gender identity option `optionId` deleted, staged. */
const stagedWithoutGenderOption = (
  stored: Json,
  optionId: string,
): StagedCodebook => {
  const id = sectionId({ kind: 'codebookNode', typeId: FAMILY_MEMBER });
  const current = at(stored, ['codebook', 'node', FAMILY_MEMBER]);
  if (!isJson(current)) throw new Error('the fixture has no family members');
  const edited = structuredClone(current);
  const options = ['variables', GENDER_IDENTITY, 'options'];
  const held = at(edited, options);
  put(
    edited,
    options,
    (Array.isArray(held) ? held : []).filter(
      (option: unknown) => !isJson(option) || option.id !== optionId,
    ),
  );
  return { [id]: { base: current, edited } };
};

describe('an option that the draft deletes', () => {
  it('takes the versions for it out of the text of other stages, as a host stores the deletion', async () => {
    const stored = clone();
    const options = at(stored, [
      'codebook',
      'node',
      FAMILY_MEMBER,
      'variables',
      GENDER_IDENTITY,
      'options',
    ]);
    const first = Array.isArray(options) ? options[0] : undefined;
    const deleted = isJson(first) ? String(first.id) : '';
    // The family member type's label has a version for the option.
    put(stored, ['codebook', 'node', FAMILY_MEMBER, 'label'], {
      'en-US': `{${nodeValue(GENDER_IDENTITY)}, select, missing {Someone} ${optionCaseKey(deleted)} {A woman} other {Someone}}`,
    });
    expect((await validateProtocol(stored, { draft: true })).success).toBe(
      true,
    );

    const verdict = await check(stored, FAMILY_PEDIGREE, {
      stored,
      staged: stagedWithoutGenderOption(stored, deleted),
    });

    expect(verdict.elsewhere).toEqual([]);
    expect(verdict.accepted).toBe(true);
    expect(verdict.previewable).toBe(true);
    expect(
      at(verdict.preview?.protocol ?? {}, [
        'codebook',
        'node',
        FAMILY_MEMBER,
        'label',
        'en-US',
      ]),
    ).not.toContain(optionCaseKey(deleted));
  });
});

describe('a problem the stored protocol already has outside the open stage', () => {
  it('does not refuse the stage, and keeps the protocol from being previewed', async () => {
    const verdict = await checkStored(INFORMATION, (p) => {
      put(p, stage(SOCIOGRAM, 'background'), { image: 'gone-image' });
    });

    expect(verdict.elsewhere).toEqual([]);
    expect(verdict.standing).toBe(1);
    expect(verdict.accepted).toBe(true);
    expect(verdict.previewable).toBe(false);
  });

  it('does not refuse the stage for a stage stored after the finish stage', async () => {
    const verdict = await checkStored(INFORMATION, (p) => {
      const stages = stagesOf(p);
      const finish = stages.pop();
      stages.splice(stages.length - 1, 0, finish);
    });

    expect(verdict.elsewhere).toEqual([]);
    expect(verdict.standing).toBe(1);
    expect(verdict.accepted).toBe(true);
    expect(verdict.previewable).toBe(false);
  });

  it('stays standing when a new stage is inserted before it', async () => {
    const stored = clone();
    put(stored, stage(SOCIOGRAM, 'background'), { image: 'gone-image' });
    const draft = clone();
    const information = at(draft, stage(INFORMATION));
    stagesOf(draft).splice(0, 0, {
      ...(isJson(information) ? structuredClone(information) : {}),
      id: MISSING(50),
    });

    const verdict = await check(draft, 0, {
      stored,
      creation: { position: 0 },
    });

    expect(verdict.elsewhere).toEqual([]);
    expect(verdict.standing).toBe(1);
    expect(verdict.accepted).toBe(true);
  });
});

describe('a stage being created', () => {
  it('is checked where a host would put it, never after the finish stage', async () => {
    const draft = clone();
    const stages = stagesOf(draft);
    const information = stages[INFORMATION];
    stages.push({
      ...(isJson(information) ? structuredClone(information) : {}),
      id: MISSING(51),
    });

    const verdict = await check(draft, stages.length - 1, {
      creation: { position: stages.length },
    });

    expect(verdict.accepted).toBe(true);
    expect(verdict.whole).toEqual([]);
    // Just before the finish stage, which is the fixture's last.
    expect(verdict.preview?.stageIndex).toBe(stages.length - 2);
  });
});

describe('a new stage as the editor opens it', () => {
  // Before a save of a new stage is refused, the editor lists every problem
  // except a value not given yet, so a new stage refused for anything else
  // would open with a problem listed that the researcher did not cause.
  it.each(STAGE_TYPES)(
    'is refused for a %s only for values not given yet',
    async (type) => {
      const stored = sectionsFromProtocol(clone());
      const localization = localizationOf(clone());
      const identity = { id: MISSING(53), type };
      const verdict = await checkStageDraft({
        stored,
        identity,
        fields: stageAsSaved(
          identity,
          {
            ...newStageFields(type, localization),
            label: 'A new stage',
          },
          { localization, staged: NOTHING_STAGED },
        ),
        wording: [],
        staged: NOTHING_STAGED,
        creation: { position: 1 },
        standing: await standingProblems(stored),
        fieldVerdicts: {},
        localization,
      });

      expect(verdict.status).toBe('checked');
      expect(verdict.stage.filter(({ absent }) => !absent)).toEqual([]);
      expect(verdict.whole).toEqual([]);
      expect(verdict.elsewhere).toEqual([]);
    },
  );
});

describe('the shared words a save writes', () => {
  it('refuses wording with nothing in the default language, at that word', async () => {
    const verdict = await check(clone(), NAME_GENERATOR, {
      wording: [
        {
          group: 'nameGenerator',
          key: 'addPerson',
          value: { fr: 'Ajouter' },
        },
      ],
    });

    refused(verdict);
    const atWord = verdict.stage.filter(
      ({ path }) => path[0] === SHARED_WORDING_PATH,
    );
    expect(atWord.map(({ path }) => path)).toEqual([
      [SHARED_WORDING_PATH, 'nameGenerator', 'addPerson'],
    ]);
  });
});

describe('the editor’s own field rules', () => {
  it('refuse the draft that the protocol accepts', async () => {
    const verdict = await checkChanged(INFORMATION, () => undefined, {
      fieldVerdicts: { title: ['Enter a title.'], other: [] },
    });

    expect(verdict.fields).toEqual({ title: ['Enter a title.'] });
    expect(verdict.accepted).toBe(false);
    expect(verdict.previewable).toBe(false);
  });
});

describe('the name of another stage', () => {
  it('reads as the stage’s place and its name', async () => {
    const stored = clone();
    withBinOverGender(stored);
    const verdict = await check(stored, FAMILY_PEDIGREE, {
      stored,
      staged: stagedGenderOptions(stored, 11),
    });
    expect(readMessage(verdict.elsewhere[0]?.placeName ?? '')).toBe(
      `Stage ${CATEGORICAL_BIN + 1}: Categorical Bin`,
    );
  });

  it('is only its name where the host shows no numbers', async () => {
    const stored = clone();
    withBinOverGender(stored);
    const verdict = await check(stored, FAMILY_PEDIGREE, {
      stored,
      staged: stagedGenderOptions(stored, 11),
      stageNumbers: false,
    });
    expect(readMessage(verdict.elsewhere[0]?.placeName ?? '')).toBe(
      'Stage “Categorical Bin”',
    );
  });
});

describe('the number of another stage, for a stage being created', () => {
  it('is its number in the stored order, which does not count the new stage', async () => {
    const stored = clone();
    withBinOverGender(stored);
    const draft = structuredClone(stored);
    const information = at(draft, stage(INFORMATION));
    stagesOf(draft).splice(0, 0, {
      ...(isJson(information) ? structuredClone(information) : {}),
      id: MISSING(52),
    });

    const verdict = await check(draft, 0, {
      stored,
      creation: { position: 0 },
      staged: stagedGenderOptions(stored, 11),
    });

    refused(verdict);
    expect(verdict.preview).toBeUndefined();
    expect(verdict.elsewhere.map(({ place }) => place)).toEqual([
      {
        kind: 'stage',
        stageId: at(stored, stage(CATEGORICAL_BIN, 'id')),
        position: CATEGORICAL_BIN + 1,
        label: 'Categorical Bin',
      },
    ]);
  });
});

describe('a key the stage’s schema does not name', () => {
  // The host refuses a document not shaped like its section; the editor
  // states no second, stricter opinion of the stage's own keys.
  it('is left to the host at the stage’s own level', async () => {
    const verdict = await checkChanged(INFORMATION, (p) => {
      put(p, stage(INFORMATION, 'unknownSetting'), true);
    });
    expect(verdict.whole).toEqual([]);
    expect(verdict.stage).toEqual([]);
  });

  it('is refused inside the stage', async () => {
    const verdict = await checkChanged(NAME_GENERATOR, (p) => {
      put(p, stage(NAME_GENERATOR, 'prompts', 0, 'unknownSetting'), true);
    });
    refused(verdict);
    expect(paths(verdict)).toContain('prompts.0');
  });
});
