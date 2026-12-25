import { describe, expect, test } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type { FramingId } from '@codaco/protocol-validation';
import type { NcEdge, NcNode } from '@codaco/shared-consts';

import { resolveInterviewIntl } from '../../../i18n/resolveIntl';
import { contentFormatFor } from '../../../localization/contentFormat';
import {
  distinctNames,
  labelWrites,
  wordsForUnnamed,
  wordsToSave,
} from '../generatedLabels';
import {
  type Family,
  nameFingerprint,
  readFamily,
  type PedigreeConfig,
} from '../model';
import { config, configWithoutGenderIdentity, link, person } from './fixtures';
import { pedigreeWordsIn } from './pedigreeWords';

const intl = resolveInterviewIntl();
const words = pedigreeWordsIn();

/** The words that leaving saves as names, by person id. */
const saving = (
  family: Family,
  framing: FramingId = 'gendered',
  format: Parameters<typeof wordsForUnnamed>[2] = intl,
) => wordsToSave(family, wordsForUnnamed(family, framing, format, words));

/** The words saved for the participant's relatives, keyed by person id. */
function labelsOf(
  nodes: NcNode[],
  edges: NcEdge[],
  framing: FramingId = 'gendered',
  stageConfig: PedigreeConfig = config,
) {
  const family = readFamily(nodes, edges, stageConfig);
  return Object.fromEntries(
    [...saving(family, framing)].filter(([id]) => id !== family.egoId),
  );
}

const woman = (id: string, extra = {}) =>
  person(id, { gender: ['woman'], sex: ['female'], ...extra });
const man = (id: string, extra = {}) =>
  person(id, { gender: ['man'], sex: ['male'], ...extra });

/** The participant and their two parents, unnamed. */
const parents = [person('ego', { isEgo: true }), woman('mum'), man('dad')];
const parentLinks = [
  link('mum', 'dad', 'partner'),
  link('mum', 'ego', 'biological'),
  link('dad', 'ego', 'biological'),
];
/** A full sibling of the participant. */
const siblingLinks = (id: string) => [
  link('mum', id, 'biological'),
  link('dad', id, 'biological'),
];

