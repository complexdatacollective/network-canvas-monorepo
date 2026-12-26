import { describe, expect, it } from 'vitest';

import { applyOperations } from '@codaco/protocol-builder-core/review/fixEngine';
import {
  editProtocol,
  normalizeOperations,
  recordFix,
} from '@codaco/protocol-builder-core/review/protocolFix';
import {
  makeFinding,
  makeProtocol,
  op,
  WELCOME_STAGE_ID,
  NAMES_STAGE_ID,
  NAMES_PROMPT_ID,
  FINISH_STAGE_ID,
  FREQ,
  PERSON,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import {
  testOptionId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { STAGE_LABEL_MAX_LENGTH } from '@codaco/protocol-validation';

import {
  applyFixEdits,
  describeFixTextEdits,
  placeholdersReplaceable,
  resolveFindingLocation,
  resolveFixPlace,
} from '../describeFix.ts';

/** JSON nested deeper than a recursive walk of it can go. */
const DEEP = `${'['.repeat(100_000)}${']'.repeat(100_000)}`;

describe('a fix that writes a placeholder', () => {
  it('is made only once the researcher has replaced the placeholder', () => {
    const protocol = makeProtocol();
    const operations = [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
        en: 'Name people, or call [PHONE NUMBER]',
      }),
    ];
    const path = `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`;
    expect(applyFixEdits(protocol, operations, {})).toBeNull();
    expect(
      applyFixEdits(protocol, operations, { [path]: 'Name people' }),
    ).not.toBeNull();
    expect(
      applyFixEdits(protocol, operations, { [path]: 'Call [PHONE NUMBER]' }),
    ).toBeNull();
  });

  it('is offered only when every placeholder is in a text the researcher can edit', () => {
    const protocol = makeProtocol();
    expect(
      placeholdersReplaceable(protocol, [
        op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
          en: 'Name people, or call [PHONE NUMBER]',
        }),
      ]),
    ).toBe(true);
    expect(
      placeholdersReplaceable(protocol, [
        op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}`, {
          id: NAMES_PROMPT_ID,
          text: { en: 'Name people, or call [PHONE NUMBER]' },
        }),
      ]),
    ).toBe(false);
    expect(
      placeholdersReplaceable(protocol, [
        op('insert', '/stages/-', {
          id: 'support',
          type: 'Information',
          text: { en: 'Call [PHONE NUMBER]' },
        }),
      ]),
    ).toBe(false);
    expect(
      placeholdersReplaceable(protocol, [
        op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
          en: 'Name people',
        }),
      ]),
    ).toBe(true);
  });
});

describe('a fix that keeps a translation holding bracketed text', () => {
  const withFrenchPrompt = (fr: string) => {
    const protocol = makeProtocol();
    const stage = protocol.stages[1];
    const prompt = stage && 'prompts' in stage ? stage.prompts[0] : undefined;
    if (prompt) Object.assign(prompt, { text: { en: 'Name people', fr } });
    return protocol;
  };

  it('is offered and made, since the fix does not write that text', () => {
    const protocol = withFrenchPrompt('Appuyez sur [OK]');
    const operations = normalizeOperations(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}`, {
        id: NAMES_PROMPT_ID,
        text: { en: 'In the past 6 months, who?' },
      }),
    ]);
    expect(JSON.stringify(operations)).toContain('[OK]');
    expect(placeholdersReplaceable(protocol, operations)).toBe(true);
    expect(applyFixEdits(protocol, operations, {})).not.toBeNull();
  });

  it('is still refused when the fix writes a new placeholder beside it', () => {
    const protocol = withFrenchPrompt('Appuyez sur [OK]');
    const operations = normalizeOperations(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}`, {
        id: NAMES_PROMPT_ID,
        text: { en: 'Call [PHONE NUMBER]' },
      }),
    ]);
    expect(placeholdersReplaceable(protocol, operations)).toBe(false);
    expect(applyFixEdits(protocol, operations, {})).toBeNull();
  });
});

describe('applyFixEdits', () => {
  it('writes the researcher’s text and number in place of the suggestion', () => {
    const protocol = makeProtocol();
    const operations = [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
        en: 'Name people you see',
      }),
      op('set', `/stages/${NAMES_STAGE_ID}/behaviours/maxNodes`, 20),
    ];
    const edited = applyFixEdits(protocol, operations, {
      [`/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`]:
        'Name {everyone} you see',
      [`/stages/${NAMES_STAGE_ID}/behaviours/maxNodes`]: '15',
    });
    expect(
      edited?.map((operation) => JSON.parse(operation.value ?? '')),
    ).toEqual([{ en: "Name '{'everyone'}' you see" }, 15]);
  });

  it('refuses a number field that holds no number', () => {
    const protocol = makeProtocol();
    const operations = [
      op('set', `/stages/${NAMES_STAGE_ID}/behaviours/maxNodes`, 20),
    ];
    expect(
      applyFixEdits(protocol, operations, {
        [`/stages/${NAMES_STAGE_ID}/behaviours/maxNodes`]: '',
      }),
    ).toBeNull();
  });

  describe('of a stage’s name', () => {
    const path = `/stages/${WELCOME_STAGE_ID}/label`;
    const renamed = (name: string) =>
      applyFixEdits(makeProtocol(), [op('set', path, 'Hi there')], {
        [path]: name,
      });
    const savedAs = async (name: string) => {
      const operations = renamed(name);
      if (operations === null) throw new Error('The name was not written');
      const edit = await editProtocol(makeProtocol(), operations);
      return edit.ok ? edit.protocol.stages[0]?.label : edit.reason;
    };

    it('writes one plain string, with braces and apostrophes as typed', async () => {
      const name = "It's {everyone}";
      expect(renamed(name)).toEqual([op('set', path, name)]);
      expect(await savedAs(name)).toBe(name);
    });

    it.each(['', '   '])('refuses the blank name "%s"', (name) => {
      expect(renamed(name)).toBeNull();
    });

    it('refuses a blank name for a finish stage, which may be stored without one', () => {
      const finish = `/stages/${FINISH_STAGE_ID}/label`;
      expect(
        applyFixEdits(makeProtocol(), [op('set', finish, 'The end')], {
          [finish]: '',
        }),
      ).toBeNull();
    });

    it('refuses a name with a line break', async () => {
      expect(await savedAs('Hi there')).toBe('Hi there');
      expect(await savedAs('Hi\nthere')).toBe('invalid');
    });

    it('refuses a name longer than a stage name may be', async () => {
      const longest = 'x'.repeat(STAGE_LABEL_MAX_LENGTH);
      expect(await savedAs(longest)).toBe(longest);
      expect(await savedAs(`${longest}x`)).toBe('invalid');
    });
  });

  it('leaves a text the researcher cannot change here as suggested', () => {
    const protocol = makeProtocol();
    const operations = [op('set', `/codebook/node/${PERSON}/name`, 'Friend')];
    expect(
      applyFixEdits(protocol, operations, {
        [`/codebook/node/${PERSON}/name`]: 'Someone',
      }),
    ).toEqual(operations);
  });
});

describe('describeFixTextEdits', () => {
  it('names a number setting and what it belongs to, and leaves other numbers out', () => {
    const protocol = makeProtocol();
    const edits = describeFixTextEdits(protocol, [
      op(
        'set',
        `/codebook/node/${PERSON}/variables/${FREQ}/validation/maxSelected`,
        1,
      ),
      op('set', `/stages/${NAMES_STAGE_ID}/behaviours/maxNodes`, 20),
      op('set', `/stages/${NAMES_STAGE_ID}/behaviours/someCount`, 3),
    ]);
    expect(
      edits.map((edit) =>
        edit.kind === 'number'
          ? [edit.setting, edit.owner, edit.now, edit.after]
          : null,
      ),
    ).toEqual([
      ['maxSelected', 'freq', null, '1'],
      ['maxNodes', expect.any(String), null, '20'],
    ]);
  });

  it('gives the text now and after, its language, and the translations it leaves alone', () => {
    const protocol = makeProtocol();
    const { operations } = recordFix(protocol, [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`,
        'Name everyone',
      ),
      op('set', `/codebook/node/${PERSON}/name`, 'Friend'),
      op('remove', `/stages/${WELCOME_STAGE_ID}`),
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/id`,
        'not text',
      ),
    ]);
    expect(describeFixTextEdits(protocol, operations)).toEqual([
      {
        path: `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        now: 'Name people',
        after: 'Name everyone',
        locale: 'en',
        otherTranslations: ['fr'],
        markdown: true,
        singleLine: true,
        textPath: ['stages', 1, 'prompts', 0, 'text'],
        kind: 'text',
        editable: true,
      },
      {
        path: `/codebook/node/${PERSON}/name`,
        now: 'Person',
        after: 'Friend',
        locale: null,
        otherTranslations: [],
        markdown: false,
        singleLine: false,
        textPath: null,
        kind: 'text',
        editable: false,
      },
      {
        path: `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/id`,
        now: NAMES_PROMPT_ID,
        after: 'not text',
        locale: null,
        otherTranslations: [],
        markdown: false,
        singleLine: false,
        textPath: null,
        kind: 'text',
        editable: false,
      },
    ]);
  });

  it('gives a stage’s name as one line of plain text in no language', () => {
    const protocol = makeProtocol();
    const path = `/stages/${WELCOME_STAGE_ID}/label`;
    expect(
      describeFixTextEdits(protocol, [op('set', path, "It''s '{'here'}'")]),
    ).toEqual([
      {
        path,
        now: protocol.stages[0]?.label,
        after: "It''s '{'here'}'",
        locale: null,
        otherTranslations: [],
        markdown: false,
        singleLine: true,
        textPath: null,
        kind: 'stageName',
        editable: true,
      },
    ]);
  });

  it('shows message syntax as the plain text a participant reads', () => {
    const protocol = makeProtocol();
    const [edit] = describeFixTextEdits(protocol, [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/addNamePlaceholder/en`,
        "It''s '{'here'}'",
      ),
    ]);
    expect(edit?.after).toBe("It's {here}");
  });

  it('marks text the protocol declares as markdown, and only that text', () => {
    const protocol = makeProtocol();
    const edits = describeFixTextEdits(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
        en: '**Name** people',
      }),
      op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Hi there'),
      op('set', `/stages/${WELCOME_STAGE_ID}/content/en`, '*Hi*'),
    ]);
    expect(edits.map(({ path, markdown }) => [path, markdown])).toEqual([
      [`/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`, true],
      [`/stages/${WELCOME_STAGE_ID}/label`, false],
      [`/stages/${WELCOME_STAGE_ID}/content/en`, true],
    ]);
  });

  it('describeFixTextEdits answers for any value', () => {
    expect(() =>
      describeFixTextEdits(makeProtocol(), [
        {
          op: 'set',
          path: `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`,
          value: DEEP,
        },
        {
          op: 'set',
          path: `/stages/${NAMES_STAGE_ID}/label`,
          value: '{oops',
        },
      ]),
    ).not.toThrow();
  });
});

describe('F: the preview shows every text change a fix makes', () => {
  it('expands a replaced localized object into the translations it changes', () => {
    const protocol = makeProtocol();
    const { operations } = recordFix(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
        en: 'New wording',
      }),
    ]);
    expect(describeFixTextEdits(protocol, operations)).toEqual([
      {
        path: `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        now: 'Name people',
        after: 'New wording',
        locale: 'en',
        otherTranslations: ['fr'],
        markdown: true,
        singleLine: true,
        textPath: ['stages', 1, 'prompts', 0, 'text'],
        kind: 'text',
        editable: true,
      },
    ]);
  });

  it('gives an edit only for the default language when a fix names other translations', () => {
    const protocol = makeProtocol();
    const { operations } = recordFix(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
        en: 'New wording',
        fr: 'Nouveau texte',
      }),
    ]);
    expect(describeFixTextEdits(protocol, operations)).toEqual([
      {
        path: `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        now: 'Name people',
        after: 'New wording',
        locale: 'en',
        otherTranslations: ['fr'],
        markdown: true,
        singleLine: true,
        textPath: ['stages', 1, 'prompts', 0, 'text'],
        kind: 'text',
        editable: true,
      },
    ]);
  });

  it('shows a new localized text, which has nothing now', () => {
    const protocol = makeProtocol();
    const { operations } = recordFix(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/minNodesNotice`, {
        en: 'Name at least two people',
      }),
    ]);
    expect(describeFixTextEdits(protocol, operations)).toEqual([
      {
        path: `/stages/${NAMES_STAGE_ID}/minNodesNotice/en`,
        now: null,
        after: 'Name at least two people',
        locale: 'en',
        otherTranslations: [],
        markdown: false,
        singleLine: true,
        textPath: ['stages', 1, 'minNodesNotice'],
        kind: 'text',
        editable: true,
      },
    ]);
    const label = recordFix(protocol, [
      op(
        'set',
        `/codebook/node/${PERSON}/variables/${FREQ}/options/${testOptionId(FREQ, 1)}/label`,
        {
          en: 'Very often',
        },
      ),
    ]);
    expect(describeFixTextEdits(protocol, label.operations)).toEqual([
      {
        path: `/codebook/node/${PERSON}/variables/${FREQ}/options/${testOptionId(FREQ, 1)}/label/en`,
        now: 'Often',
        after: 'Very often',
        locale: 'en',
        otherTranslations: ['fr'],
        markdown: true,
        singleLine: true,
        textPath: [
          'codebook',
          'node',
          PERSON,
          'variables',
          FREQ,
          'options',
          0,
          'label',
        ],
        kind: 'text',
        editable: true,
      },
    ]);
  });
});

