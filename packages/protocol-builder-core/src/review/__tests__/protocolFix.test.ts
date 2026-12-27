import { describe, expect, it } from 'vitest';

import {
  type CurrentProtocol,
  validateProtocol,
} from '@codaco/protocol-validation';

import {
  makeProtocol,
  op,
  WELCOME_STAGE_ID,
  NAMES_STAGE_ID,
  NAMES_PROMPT_ID,
  FREQ,
  PERSON,
} from '../../testing/reviewFixtures.ts';
import { testOptionId } from '../../testing/testId.ts';
import { applyOperations } from '../fixEngine.ts';
import {
  editProtocol,
  fixStaysInBounds,
  normalizeOperations,
  recordFix,
  writesPlaceholder,
} from '../protocolFix.ts';

const promptText = (protocol: unknown) => {
  const stage = (protocol as CurrentProtocol).stages[1];
  return stage && 'prompts' in stage ? stage.prompts[0]?.text : undefined;
};

describe('the fixture', () => {
  it('is a valid protocol, so every refusal below is the fix’s doing', async () => {
    expect(
      (await validateProtocol(makeProtocol(), { draft: true })).success,
    ).toBe(true);
  });
});

describe('translations, as Architect’s editors treat them', () => {
  it('writes plain text over a localized string as the default language, keeping other translations', () => {
    const protocol = makeProtocol();
    const [normalized] = normalizeOperations(protocol, [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`,
        'Name everyone you know',
      ),
    ]);
    expect(normalized).toEqual(
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        'Name everyone you know',
      ),
    );
    const applied = applyOperations(protocol, normalized ? [normalized] : []);
    expect(applied.ok && promptText(applied.result)).toEqual({
      en: 'Name everyone you know',
      fr: 'Nommez',
    });
  });

  it('merges a localized string into the one it replaces', () => {
    const protocol = makeProtocol();
    const [normalized] = normalizeOperations(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`, {
        en: 'New',
      }),
    ]);
    expect(normalized?.value).toBe(JSON.stringify({ en: 'New', fr: 'Nommez' }));
  });

  it('leaves a translation path, and anything not localized, as written', () => {
    const protocol = makeProtocol();
    const operations = [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/fr`,
        'Nommez tout le monde',
      ),
      op('set', `/codebook/node/${PERSON}/name`, 'Friend'),
    ];
    expect(normalizeOperations(protocol, operations)).toEqual(operations);
  });
});

describe('a fix that replaces more than one text', () => {
  const variable = (protocol: unknown) =>
    (protocol as CurrentProtocol).codebook.node?.[PERSON]?.variables?.[FREQ];

  it('keeps the other translations of a prompt it replaces whole', () => {
    const protocol = makeProtocol();
    const normalized = normalizeOperations(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}`, {
        id: NAMES_PROMPT_ID,
        text: { en: 'In the past 6 months, who?' },
      }),
    ]);
    const applied = applyOperations(protocol, normalized);
    expect(applied.ok && promptText(applied.result)).toEqual({
      en: 'In the past 6 months, who?',
      fr: 'Nommez',
    });
  });

  it('keeps each option’s translations when the list is rewritten, matching options by id', () => {
    const protocol = makeProtocol();
    const OFTEN = testOptionId(FREQ, 1);
    const RARELY = testOptionId(FREQ, 2);
    const SOMETIMES = testOptionId(FREQ, 3);
    const normalized = normalizeOperations(protocol, [
      op('set', `/codebook/node/${PERSON}/variables/${FREQ}/options`, [
        { id: RARELY, label: { en: 'Seldom' }, value: 2 },
        { id: SOMETIMES, label: { en: 'Sometimes' }, value: 3 },
        // Recoded as well as reworded: the id says which option it is.
        { id: OFTEN, label: { en: 'Frequently' }, value: 4 },
      ]),
    ]);
    const applied = applyOperations(protocol, normalized);
    expect(applied.ok && variable(applied.result)).toMatchObject({
      options: [
        { id: RARELY, label: { en: 'Seldom', fr: 'Rarement' }, value: 2 },
        { id: SOMETIMES, label: { en: 'Sometimes' }, value: 3 },
        { id: OFTEN, label: { en: 'Frequently', fr: 'Souvent' }, value: 4 },
      ],
    });
  });

  it('keeps the translations of every text in a stage it replaces whole', () => {
    const protocol = makeProtocol();
    const stage = protocol.stages[0];
    const normalized = normalizeOperations(protocol, [
      op('set', `/stages/${WELCOME_STAGE_ID}`, {
        ...stage,
        label: 'Start',
        content: { en: '# Hi' },
      }),
    ]);
    const applied = applyOperations(protocol, normalized);
    expect(
      applied.ok && (applied.result as CurrentProtocol).stages[0],
    ).toMatchObject({
      label: 'Start',
      content: { en: '# Hi', fr: '# Bonjour\n\nSalut' },
    });
  });

  const withOptions = (options: unknown[]): CurrentProtocol => {
    const protocol = makeProtocol();
    const freq = variable(protocol);
    if (freq) Object.assign(freq, { options });
    return protocol;
  };
  const rewritten = (protocol: CurrentProtocol, options: unknown[]) => {
    const applied = applyOperations(
      protocol,
      normalizeOperations(protocol, [
        op(
          'set',
          `/codebook/node/${PERSON}/variables/${FREQ}/options`,
          options,
        ),
      ]),
    );
    return applied.ok && variable(applied.result);
  };

  it('keeps Yes and No with their own answers when the list is reversed', () => {
    const protocol = withOptions([
      { label: { en: 'Yes', fr: 'Oui' }, value: true },
      { label: { en: 'No', fr: 'Non' }, value: false },
    ]);
    expect(
      rewritten(protocol, [
        { label: { en: 'No, never' }, value: false },
        { label: { en: 'Yes, sometimes' }, value: true },
      ]),
    ).toMatchObject({
      options: [
        { label: { en: 'No, never', fr: 'Non' }, value: false },
        { label: { en: 'Yes, sometimes', fr: 'Oui' }, value: true },
      ],
    });
  });

  it('keeps a Yes/No answer’s translations when a fix rewords it and marks it negative', () => {
    const protocol = withOptions([
      { label: { en: 'Yes', fr: 'Oui' }, value: true },
      { label: { en: 'No', fr: 'Non' }, value: false },
    ]);
    expect(
      rewritten(protocol, [
        { label: { en: 'Yes, sometimes' }, value: true },
        { label: { en: 'No, never' }, value: false, negative: true },
      ]),
    ).toMatchObject({
      options: [
        { label: { en: 'Yes, sometimes', fr: 'Oui' }, value: true },
        { label: { en: 'No, never', fr: 'Non' }, value: false, negative: true },
      ],
    });
  });

  it('keeps an option’s translations when a fix rewords it and writes its value as text', () => {
    const protocol = withOptions([
      { label: { en: 'Often', fr: 'Souvent' }, value: 1 },
      { label: { en: 'Rarely', fr: 'Rarement' }, value: 2 },
    ]);
    expect(
      rewritten(protocol, [
        { label: { en: 'Frequently' }, value: '1' },
        { label: { en: 'Rarely' }, value: 2 },
      ]),
    ).toMatchObject({
      options: [
        { label: { en: 'Frequently', fr: 'Souvent' }, value: '1' },
        { label: { en: 'Rarely', fr: 'Rarement' }, value: 2 },
      ],
    });
  });

  it('keeps each translation with its label when a fix swaps the values', () => {
    const protocol = withOptions([
      { label: { en: 'Often', fr: 'Souvent' }, value: 1 },
      { label: { en: 'Rarely', fr: 'Rarement' }, value: 2 },
    ]);
    expect(
      rewritten(protocol, [
        { label: { en: 'Often' }, value: 2 },
        { label: { en: 'Rarely' }, value: 1 },
      ]),
    ).toMatchObject({
      options: [
        { label: { en: 'Often', fr: 'Souvent' }, value: 2 },
        { label: { en: 'Rarely', fr: 'Rarement' }, value: 1 },
      ],
    });
  });

  it('gives a new option nothing when it takes the value of one that keeps its label', () => {
    const protocol = withOptions([
      { label: { en: 'Often', fr: 'Souvent' }, value: 1 },
      { label: { en: 'Rarely', fr: 'Rarement' }, value: 2 },
    ]);
    const options = rewritten(protocol, [
      { label: { en: 'Often' }, value: 3 },
      { label: { en: 'Every day' }, value: 1 },
      { label: { en: 'Seldom' }, value: 2 },
    ]);
    expect(options).toMatchObject({
      options: [
        { label: { en: 'Often', fr: 'Souvent' }, value: 3 },
        { label: { en: 'Every day' }, value: 1 },
        { label: { en: 'Seldom', fr: 'Rarement' }, value: 2 },
      ],
    });
    expect(JSON.stringify(options)).toContain('{"en":"Every day"}');
  });

  it('keeps each translation with what its entry refers to when entries are reordered and reworded', () => {
    const protocol = withOptions([
      { label: { en: 'Friends', fr: 'Amis' }, type: 'friend' },
      { label: { en: 'Family', fr: 'Famille' }, type: 'family' },
    ]);
    expect(
      rewritten(protocol, [
        { label: { en: 'Relatives' }, type: 'family' },
        { label: { en: 'Close friends' }, type: 'friend' },
      ]),
    ).toMatchObject({
      options: [
        { label: { en: 'Relatives', fr: 'Famille' }, type: 'family' },
        { label: { en: 'Close friends', fr: 'Amis' }, type: 'friend' },
      ],
    });
  });

  it('carries nothing over to an entry reworded and pointed at something else', () => {
    const protocol = withOptions([
      { label: { en: 'Friends', fr: 'Amis' }, type: 'friend' },
      { label: { en: 'Family', fr: 'Famille' }, type: 'family' },
    ]);
    expect(
      JSON.stringify(
        rewritten(protocol, [
          { label: { en: 'Colleagues' }, type: 'colleague' },
          { label: { en: 'Family' }, type: 'family' },
        ]),
      ),
    ).toContain('{"en":"Colleagues"}');
  });

  it('carries nothing over to options that share a value', () => {
    const protocol = withOptions([
      { label: { en: 'Often', fr: 'Souvent' }, value: 1 },
      { label: { en: 'Rarely', fr: 'Rarement' }, value: 2 },
    ]);
    expect(
      rewritten(protocol, [
        { label: { en: 'Daily' }, value: 1 },
        { label: { en: 'Weekly' }, value: 1 },
      ]),
    ).toMatchObject({
      options: [
        { label: { en: 'Daily' }, value: 1 },
        { label: { en: 'Weekly' }, value: 1 },
      ],
    });
  });

  it('writes only the default language of a value that names other translations', () => {
    const protocol = makeProtocol();
    const normalized = normalizeOperations(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}`, {
        id: NAMES_PROMPT_ID,
        text: { en: 'Who?', fr: 'Qui ?' },
      }),
    ]);
    const applied = applyOperations(protocol, normalized);
    expect(applied.ok && promptText(applied.result)).toEqual({
      en: 'Who?',
      fr: 'Nommez',
    });
  });

  it('writes nothing new in another language of a text it adds', () => {
    const protocol = makeProtocol();
    const normalized = normalizeOperations(protocol, [
      op('set', `/stages/${NAMES_STAGE_ID}/minNodesNotice`, {
        en: 'Name at least two people',
        fr: 'Nommez au moins deux personnes',
      }),
    ]);
    expect(normalized).toEqual([
      op('set', `/stages/${NAMES_STAGE_ID}/minNodesNotice`, {
        en: 'Name at least two people',
      }),
    ]);
  });
});

describe('a fix that changes another language', () => {
  it.each([
    [
      'sets a translation',
      op('set', `/stages/${WELCOME_STAGE_ID}/content/fr`, '# Salut'),
    ],
    [
      'removes a translation',
      op('remove', `/stages/${WELCOME_STAGE_ID}/content/fr`),
    ],
    [
      'adds something translated',
      op('insert', '/stages/-', {
        id: 'support',
        type: 'Information',
        content: { en: '# Support', fr: '# Aide' },
      }),
    ],
  ])('is not offered when it %s', (_, operation) => {
    expect(recordFix(makeProtocol(), [operation]).targets).toBeNull();
  });

  it('is not offered when it writes a translation of a text an earlier edit adds', () => {
    expect(
      recordFix(makeProtocol(), [
        op('set', `/stages/${NAMES_STAGE_ID}/minNodesNotice`, {
          en: 'Name two people',
        }),
        op(
          'set',
          `/stages/${NAMES_STAGE_ID}/minNodesNotice/fr`,
          'Nommez deux personnes',
        ),
      ]).targets,
    ).toBeNull();
  });

  it('keeps the translations of a stage it removes and adds again with only the default language', () => {
    const protocol = makeProtocol();
    const [welcome] = protocol.stages;
    const { operations, targets } = recordFix(protocol, [
      op('remove', `/stages/${WELCOME_STAGE_ID}`),
      op('insert', `/stages/${NAMES_STAGE_ID}`, {
        ...welcome,
        label: 'Hello',
        content: { en: '# Hi there' },
      }),
    ]);
    expect(targets).not.toBeNull();
    const applied = applyOperations(protocol, operations);
    expect(
      applied.ok && (applied.result as CurrentProtocol).stages[0],
    ).toMatchObject({
      id: WELCOME_STAGE_ID,
      label: 'Hello',
      content: { en: '# Hi there', fr: '# Bonjour\n\nSalut' },
    });
  });

  it('is offered when it moves a stage that has translations', () => {
    const protocol = makeProtocol();
    const [welcome] = protocol.stages;
    expect(
      recordFix(protocol, [
        op('remove', `/stages/${WELCOME_STAGE_ID}`),
        op('insert', '/stages/-', welcome),
      ]).targets,
    ).not.toBeNull();
  });
});

describe('a fix that reaches outside the interview and its data model', () => {
  it.each([
    ['an asset', op('set', '/assetManifest/map', { id: 'map', value: 'x' })],
    ['the study details', op('remove', '/experiments')],
    ['the default language', op('set', '/localization/defaultLocale', 'fr')],
    ['the protocol’s name', op('set', '/name', 'Renamed')],
    ['Network Canvas’s wording', op('remove', '/interfaceText')],
  ])('is not offered when it edits %s', (_, operation) => {
    expect(fixStaysInBounds([operation])).toBe(false);
    expect(recordFix(makeProtocol(), [operation]).targets).toBeNull();
  });

  it('is offered for edits to stages and the codebook', () => {
    const operations = [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`,
        'Name people you know',
      ),
      op('set', `/codebook/node/${PERSON}/name`, 'Friend'),
    ];
    expect(fixStaysInBounds(operations)).toBe(true);
    expect(recordFix(makeProtocol(), operations).targets).not.toBeNull();
  });
});