describe('wordsToSave', () => {
  test('people with a kinship word of their own are given it unchanged, without the canvas’s soft hyphens', () => {
    const labels = labelsOf(
      [
        person('ego', { isEgo: true, name: 'Ari' }),
        // No gender identity: a biological mother, by sex at birth.
        person('mum', { sex: ['female'] }),
        man('dad'),
        woman('sis'),
        woman('named', { name: 'Julie' }),
      ],
      [
        link('mum', 'ego', 'biological'),
        link('dad', 'ego', 'biological'),
        link('mum', 'sis', 'biological'),
        link('dad', 'sis', 'biological'),
        link('mum', 'named', 'biological'),
        link('dad', 'named', 'biological'),
      ],
    );
    expect(labels).toEqual({
      mum: 'Biological mother',
      dad: 'Father',
      sis: 'Sister',
    });
  });

  test('the participant is never given a kinship label, named or not', () => {
    const labels = labelsOf(parents, parentLinks);
    expect(labels).not.toHaveProperty('ego');
    expect(labels).toEqual({ mum: 'Mother', dad: 'Father' });
  });

  test('two sisters are told apart by their named partners', () => {
    expect(
      labelsOf(
        [
          ...parents,
          woman('sis1'),
          woman('sis2'),
          man('tom', { name: 'Tom' }),
          man('sam', { name: 'Sam' }),
        ],
        [
          ...parentLinks,
          ...siblingLinks('sis1'),
          ...siblingLinks('sis2'),
          link('sis1', 'tom', 'partner'),
          link('sis2', 'sam', 'partner'),
        ],
      ),
    ).toMatchObject({
      sis1: 'Sister (partner of Tom)',
      sis2: 'Sister (partner of Sam)',
    });
  });

  test('someone described through a relative told apart by a qualifier is described through that relative’s kinship word alone (ruling 5)', () => {
    const nodes = [
      ...parents,
      woman('kasia', { name: 'Kasia' }),
      woman('sis1'),
      woman('sis2'),
      man('tom', { name: 'Tom' }),
      man('raj', { name: 'Raj' }),
      man('ex'),
    ];
    const edges = [
      ...parentLinks,
      ...siblingLinks('kasia'),
      ...siblingLinks('sis1'),
      ...siblingLinks('sis2'),
      link('sis1', 'tom', 'partner'),
      link('sis2', 'raj', 'partner'),
      link('sis1', 'ex', 'partner', { current: false }),
    ];
    expect(labelsOf(nodes, edges)).toMatchObject({
      sis1: 'Sister (partner of Tom)',
      ex: 'Sister’s former partner',
    });
    // Two such people, whose labels then match, are told apart.
    const both = labelsOf(
      [...nodes, man('ex2')],
      [...edges, link('sis2', 'ex2', 'partner', { current: false })],
    );
    expect(both.ex).not.toBe(both.ex2);
    for (const id of ['ex', 'ex2']) {
      expect(both[id]).not.toMatch(/\(partner of (Tom|Raj)\)’s/);
    }
  });

  test('a partnership that has ended is named as one', () => {
    expect(
      labelsOf(
        [
          ...parents,
          woman('sis1'),
          woman('sis2'),
          man('tom', { name: 'Tom' }),
          man('sam', { name: 'Sam' }),
        ],
        [
          ...parentLinks,
          ...siblingLinks('sis1'),
          ...siblingLinks('sis2'),
          link('sis1', 'tom', 'partner', { current: false }),
          link('sis2', 'sam', 'partner'),
        ],
      ),
    ).toMatchObject({
      sis1: 'Sister (former partner of Tom)',
      sis2: 'Sister (partner of Sam)',
    });
    expect(
      labelsOf(
        [person('ego', { isEgo: true }), woman('ex1'), woman('ex2')],
        [
          link('ego', 'ex1', 'partner', { current: false }),
          link('ego', 'ex2', 'partner', { current: false }),
        ],
      ),
    ).toEqual({ ex1: 'Former partner 1', ex2: 'Former partner 2' });
  });

  test('someone described through a relative is described by that relative’s own label', () => {
    const labels = labelsOf(
      [
        woman('ego', { isEgo: true }),
        woman('ruth', { name: 'Ruth' }),
        woman('miriam', { name: 'Miriam' }),
        man('isaac', { name: 'Isaac' }),
        man('miriamsDad'),
        man('isaacsDad'),
        man('isaacsGrandad'),
      ],
      [
        link('ruth', 'ego', 'biological'),
        link('miriam', 'ruth', 'biological'),
        link('isaac', 'ruth', 'biological'),
        link('miriamsDad', 'miriam', 'biological'),
        link('isaacsDad', 'isaac', 'biological'),
        link('isaacsGrandad', 'isaacsDad', 'biological'),
      ],
    );
    expect(labels).toMatchObject({
      miriamsDad: 'Great-grandfather (parent of Miriam)',
      isaacsDad: 'Great-grandfather (parent of Isaac)',
      // Not through his son's qualified label, but through the nearest
      // relative known by a label of their own.
      isaacsGrandad: 'Isaac’s grandfather',
    });
  });

  test('someone beyond the kinship words is described through one relative, never through a description', () => {
    const labels = labelsOf(
      [
        person('ego', { isEgo: true }),
        woman('mum'),
        woman('nan'),
        woman('aunt'),
        person('cousin'),
        man('cousinsSon'),
        woman('cousinsGranddaughter'),
        woman('cousinsSonsPartner'),
      ],
      [
        link('mum', 'ego', 'biological'),
        link('nan', 'mum', 'biological'),
        link('nan', 'aunt', 'biological'),
        link('aunt', 'cousin', 'biological'),
        link('cousin', 'cousinsSon', 'biological'),
        link('cousinsSon', 'cousinsGranddaughter', 'biological'),
        link('cousinsSon', 'cousinsSonsPartner', 'partner'),
      ],
    );
    expect(labels).toMatchObject({
      cousinsSon: 'Cousin’s son',
      cousinsGranddaughter: 'Cousin’s granddaughter',
      cousinsSonsPartner: 'Cousin’s daughter-in-law',
    });
    for (const label of Object.values(labels)) {
      expect(label.split('’s ').length).toBeLessThanOrEqual(2);
    }
  });

  test('a plain kinship word is the nearest relative to describe someone through', () => {
    const labels = labelsOf(
      [
        woman('ego', { isEgo: true }),
        woman('mum'),
        woman('nan'),
        woman('greatNan'),
        woman('greatGreatNan'),
      ],
      [
        link('mum', 'ego', 'biological'),
        link('nan', 'mum', 'biological'),
        link('greatNan', 'nan', 'biological'),
        link('greatGreatNan', 'greatNan', 'biological'),
      ],
    );
    expect(labels.greatGreatNan).toBe('Great-grandmother’s mother');
  });

  test('two sisters are told apart by their named children', () => {
    expect(
      labelsOf(
        [
          ...parents,
          woman('sis1'),
          woman('sis2'),
          woman('julie', { name: 'Julie' }),
          man('kim', { name: 'Kim' }),
        ],
        [
          ...parentLinks,
          ...siblingLinks('sis1'),
          ...siblingLinks('sis2'),
          link('sis1', 'julie', 'biological'),
          link('sis2', 'kim', 'biological'),
        ],
      ),
    ).toMatchObject({
      sis1: 'Sister (parent of Julie)',
      sis2: 'Sister (parent of Kim)',
    });
  });

  test('a named child is preferred to a partner known only by a kinship word', () => {
    const labels = labelsOf(
      [
        ...parents,
        woman('sis1'),
        woman('sis2'),
        man('partner1'),
        man('partner2', { name: 'Sam' }),
        woman('julie', { name: 'Julie' }),
        man('kim', { name: 'Kim' }),
      ],
      [
        ...parentLinks,
        ...siblingLinks('sis1'),
        ...siblingLinks('sis2'),
        link('sis1', 'partner1', 'partner'),
        link('sis2', 'partner2', 'partner'),
        link('sis1', 'julie', 'biological'),
        link('sis2', 'kim', 'biological'),
      ],
    );
    expect(labels).toMatchObject({
      sis1: 'Sister (parent of Julie)',
      sis2: 'Sister (parent of Kim)',
    });
  });

  test('with nobody nearby named, a relative’s own kinship word tells them apart', () => {
    expect(
      labelsOf(
        [
          ...parents,
          woman('sis1'),
          woman('sis2'),
          woman('niece'),
          man('nephew'),
        ],
        [
          ...parentLinks,
          ...siblingLinks('sis1'),
          ...siblingLinks('sis2'),
          link('sis1', 'niece', 'biological'),
          link('sis2', 'nephew', 'biological'),
        ],
      ),
    ).toMatchObject({
      sis1: 'Sister (parent of Niece)',
      sis2: 'Sister (parent of Nephew)',
      niece: 'Niece',
      nephew: 'Nephew',
    });
  });

  test('half-sisters with different named parents are told apart by them', () => {
    expect(
      labelsOf(
        [
          person('ego', { isEgo: true }),
          woman('mum'),
          man('dad'),
          woman('ana', { name: 'Ana' }),
          woman('bea', { name: 'Bea' }),
          woman('half1'),
          woman('half2'),
        ],
        [
          link('mum', 'ego', 'biological'),
          link('dad', 'ego', 'biological'),
          link('ana', 'half1', 'biological'),
          link('dad', 'half1', 'biological'),
          link('bea', 'half2', 'biological'),
          link('dad', 'half2', 'biological'),
        ],
      ),
    ).toMatchObject({
      half1: 'Half-sister (child of Ana)',
      half2: 'Half-sister (child of Bea)',
    });
  });

  test('a parent both sisters share does not tell them apart, so they are numbered', () => {
    expect(
      labelsOf(
        [
          person('ego', { isEgo: true }),
          woman('mum', { name: 'Ana' }),
          man('dad', { name: 'Bob' }),
          woman('sis1'),
          woman('sis2'),
        ],
        [...parentLinks, ...siblingLinks('sis1'), ...siblingLinks('sis2')],
      ),
    ).toEqual({ sis1: 'Sister 1', sis2: 'Sister 2' });
  });

  test('a kinship word that matches a typed name, in any case or spacing, is qualified', () => {
    expect(
      labelsOf(
        [
          ...parents,
          woman('sis'),
          woman('julie', { name: 'Julie' }),
          person('friend', { name: ' sister ' }),
        ],
        [
          ...parentLinks,
          ...siblingLinks('sis'),
          link('sis', 'julie', 'biological'),
          link('ego', 'friend', 'partner'),
        ],
      ),
    ).toMatchObject({ sis: 'Sister (parent of Julie)' });
  });

  test('a typed name is compared without case in the interview’s language, not the device’s', () => {
    // In Turkish the capital of "i" is "İ", so "SİSTER" is "Sister" in
    // capitals; in English it lowercases to an "i" with a combining dot.
    const turkish = createAppIntl({ locale: 'tr' });
    const labels = saving(
      readFamily(
        [...parents, woman('sis'), person('friend', { name: 'SİSTER' })],
        [
          ...parentLinks,
          ...siblingLinks('sis'),
          link('ego', 'friend', 'partner'),
        ],
        config,
      ),
      'gendered',
      turkish,
    );
    expect(labels.get('sis')).toBe('Sister (your sibling)');
  });

  test('the participant can tell someone apart when no one named can', () => {
    expect(
      labelsOf(
        [...parents, woman('sis'), person('friend', { name: 'Sister' })],
        [
          ...parentLinks,
          ...siblingLinks('sis'),
          link('ego', 'friend', 'partner'),
        ],
      ),
    ).toMatchObject({ sis: 'Sister (your sibling)' });
  });

  test('numbers people no relative tells apart in the order they were added, around typed names', () => {
    const labels = labelsOf(
      [
        ...parents,
        woman('c'),
        woman('a'),
        woman('b'),
        person('friend', { name: 'Sister 2' }),
      ],
      [
        ...parentLinks,
        ...siblingLinks('c'),
        ...siblingLinks('a'),
        ...siblingLinks('b'),
        link('ego', 'friend', 'partner'),
      ],
    );
    expect(labels).toMatchObject({
      c: 'Sister 1',
      a: 'Sister 3',
      b: 'Sister 4',
    });
  });

  test('family members not connected to the participant are numbered, or told apart by named partners', () => {
    expect(
      labelsOf([...parents, person('x'), person('y')], parentLinks),
    ).toMatchObject({ x: 'Relative 1', y: 'Relative 2' });
    expect(
      labelsOf(
        [
          ...parents,
          person('x'),
          person('y'),
          person('lee', { name: 'Lee' }),
          person('kai', { name: 'Kai' }),
        ],
        [
          ...parentLinks,
          link('x', 'lee', 'partner'),
          link('y', 'kai', 'partner'),
        ],
      ),
    ).toMatchObject({
      x: 'Relative (partner of Lee)',
      y: 'Relative (partner of Kai)',
    });
  });

  test('gamete framing: egg and sperm parents, and siblings told apart by partners', () => {
    expect(
      labelsOf(
        [
          ...parents,
          woman('sis'),
          man('bro'),
          man('tom', { name: 'Tom' }),
          woman('ana', { name: 'Ana' }),
        ],
        [
          ...parentLinks,
          ...siblingLinks('sis'),
          ...siblingLinks('bro'),
          link('sis', 'tom', 'partner'),
          link('bro', 'ana', 'partner'),
        ],
        'gamete',
      ),
    ).toEqual({
      mum: 'Egg parent',
      dad: 'Sperm parent',
      sis: 'Sibling (partner of Tom)',
      bro: 'Sibling (partner of Ana)',
    });
  });

  test('gendered framing: a sister and a brother keep their own words', () => {
    expect(
      labelsOf(
        [...parents, woman('sis'), man('bro')],
        [...parentLinks, ...siblingLinks('sis'), ...siblingLinks('bro')],
      ),
    ).toEqual({ mum: 'Mother', dad: 'Father', sis: 'Sister', bro: 'Brother' });
  });

  test('without gender identity, the gendered words follow sex at birth', () => {
    const nodes = [
      person('ego', { isEgo: true }),
      person('mum', { sex: ['female'] }),
      person('dad', { sex: ['male'] }),
      person('sis1', { sex: ['female'] }),
      person('sis2', { sex: ['female'] }),
      person('tom', { name: 'Tom' }),
      person('sam', { name: 'Sam' }),
    ];
    const edges = [
      ...parentLinks,
      ...siblingLinks('sis1'),
      ...siblingLinks('sis2'),
      link('sis1', 'tom', 'partner'),
      link('sis2', 'sam', 'partner'),
    ];
    expect(
      labelsOf(nodes, edges, 'gendered', configWithoutGenderIdentity),
    ).toEqual({
      mum: 'Mother',
      dad: 'Father',
      sis1: 'Sister (partner of Tom)',
      sis2: 'Sister (partner of Sam)',
    });
    // With gender identity collected but not answered, the same people take
    // neutral words.
    expect(labelsOf(nodes, edges)).toMatchObject({
      sis1: 'Sibling (partner of Tom)',
      sis2: 'Sibling (partner of Sam)',
    });
  });

  test('every label is distinct from the others and from every typed name', () => {
    const nodes = [
      person('ego', { isEgo: true, name: 'Ari' }),
      woman('mum'),
      man('dad'),
      woman('nan'),
      woman('nan2'),
      man('grandad'),
      woman('s1'),
      woman('s2'),
      woman('s3'),
      person('x'),
      person('y'),
      person('named', { name: 'Sister 1' }),
    ];
    const edges = [
      ...parentLinks,
      link('nan', 'mum', 'biological'),
      link('nan2', 'dad', 'biological'),
      link('grandad', 'dad', 'biological'),
      ...siblingLinks('s1'),
      ...siblingLinks('s2'),
      ...siblingLinks('s3'),
    ];
    for (const framing of ['gendered', 'gamete'] as const) {
      const labels = Object.values(labelsOf(nodes, edges, framing));
      const comparable = labels.map((label) => label.toLowerCase());
      expect(new Set(comparable).size).toBe(labels.length);
      expect(comparable).not.toContain('sister 1');
      expect(comparable).not.toContain('ari');
    }
  });
});