describe('resolveFixPlace', () => {
  const protocol = makeProtocol();
  const problemAt = resolveFindingLocation(protocol, {
    stageId: null,
    codebookEntity: 'node',
    codebookTypeId: PERSON,
  });
  const placeOf = (...operations: ReturnType<typeof op>[]) =>
    resolveFixPlace(protocol, operations, problemAt);

  it('sends a fix that adds or removes a stage to the Stages screen', () => {
    expect(placeOf(op('remove', `/stages/${WELCOME_STAGE_ID}`))).toEqual({
      kind: 'stages',
      place: { page: 'stages' },
    });
    expect(
      placeOf(
        op('insert', `/stages/${FINISH_STAGE_ID}`, {
          id: 'new',
          type: 'Information',
        }),
      ),
    ).toMatchObject({ kind: 'stages' });
  });

  it('sends a fix that adds a stage to that stage, once it is there', () => {
    const add = op('insert', `/stages/${FINISH_STAGE_ID}`, {
      id: 'knows',
      type: 'Information',
      label: 'Who knows whom',
    });
    expect(placeOf(add)).toMatchObject({ kind: 'stages' });
    const added = applyOperations(protocol, [add]);
    if (!added.ok) throw new Error('The insert did not apply');
    expect(
      resolveFixPlace(added.result as typeof protocol, [add], problemAt),
    ).toMatchObject({ kind: 'stage', stageId: 'knows', position: 3 });
  });

  it('sends a fix that edits one stage, even with the codebook, to that stage', () => {
    expect(
      placeOf(
        op(
          'set',
          `/codebook/node/${PERSON}/variables/${testVariableId('extra')}`,
          {
            name: 'extra',
          },
        ),
        op(
          'set',
          `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
          'Name everyone',
        ),
      ),
    ).toMatchObject({ kind: 'stage', stageId: NAMES_STAGE_ID, position: 2 });
  });

  it('sends a fix that edits several stages to the Stages screen', () => {
    expect(
      placeOf(
        op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Hi'),
        op(
          'set',
          `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
          'Name everyone',
        ),
      ),
    ).toMatchObject({ kind: 'stages' });
  });

  it('sends a fix to one type, to the ego or to the interview to that part of the codebook', () => {
    expect(
      placeOf(op('set', `/codebook/node/${PERSON}/name`, 'Friend')),
    ).toMatchObject({ kind: 'codebook', entity: 'node', typeId: PERSON });
    expect(
      placeOf(
        op('set', `/codebook/ego/variables/${testVariableId('age')}`, {
          name: 'age',
        }),
      ),
    ).toMatchObject({ kind: 'codebook', entity: 'ego', typeId: null });
    expect(
      placeOf(
        op('set', `/codebook/interview/dynamicAttributes/size/name`, 'Size'),
      ),
    ).toMatchObject({ kind: 'codebook', entity: 'interview', typeId: null });
  });

  it('leaves advice with no edits where the problem is', () => {
    expect(placeOf()).toBe(problemAt);
  });
});

