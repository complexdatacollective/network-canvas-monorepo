import { describe, expect, it } from 'vitest';

import type { FramingId } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
} from '@codaco/shared-consts';

import { testTypeId } from '../../../__tests__/testIds';
import { resolveInterviewIntl } from '../../../i18n/resolveIntl';
import {
  config,
  configWithoutGenderIdentity as labelConfig,
  encryptedPerson,
  link,
  person,
} from '../../FamilyPedigree/__tests__/fixtures';
import { pedigreeWordsIn } from '../../FamilyPedigree/__tests__/pedigreeWords';
import { evaluateCompleteness } from '../../FamilyPedigree/completeness';
import {
  labelWrites,
  wordsForUnnamed,
  wordsToSave,
} from '../../FamilyPedigree/generatedLabels';
import { planAddRelative, readFamily } from '../../FamilyPedigree/model';
import {
  participantsFamily,
  peopleCutOff,
  peopleCutOffByChange,
  planRemovePerson,
  readParticipantsFamily,
} from '../membership';

const intl = resolveInterviewIntl();
const words = pedigreeWordsIn();

const ego = person('ego', { isEgo: true, sex: ['female'] });
const mum = person('mum', { name: 'Rose', sex: ['female'] });
const dad = person('dad', { sex: ['male'] });
const family = [ego, mum, dad];
const familyLinks = [
  link('mum', 'dad', 'partner'),
  link('mum', 'ego', 'biological'),
  link('dad', 'ego', 'biological'),
];

/** A tie of another type between the participant and someone else, as a
 * sociogram might draw. */
const friendship = (from: string, to: string): NcEdge => ({
  [entityPrimaryKeyProperty]: `${from}-${to}-friend`,
  type: testTypeId('friendship'),
  from,
  to,
  [entityAttributesProperty]: {},
});

describe('participantsFamily', () => {
  it('keeps the participant and everyone connected to them through family relationships', () => {
    const result = readParticipantsFamily(family, familyLinks, config);
    expect(result.people.map((p) => p.id)).toEqual(['ego', 'mum', 'dad']);
    expect(result.links).toHaveLength(3);
    expect(result.egoId).toBe('ego');
  });

  it('leaves out people of the same type who are not family, even when tied to the participant another way', () => {
    const colleague = person('colleague', { name: 'Sam' });
    const result = readParticipantsFamily(
      [...family, colleague],
      [...familyLinks, friendship('ego', 'colleague')],
      config,
    );
    expect(result.byId.has('colleague')).toBe(false);
    expect(result.people.map((p) => p.id)).toEqual(['ego', 'mum', 'dad']);
  });

  it('leaves out family relationships among people unconnected to the participant', () => {
    const result = readParticipantsFamily(
      [...family, person('x'), person('y')],
      [...familyLinks, link('x', 'y', 'partner')],
      config,
    );
    expect(result.byId.has('x')).toBe(false);
    expect(result.byId.has('y')).toBe(false);
    expect(result.links.some((l) => l.source === 'x')).toBe(false);
  });

  it('follows every kind of relationship, however indirect: ended partnerships, donors, surrogates', () => {
    const result = readParticipantsFamily(
      [
        ...family,
        person('ex'),
        person('donor'),
        person('surrogate'),
        person('child'),
        person('exChild'),
      ],
      [
        ...familyLinks,
        link('ego', 'ex', 'partner', { current: false }),
        link('ex', 'exChild', 'biological'),
        link('ego', 'child', 'biological'),
        link('donor', 'child', 'donor'),
        link('surrogate', 'child', 'surrogate', { carrier: true }),
      ],
      config,
    );
    for (const id of ['ex', 'exChild', 'donor', 'surrogate', 'child']) {
      expect(result.byId.has(id)).toBe(true);
    }
  });

  it('is empty without a participant', () => {
    const result = readParticipantsFamily([mum, dad], familyLinks, config);
    expect(result.people).toEqual([]);
    expect(result.egoId).toBeUndefined();
  });

  it('marks only the participant as them', () => {
    const stray = person('stray', { isEgo: true, name: 'Ann' });
    const result = participantsFamily(
      readFamily(
        [...family, stray],
        [...familyLinks, link('mum', 'stray', 'biological')],
        config,
      ),
    );
    expect(result.byId.get('stray')?.isEgo).toBe(false);
    expect(result.byId.get('ego')?.isEgo).toBe(true);
  });
});

/** The participant's family as the Family Pedigree reads it. */
const familyOf = (
  nodes: Parameters<typeof readFamily>[0],
  edges: Parameters<typeof readFamily>[1],
) => participantsFamily(readFamily(nodes, edges, config));