describe('wordsForUnnamed', () => {
  const nodes = [
    person('ego', { isEgo: true, name: 'Ari' }),
    person('mum', { sex: ['female'] }),
    man('dad'),
    woman('sis1'),
    woman('sis2'),
    man('tom', { name: 'Tom' }),
    man('sam', { name: 'Sam' }),
    person('kid1'),
    person('kid2'),
  ];
  const edges = [
    link('mum', 'ego', 'biological'),
    link('dad', 'ego', 'biological'),
    link('mum', 'sis1', 'biological'),
    link('dad', 'sis1', 'biological'),
    link('mum', 'sis2', 'biological'),
    link('dad', 'sis2', 'biological'),
    link('sis1', 'tom', 'partner'),
    link('sis2', 'sam', 'partner'),
    link('ego', 'kid1', 'biological'),
    link('ego', 'kid2', 'biological'),
  ];

  test('gives each person without a name the words saved for them, and no one who has a name', () => {
    const family = readFamily(nodes, edges, config);
    for (const framing of ['gendered', 'gamete'] as const) {
      const shown = wordsForUnnamed(family, framing, intl, words);
      const saved = saving(family, framing);
      expect(saved.size).toBe(6);
      for (const [id, label] of saved) {
        // The canvas keeps only the soft hyphens a long word may break at.
        expect(shown.get(id)?.replace(/\u00AD/g, '')).toBe(label);
      }
      // The participant, Tom and Sam have names.
      expect([...shown.keys()]).toEqual([...saved.keys()]);
    }
    expect(
      Object.fromEntries(wordsForUnnamed(family, 'gendered', intl, words)),
    ).toEqual({
      mum: 'Bio\u00ADlogical mother',
      dad: 'Father',
      sis1: 'Sister (partner of Tom)',
      sis2: 'Sister (partner of Sam)',
      kid1: 'Child 1',
      kid2: 'Child 2',
    });
  });

  test('someone who has a name the stage cannot read is given words, but none to save', () => {
    const family = readFamily(
      [
        person('ego', { isEgo: true }),
        woman('mum'),
        man('dad'),
        // Their name was encrypted on another stage.
        woman('sis1', { name: [181, 22, 9, 240] }),
        woman('sis2'),
        man('tom', { name: 'Tom' }),
        man('sam', { name: 'Sam' }),
      ],
      [
        ...parentLinks,
        ...siblingLinks('sis1'),
        ...siblingLinks('sis2'),
        link('sis2', 'tom', 'partner'),
        link('sis1', 'sam', 'partner'),
      ],
      config,
    );
    const saved = saving(family);
    expect(saved.has('sis1')).toBe(false);
    expect(saved.get('sis2')).toBe('Sister (partner of Tom)');
    expect(wordsForUnnamed(family, 'gendered', intl, words).get('sis1')).toBe(
      'Sister (partner of Sam)',
    );
  });
});