describe('resolveFindingLocation', () => {
  const protocol = makeProtocol();

  it('places a stage finding at its 1-based position, with its label and editor', () => {
    expect(
      resolveFindingLocation(
        protocol,
        makeFinding('f', [], { stageId: NAMES_STAGE_ID }),
      ),
    ).toEqual({
      kind: 'stage',
      stageId: NAMES_STAGE_ID,
      position: 2,
      label: 'Names',
      place: { page: 'stage', stageId: NAMES_STAGE_ID },
    });
  });

  it('places a codebook finding at its type, linked to the type editor', () => {
    expect(
      resolveFindingLocation(
        protocol,
        makeFinding('f', [], {
          codebookEntity: 'node',
          codebookTypeId: PERSON,
        }),
      ),
    ).toEqual({
      kind: 'codebook',
      entity: 'node',
      typeId: PERSON,
      typeName: 'Person',
      place: { page: 'codebook', link: { entity: 'node', type: PERSON } },
    });
  });

  it('falls back when the stage or type no longer exists, and for the protocol as a whole', () => {
    expect(
      resolveFindingLocation(protocol, makeFinding('f', [], { stageId: 'x' })),
    ).toEqual({ kind: 'protocol' });
    expect(
      resolveFindingLocation(
        protocol,
        makeFinding('f', [], { codebookEntity: 'edge', codebookTypeId: 'x' }),
      ),
    ).toEqual({
      kind: 'codebook',
      entity: 'edge',
      typeId: null,
      typeName: null,
      place: { page: 'codebook' },
    });
    expect(
      resolveFindingLocation(
        protocol,
        makeFinding('f', [], { codebookEntity: 'ego' }),
      ),
    ).toMatchObject({
      kind: 'codebook',
      entity: 'ego',
      place: { page: 'codebook', link: { entity: 'ego' } },
    });
    expect(
      resolveFindingLocation(
        protocol,
        makeFinding('f', [], { codebookEntity: 'interview' }),
      ),
    ).toMatchObject({
      kind: 'codebook',
      entity: 'interview',
      place: { page: 'codebook', link: { entity: 'interview' } },
    });
    expect(resolveFindingLocation(protocol, makeFinding('f', []))).toEqual({
      kind: 'protocol',
    });
  });
});