describe('the Family Pedigree and people who are not family', () => {
  // A colleague of the same type, added by a later stage and left unnamed.
  const colleague = person('colleague');
  const nodes = [...family, colleague];
  const edges = [...familyLinks, friendship('ego', 'colleague')];

  it('gives no words to someone who is not family, and writes none as their name', () => {
    const drawn = familyOf(nodes, edges);
    const labels = wordsToSave(
      drawn,
      wordsForUnnamed(drawn, 'gendered', intl, words),
    );
    expect(labels.has('colleague')).toBe(false);
    const { toWrite } = labelWrites(drawn, labels, 'name', new Map());
    expect(toWrite.has('colleague')).toBe(false);
    expect(toWrite.has('dad')).toBe(true);
  });

  it('asks nothing about someone who is not family to complete the family', () => {
    // Everyone is missing a detail, so everyone drawn is listed for it.
    const progress = evaluateCompleteness(
      familyOf(nodes, edges),
      'parents',
      () => true,
    );
    const listed = progress.items.map((item) => item.personId);
    expect(listed).toContain('dad');
    expect(listed).not.toContain('colleague');
  });
});

describe('twins in the participant’s family', () => {
  it('someone joined to the family only as a twin is in it', () => {
    const f = participantsFamily(
      readFamily(
        [...family, person('twin', { name: 'Tam' })],
        [...familyLinks, link('ego', 'twin', 'fraternalTwin')],
        config,
      ),
    );
    expect(f.byId.has('twin')).toBe(true);
    expect(f.twins.map((twin) => twin.id)).toEqual(['ego-twin-fraternalTwin']);
  });

  it('taking away the only twin link cuts the twin off', () => {
    const f = participantsFamily(
      readFamily(
        [...family, person('twin', { name: 'Tam' })],
        [...familyLinks, link('ego', 'twin', 'fraternalTwin')],
        config,
      ),
    );
    expect(peopleCutOff(f, { linkIds: ['ego-twin-fraternalTwin'] })).toEqual([
      'twin',
    ]);
    // Removing the participant's twin's twin removes nobody else with them.
    expect(peopleCutOff(f, { personId: 'twin' })).toEqual([]);
  });

  it('removing someone does not keep those reached only through their twin link', () => {
    // Tam is joined to the family only through Kit's twin link; removing Kit
    // cuts Tam off too.
    const f = participantsFamily(
      readFamily(
        [
          ...family,
          person('kit', { name: 'Kit' }),
          person('tam', { name: 'Tam' }),
        ],
        [
          ...familyLinks,
          link('mum', 'kit', 'biological'),
          link('kit', 'tam', 'fraternalTwin'),
        ],
        config,
      ),
    );
    expect(peopleCutOff(f, { personId: 'kit' })).toEqual(['tam']);
  });
});

describe('peopleCutOff', () => {
  // The participant's mother's mother, connected to them only through her.
  const grandma = person('grandma', { sex: ['female'] });
  const withGrandma = () =>
    familyOf(
      [...family, grandma],
      [...familyLinks, link('grandma', 'mum', 'biological')],
    );

  it('cuts nobody off when the people a link joins stay connected another way', () => {
    // The participant's parents stay connected through the participant.
    expect(
      peopleCutOff(withGrandma(), { linkIds: ['mum-dad-partner'] }),
    ).toEqual([]);
    // Their mother stays connected through her partnership with their father.
    expect(
      peopleCutOff(withGrandma(), { linkIds: ['mum-ego-biological'] }),
    ).toEqual([]);
  });

  it('names everyone a link is the only connection to', () => {
    const motherOnly = familyOf(
      [ego, mum, grandma],
      [link('mum', 'ego', 'biological'), link('grandma', 'mum', 'biological')],
    );
    expect(
      peopleCutOff(motherOnly, { linkIds: ['mum-ego-biological'] }).toSorted(),
    ).toEqual(['grandma', 'mum']);
  });

  it('names everyone connected to the participant only through a person, but not that person', () => {
    expect(peopleCutOff(withGrandma(), { personId: 'mum' })).toEqual([
      'grandma',
    ]);
    expect(peopleCutOff(withGrandma(), { personId: 'dad' })).toEqual([]);
  });

  it('keeps a sibling who shares both unnamed parents when one of them is removed', () => {
    // Adding a sibling to someone without parents adds an egg parent and a
    // sperm parent for both to hang from.
    const shared = familyOf(
      [ego, person('egg'), person('sperm'), person('sib')],
      [
        link('egg', 'sperm', 'partner'),
        link('egg', 'ego', 'biological'),
        link('sperm', 'ego', 'biological'),
        link('egg', 'sib', 'biological'),
        link('sperm', 'sib', 'biological'),
      ],
    );
    expect(peopleCutOff(shared, { personId: 'egg' })).toEqual([]);

    const halfSibling = familyOf(
      [ego, person('egg'), person('sperm'), person('sib')],
      [
        link('egg', 'sperm', 'partner'),
        link('egg', 'ego', 'biological'),
        link('sperm', 'ego', 'biological'),
        link('egg', 'sib', 'biological'),
      ],
    );
    expect(peopleCutOff(halfSibling, { personId: 'egg' })).toEqual(['sib']);
  });
});