// The Family Pedigree saves "You" as the name of the participant's node
// (Josh, 1 Dec 2026), as it saves words for each unnamed relative.
describe('the words for the participant', () => {
  test('saves "You" for the participant when their node holds no name', () => {
    const family = readFamily(parents, parentLinks, config);
    const labels = saving(family);
    expect(labels.get('ego')).toBe('You');
    expect(
      labelWrites(family, labels, config.nameAttribute, new Map()).toWrite.get(
        'ego',
      ),
    ).toBe('You');
  });

  test('keeps a name that the participant’s node already holds', () => {
    const family = readFamily(
      [person('ego', { isEgo: true, name: 'Ari' }), woman('mum'), man('dad')],
      parentLinks,
      config,
    );
    expect([...saving(family).keys()]).toEqual(['mum', 'dad']);
  });

  test('saves "You" again over a label that it saved on an earlier visit, and keeps one that is still current', () => {
    const family = readFamily(
      [person('ego', { isEgo: true, name: 'You' }), woman('mum'), man('dad')],
      parentLinks,
      config,
      { ego: nameFingerprint('You') },
    );
    const labels = saving(family);
    expect(labels.get('ego')).toBe('You');
    expect(
      Object.fromEntries(
        labelWrites(family, labels, config.nameAttribute, new Map()).held,
      ),
    ).toEqual({ ego: 'You' });
  });

  test('shows "You" for a name that the stage cannot read, and saves nothing over it', () => {
    const family = readFamily(
      [
        person('ego', { isEgo: true, name: [1, 22, 9, 240, 77, 3] }),
        woman('mum'),
        man('dad'),
      ],
      parentLinks,
      config,
    );
    expect([...saving(family).keys()]).toEqual(['mum', 'dad']);
    expect(wordsForUnnamed(family, 'gendered', intl, words).get('ego')).toBe(
      'You',
    );
  });
});