describe('what counts as a placeholder', () => {
  const writes = (text: string) =>
    writesPlaceholder(
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text/en`,
        text,
      ),
    );

  it.each([
    '[PHONE NUMBER]',
    '[CORREO ELECTRÓNICO]',
    '[NUMÉRO DE TÉLÉPHONE]',
    '[ÖFFNUNGSZEITEN]',
    '[热线名称]',
    '[رقم الهاتف]',
    '[UNIVERSITY’S ETHICS OFFICE]',
    '[HELPLINE NAME, E.G. SAMARITANS]',
    '[PHONE NUMBER: 24H]',
    '[NAME (OPTIONAL)]',
    '[ORGANISATION & PHONE]',
    '[姓]',
    '[名]',
  ])('reads %s as one', (placeholder) => {
    expect(writes(`Call ${placeholder} now`)).toBe(true);
  });

  it.each([
    'Call [NHS 111](https://111.nhs.uk) now',
    'See note [1]',
    'Tick the box [ ]',
    'Choose one [optional]',
    'Tick [X] to agree',
    'Option [A]',
    'Montant en [€]',
    'No brackets at all',
  ])('does not read "%s" as one', (text) => {
    expect(writes(text)).toBe(false);
  });
});

describe('recordFix', () => {
  it('records what the reviewed protocol held at each target', () => {
    const record = recordFix(makeProtocol(), [
      op(
        'set',
        `/stages/${NAMES_STAGE_ID}/prompts/${NAMES_PROMPT_ID}/text`,
        'Name people you know',
      ),
    ]);
    expect(record.targets).toEqual([
      { op: 'set', present: true, value: 'Name people' },
    ]);
  });

  it('records no targets for edits that never applied to the reviewed protocol', () => {
    expect(
      recordFix(makeProtocol(), [op('set', '/stages/gone/label', 'x')]).targets,
    ).toBeNull();
  });
});

describe('a fix that writes a placeholder', () => {
  it('is not offered when the placeholder is in something it adds', () => {
    const record = recordFix(makeProtocol(), [
      op('insert', '/stages/-', {
        id: 'support',
        type: 'Information',
        label: 'Support',
        text: { en: 'Call [PHONE NUMBER]' },
      }),
    ]);
    expect(record.targets).toBeNull();
    expect(
      recordFix(makeProtocol(), [
        op('insert', '/stages/-', { id: 'plain', label: 'Plain' }),
      ]).targets,
    ).not.toBeNull();
  });
});

describe('editProtocol', () => {
  it('edits a protocol whose API key the host withholds, and adds no value to it', async () => {
    const protocol = makeProtocol();
    const withheld = { type: 'apikey', name: 'Map key' };
    Object.assign(protocol, { assetManifest: { 'map-key': withheld } });
    const edit = await editProtocol(protocol, [
      op('set', '/description', 'A study of support'),
    ]);

    expect(edit).toMatchObject({ ok: true });
    expect(edit.ok && edit.protocol.assetManifest).toEqual({
      'map-key': withheld,
    });
  });

  it('returns the edited protocol when the result is valid', async () => {
    const protocol = makeProtocol();
    const edit = await editProtocol(protocol, [
      op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Welcome to the study'),
      op('set', `/stages/${WELCOME_STAGE_ID}/content/en`, '# Hi'),
    ]);
    expect(edit.ok).toBe(true);
    if (!edit.ok) return;
    expect(edit.protocol.stages[0]).toMatchObject({
      label: 'Welcome to the study',
      content: { en: '# Hi', fr: '# Bonjour\n\nSalut' },
    });
    expect(protocol.stages[0]).toEqual(makeProtocol().stages[0]);
  });

  it('refuses edits that leave the protocol invalid', async () => {
    const edit = await editProtocol(makeProtocol(), [
      // A stage type that does not exist.
      op('set', `/stages/${WELCOME_STAGE_ID}/type`, 'NotAStage'),
    ]);
    expect(edit).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses edits that remove a type a stage refers to', async () => {
    const edit = await editProtocol(makeProtocol(), [
      op('remove', `/codebook/node/${PERSON}`),
    ]);
    expect(edit).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reports edits that do not apply as changed', async () => {
    expect(
      await editProtocol(makeProtocol(), [op('remove', '/stages/zzz')]),
    ).toEqual({ ok: false, reason: 'changed' });
  });
});