describe('planRemovePerson', () => {
  it('removes every link touching the person', () => {
    const plan = planRemovePerson(familyOf(family, familyLinks), 'dad');
    expect(plan.cutOffIds).toEqual([]);
    expect(plan.linkIds.toSorted()).toEqual(
      ['dad-ego-biological', 'mum-dad-partner'].toSorted(),
    );
  });

  it('removes, with them, everyone connected to the participant only through them, and every link touching those people', () => {
    const plan = planRemovePerson(
      familyOf(
        [...family, person('grandma'), person('grandpa'), person('aunt')],
        [
          ...familyLinks,
          link('grandma', 'grandpa', 'partner'),
          link('grandma', 'mum', 'biological'),
          link('grandpa', 'mum', 'biological'),
          link('grandma', 'aunt', 'biological'),
          link('grandpa', 'aunt', 'biological'),
        ],
      ),
      'mum',
    );
    expect(plan.cutOffIds.toSorted()).toEqual(['aunt', 'grandma', 'grandpa']);
    expect(plan.linkIds.toSorted()).toEqual(
      [
        'mum-dad-partner',
        'mum-ego-biological',
        'grandma-grandpa-partner',
        'grandma-mum-biological',
        'grandpa-mum-biological',
        'grandma-aunt-biological',
        'grandpa-aunt-biological',
      ].toSorted(),
    );
  });
});

describe('names after the Family Pedigree', () => {
  const read = (...args: Parameters<typeof readParticipantsFamily>) => {
    const people = readParticipantsFamily(...args);
    return {
      nameOf: (id: string) => people.byId.get(id)?.name,
      wordsFor: (id: string, framing: FramingId = 'gendered') =>
        wordsForUnnamed(people, framing, intl, words).get(id),
    };
  };

  it('reads the words saved for someone left unnamed as their name', () => {
    const saved = person('dad', { name: 'Father', sex: ['male'] });
    const { nameOf, wordsFor } = read(
      [ego, mum, saved],
      familyLinks,
      labelConfig,
    );
    expect(nameOf('mum')).toBe('Rose');
    expect(nameOf('dad')).toBe('Father');
    expect(wordsFor('dad')).toBeUndefined();
    expect(wordsFor('ego')).toBe('You');
  });

  it('describes someone still without a name by how they are related, in the framing’s words', () => {
    const { wordsFor } = read(family, familyLinks, labelConfig);
    expect(wordsFor('dad')).toBe('Father');
    expect(wordsFor('dad', 'gamete')).toBe('Sperm parent');
  });

  it('reads an encrypted name once it is decrypted, and gives kinship words until then', async () => {
    const encryptedDad = await encryptedPerson('dad', 'David', 'secret', {
      sex: ['male'],
    });
    const nodes = [ego, mum, encryptedDad];
    const locked = read(nodes, familyLinks, labelConfig);
    expect(locked.nameOf('dad')).toBeUndefined();
    expect(locked.wordsFor('dad')).toBe('Father');
    const unlocked = read(
      nodes,
      familyLinks,
      labelConfig,
      new Map([['dad', 'David']]),
    );
    expect(unlocked.nameOf('dad')).toBe('David');
    expect(unlocked.wordsFor('dad')).toBeUndefined();
  });
});