describe('encrypted names', () => {
  const ciphertext = (seed: number) => [seed, 22, 9, 240, 77, 3];

  test('a decrypted typed name is a name, and no one’s words repeat it', () => {
    const family = readFamily(
      [
        person('ego', { isEgo: true }),
        woman('mum'),
        man('dad'),
        // Typed as "Sister", and stored encrypted.
        woman('sis1', { name: ciphertext(1) }),
        woman('sis2'),
        man('tom', { name: 'Tom' }),
      ],
      [
        ...parentLinks,
        ...siblingLinks('sis1'),
        ...siblingLinks('sis2'),
        link('sis2', 'tom', 'partner'),
      ],
      config,
      {},
      new Map([['sis1', 'Sister']]),
    );
    expect(wordsForUnnamed(family, 'gendered', intl, words).has('sis1')).toBe(
      false,
    );
    expect(saving(family).get('sis2')).toBe('Sister (partner of Tom)');
  });

  test('a label already held, read through decryption, is kept rather than written again', () => {
    const family = readFamily(
      [
        person('ego', { isEgo: true }),
        woman('mum', { name: ciphertext(1) }),
        man('dad', { name: ciphertext(2) }),
        woman('sis'),
      ],
      [...parentLinks, ...siblingLinks('sis')],
      config,
      {
        mum: nameFingerprint(ciphertext(1)),
        dad: nameFingerprint(ciphertext(2)),
      },
    );
    const labels = saving(family);
    expect(Object.fromEntries(labels)).toEqual({
      ego: 'You',
      mum: 'Mother',
      dad: 'Father',
      sis: 'Sister',
    });
    // The mother's stored label still reads "Mother"; the father's was saved
    // under another framing, and the sister has none.
    const decrypted = new Map([
      ['mum', 'Mother'],
      ['dad', 'Sperm parent'],
    ]);
    const { held, toWrite } = labelWrites(
      family,
      labels,
      config.nameAttribute,
      decrypted,
    );
    expect(Object.fromEntries(held)).toEqual({ mum: ciphertext(1) });
    expect(Object.fromEntries(toWrite)).toEqual({
      ego: 'You',
      dad: 'Father',
      sis: 'Sister',
    });
    // Without the decrypted text, nothing encrypted can be known to be held.
    expect([
      ...labelWrites(
        family,
        labels,
        config.nameAttribute,
        new Map(),
      ).toWrite.keys(),
    ]).toEqual(['ego', 'mum', 'dad', 'sis']);
  });

  test('a label held as text is kept', () => {
    const family = readFamily(
      [person('ego', { isEgo: true }), woman('mum', { name: 'Mother' })],
      [link('mum', 'ego', 'biological')],
      config,
      { mum: nameFingerprint('Mother') },
    );
    const labels = saving(family);
    expect(
      Object.fromEntries(
        labelWrites(family, labels, config.nameAttribute, new Map()).held,
      ),
    ).toEqual({ mum: 'Mother' });
  });
});

describe('soft hyphens', () => {
  test('saved labels never carry the soft hyphens the canvas shows', () => {
    const family = readFamily(
      [
        person('ego', { isEgo: true }),
        woman('mum'),
        woman('nan'),
        man('sam', { name: 'Sam' }),
        woman('sd1'),
        woman('sd2'),
        man('tom', { name: 'Tom' }),
        man('al', { name: 'Al' }),
      ],
      [
        link('mum', 'ego', 'biological'),
        link('nan', 'mum', 'biological'),
        link('ego', 'sam', 'partner'),
        link('sam', 'sd1', 'biological'),
        link('sam', 'sd2', 'biological'),
        link('sd1', 'tom', 'partner'),
        link('sd2', 'al', 'partner'),
      ],
      config,
    );
    const shown = wordsForUnnamed(family, 'gendered', intl, words);
    const saved = saving(family);
    // The canvas breaks long kinship words at their soft hyphens.
    expect(shown.get('nan')).toBe('Maternal grand­mother');
    expect(shown.get('sd1')).toBe('Step­daughter (partner of Tom)');
    // What is saved reads the same, without them.
    expect(Object.fromEntries(saved)).toMatchObject({
      nan: 'Maternal grandmother',
      sd1: 'Stepdaughter (partner of Tom)',
    });
    for (const label of saved.values()) {
      expect(label).not.toContain('­');
    }
    expect(saved.get('sd2')).toBe('Stepdaughter (partner of Al)');
  });
});