// Rule (Codex 4229159680): every path that removes a relationship applies the
// same cut-off handling as the disconnect tool, which refuses when someone
// would be left outside the participant's family.
describe('peopleCutOffByChange', () => {
  const SEX = config.sexAssignedAtBirthAttribute;
  const marked = (
    nodes: Parameters<typeof readFamily>[0],
    edges: Parameters<typeof readFamily>[1],
    standIns: string[] = [],
  ) =>
    participantsFamily(
      readFamily(nodes, edges, config, {}, new Map(), new Set(standIns)),
    );

  it('names a twin reached only through the twin link the person form unticks', () => {
    const f = marked(
      [ego, mum, dad, person('twin', { sex: ['male'] })],
      [...familyLinks, link('ego', 'twin', 'fraternalTwin')],
    );
    expect(
      peopleCutOffByChange(
        f,
        { removedLinkIds: ['ego-twin-fraternalTwin'] },
        SEX,
      ),
    ).toEqual(['twin']);
  });

  it('names nobody when twins share their parents', () => {
    const f = marked(
      [ego, mum, dad, person('twin', { sex: ['male'] })],
      [
        ...familyLinks,
        link('mum', 'twin', 'biological'),
        link('dad', 'twin', 'biological'),
        link('ego', 'twin', 'fraternalTwin'),
      ],
    );
    expect(
      peopleCutOffByChange(
        f,
        { removedLinkIds: ['ego-twin-fraternalTwin'] },
        SEX,
      ),
    ).toEqual([]);
  });

  // A half brother shares the participant's unknown father, a stand-in, and
  // has a stand-in mother of his own. Recording a father for him alone makes
  // the shared stand-in give way, his only connection to the participant.
  const halfBrother = () =>
    marked(
      [
        ego,
        mum,
        person('standIn', { sex: ['male'] }),
        person('half', { sex: ['male'] }),
        person('halfMum', { sex: ['female'] }),
      ],
      [
        link('mum', 'ego', 'biological'),
        link('standIn', 'ego', 'biological'),
        link('standIn', 'half', 'biological'),
        link('halfMum', 'half', 'biological'),
      ],
      ['standIn', 'halfMum'],
    );

  it('names nobody when the new parent takes the stand-in’s place for everyone they stood in for', () => {
    const f = halfBrother();
    const plan = planAddRelative({
      family: f,
      anchorId: 'half',
      newPersonId: 'newDad',
      details: { [SEX]: ['male'] },
      request: {
        relation: 'parent',
        parentKind: 'biological',
        carriedPregnancy: false,
        partnerId: null,
        partnershipCurrent: true,
        alsoParentOf: [],
      },
      createId: () => 'unused',
      sexAttribute: SEX,
    });
    // The stand-in was the father the half brother shares with the
    // participant, so the new father is the participant's too.
    expect(plan.removedLinkIds?.toSorted()).toEqual([
      'standIn-ego-biological',
      'standIn-half-biological',
    ]);
    // The participant answered that he did not carry the pregnancy, so the
    // link records it.
    expect(plan.links).toContainEqual({
      source: 'newDad',
      target: 'ego',
      kind: 'biological',
      isGestationalCarrier: false,
    });
    expect(
      peopleCutOffByChange(
        f,
        {
          people: plan.people,
          links: plan.links,
          removedLinkIds: plan.removedLinkIds,
          removedPersonIds: plan.removedPersonIds,
        },
        SEX,
      ),
    ).toEqual([]);
  });

  it('names nobody when the new parent is the participant’s too', () => {
    const f = halfBrother();
    const plan = planAddRelative({
      family: f,
      anchorId: 'half',
      newPersonId: 'newDad',
      details: { [SEX]: ['male'] },
      request: {
        relation: 'parent',
        parentKind: 'biological',
        carriedPregnancy: false,
        partnerId: null,
        partnershipCurrent: true,
        alsoParentOf: ['ego'],
      },
      createId: () => 'unused',
      sexAttribute: SEX,
    });
    expect(
      peopleCutOffByChange(
        f,
        {
          people: plan.people,
          links: plan.links,
          removedLinkIds: plan.removedLinkIds,
          removedPersonIds: plan.removedPersonIds,
        },
        SEX,
      ),
    ).toEqual([]);
  });

  it('names nobody when a parent re-described as genetic takes the stand-in’s place for everyone', () => {
    // The half brother's adoptive father, connected to the participant only
    // through him, re-described as his biological father.
    const f = marked(
      [
        ego,
        mum,
        person('standIn', { sex: ['male'] }),
        person('half', { sex: ['male'] }),
        person('halfMum', { sex: ['female'] }),
        person('halfDad', { name: 'Al', sex: ['male'] }),
      ],
      [
        link('mum', 'ego', 'biological'),
        link('standIn', 'ego', 'biological'),
        link('standIn', 'half', 'biological'),
        link('halfMum', 'half', 'biological'),
        link('halfDad', 'half', 'adoptive'),
      ],
      ['standIn', 'halfMum'],
    );
    expect(
      peopleCutOffByChange(
        f,
        {
          linkKinds: new Map([['halfDad-half-adoptive', 'biological']]),
        },
        SEX,
      ),
    ).toEqual([]);
  });
});