describe('distinctNames', () => {
  /**
   * The names of a family whose Label shows the name attribute, with
   * `labels` in place of what the Label shows for the people it lists.
   */
  const namesOf = (
    nodes: NcNode[],
    edges: NcEdge[],
    labels: Readonly<Record<string, string>> = {},
  ) => {
    const family = readFamily(nodes, edges, config);
    const unnamed = wordsForUnnamed(family, 'gendered', intl, words);
    return Object.fromEntries(
      distinctNames(
        family,
        new Map(
          family.people.map(({ id, name }) => [
            id,
            labels[id] ?? name ?? unnamed.get(id) ?? '',
          ]),
        ),
        intl,
        words,
      ),
    );
  };

  test('keeps every label no one else shares', () => {
    expect(
      namesOf(
        [person('ego', { isEgo: true }), woman('mum', { name: 'Rosa' })],
        [link('mum', 'ego', 'biological')],
      ),
    ).toEqual({ ego: 'You', mum: 'Rosa' });
  });

  test('never alters or adds to a typed name, even one shared', () => {
    const names = namesOf(
      [
        person('ego', { isEgo: true }),
        man('dad', { name: 'José García' }),
        woman('mum', { name: 'Maria' }),
        man('uncle', { name: 'José García' }),
        woman('aunt', { name: 'Lucia' }),
        man('grandad', { name: 'José García' }),
        man('spaced', { name: '  Tom ' }),
      ],
      [
        link('mum', 'dad', 'partner'),
        link('dad', 'ego', 'biological'),
        link('mum', 'ego', 'biological'),
        link('uncle', 'aunt', 'partner'),
        link('grandad', 'dad', 'biological'),
        link('spaced', 'ego', 'social'),
      ],
    );
    expect(names).toMatchObject({
      dad: 'José García',
      uncle: 'José García',
      grandad: 'José García',
      mum: 'Maria',
      spaced: '  Tom ',
    });
  });

  /** Two named sisters, one of whom has a partner who is named. */
  const sisters = (first: string, second: string) => [
    ...parents,
    woman('sis1', { name: first }),
    woman('sis2', { name: second }),
    man('tom', { name: 'Tom' }),
  ];
  const sisterLinks = [
    ...parentLinks,
    ...siblingLinks('sis1'),
    ...siblingLinks('sis2'),
    link('sis1', 'tom', 'partner'),
  ];

  test('tells apart named people whose Labels read the same but not as their names do', () => {
    // A Label that shows initials.
    const names = namesOf(sisters('Ann Bell', 'Amy Boyd'), sisterLinks, {
      sis1: 'A.B.',
      sis2: 'A.B.',
    });
    expect(names).toMatchObject({ sis1: 'A.B. 1', sis2: 'A.B. 2' });
  });

  test('keeps two equal typed names as typed, whatever isolates or spaces the Label shows them with', () => {
    const names = namesOf(sisters('سارة', ' سارة'), sisterLinks, {
      sis1: '\u2068سارة\u2069',
      sis2: '\u2068سارة\u2069',
    });
    expect(names).toMatchObject({
      sis1: '\u2068سارة\u2069',
      sis2: '\u2068سارة\u2069',
    });
  });

  test('tells apart from a typed name someone else whose Label reads the same, and leaves the typed name', () => {
    const names = namesOf(sisters('Ann Bell', 'AB'), sisterLinks, {
      sis1: 'AB',
    });
    expect(names).toMatchObject({ sis1: 'AB (partner of Tom)', sis2: 'AB' });
  });

  test('tries the next relative of the same kind when the text through the first is taken', () => {
    const names = namesOf(
      [
        ...sisters('Ann Bell', 'Amy Boyd'),
        man('sam', { name: 'Sam' }),
        man('lee', { name: 'Lee' }),
        man('friend', { name: 'Kit' }),
      ],
      [
        ...sisterLinks,
        link('sis1', 'sam', 'partner'),
        link('sis2', 'lee', 'partner'),
      ],
      { sis1: 'AB', sis2: 'AB', friend: 'AB (partner of Tom)' },
    );
    expect(names).toMatchObject({
      sis1: 'AB (partner of Sam)',
      sis2: 'AB (partner of Lee)',
      friend: 'AB (partner of Tom)',
    });
  });

  test('the participant is always "You", and no one else is called so', () => {
    const names = namesOf(
      [person('ego', { isEgo: true, name: 'Ari' }), woman('mum')],
      [link('mum', 'ego', 'biological')],
      { ego: 'Ari', mum: 'You' },
    );
    expect(names).toEqual({ ego: 'You', mum: 'You (your parent)' });
  });

  test('tells apart unnamed people whose labels match', () => {
    const family = readFamily(
      [
        person('ego', { isEgo: true }),
        person('a'),
        person('b'),
        man('kim', { name: 'Kim' }),
      ],
      [
        link('ego', 'a', 'biological'),
        link('ego', 'b', 'biological'),
        link('a', 'kim', 'biological'),
      ],
      config,
    );
    // As when a relative being added is labelled by the relation chosen,
    // before their kind of tie is.
    const names = distinctNames(
      family,
      new Map([
        ['ego', 'You'],
        ['a', 'Child'],
        ['b', 'Child'],
        ['kim', 'Kim'],
      ]),
      intl,
      words,
    );
    expect(names.get('a')).not.toBe(names.get('b'));
    expect(names.get('a')).toMatch(/^Child/);
    expect(names.get('kim')).toBe('Kim');
  });
});

// A label is made from the protocol's words, so its number is written as the
// protocol's language writes numbers, whatever the interface's language is.
test('numbers a label in the language of the words it is made from', () => {
  const family = readFamily(
    [person('ego', { isEgo: true }), woman('ex1'), woman('ex2')],
    [
      link('ego', 'ex1', 'partner', { current: false }),
      link('ego', 'ex2', 'partner', { current: false }),
    ],
    config,
  );
  const labels = saving(family, 'gendered', contentFormatFor('ar-EG'));
  expect(Object.fromEntries(labels)).toEqual({
    ego: 'You',
    ex1: 'Former partner ١',
    ex2: 'Former partner ٢',
  });
});
