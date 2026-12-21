import { describe, expect, it, vi } from 'vitest';

import {
  type AttributeDynamicValueRole,
  type Codebook,
  DEFAULT_NODE_LABEL,
  dynamicValueNameFor,
  type LabelledDynamicValueRole,
  optionCaseKey,
  type Variable,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import {
  type DynamicTextPart,
  encryptionOf,
  resolveTextParts,
  type TextSources,
} from '../entityText.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import {
  attributeName,
  formattersIn,
  functionName,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

const NAME = testVariableId('name');
const AGE = testVariableId('age');
const BORN = testVariableId('born');
const CLOSENESS = testVariableId('closeness');
const LANGUAGES = testVariableId('languages');
const SMOKES = testVariableId('smokes');

const OPTION = {
  notClose: testId('option not close'),
  veryClose: testId('option very close'),
  english: testId('option english'),
  french: testId('option french'),
  spanish: testId('option spanish'),
};

const VARIABLES = {
  [NAME]: { name: 'name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
  [BORN]: { name: 'born', type: 'datetime' },
  [CLOSENESS]: {
    name: 'closeness',
    type: 'ordinal',
    options: [
      { id: OPTION.notClose, label: { en: 'Not close' }, value: 0 },
      { id: OPTION.veryClose, label: { en: 'Very close' }, value: 1 },
    ],
  },
  [LANGUAGES]: {
    name: 'languages',
    type: 'categorical',
    options: [
      { id: OPTION.english, label: { en: 'English' }, value: 'en' },
      { id: OPTION.french, label: { en: 'French' }, value: 'fr' },
      { id: OPTION.spanish, label: { en: 'Spanish' }, value: 'es' },
    ],
  },
  [SMOKES]: { name: 'smokes', type: 'boolean' },
} as Record<string, Variable>;

/** The name text gives the label of the node in `role`. */
const labelName = (role: LabelledDynamicValueRole) =>
  dynamicValueNameFor({ kind: 'label', role });

const N = {
  name: attributeName(NAME),
  age: attributeName(AGE),
  born: attributeName(BORN),
  closeness: attributeName(CLOSENESS),
  languages: attributeName(LANGUAGES),
  smokes: attributeName(SMOKES),
  partner: attributeName(NAME, 'dyadTarget'),
  first: labelName('dyadSource'),
  second: labelName('dyadTarget'),
  today: dynamicValueNameFor({ kind: 'intrinsic', name: 'now' }),
  language: dynamicValueNameFor({
    kind: 'intrinsic',
    name: 'interviewLanguage',
  }),
};

const sources = (
  ego: Record<string, unknown>,
  extra: Partial<TextSources> = {},
): TextSources => ({
  intrinsics: { now: new Date('2026-10-13T12:00:00Z') },
  attributes: { ego },
  variablesFor: (role) => (role === 'ego' ? VARIABLES : undefined),
  ...extra,
});

const textOf = (parts: readonly DynamicTextPart[]) =>
  parts.map((part) => (typeof part === 'string' ? part : part.text)).join('');

const resolve = (
  message: string,
  ego: Record<string, unknown>,
  locale = 'en',
  extra?: Partial<TextSources>,
) => {
  const parts = resolveTextParts(
    message,
    locale,
    sources(ego, extra),
    formattersIn(locale),
  );
  return { parts, text: textOf(parts) };
};

const GREETING = `{${N.name}, select, missing {Hello!} other {Hello, {${N.name}}!}}`;

describe('resolveTextParts', () => {
  it('reads a name that stands for nothing as missing, and says so', () => {
    const onUnknownNames = vi.fn();
    const message = '{unknown, select, missing {Nobody} other {Somebody}}';
    expect(
      resolveTextParts(message, 'en', sources({}), formattersIn(), {
        onUnknownNames,
      }),
    ).toEqual(['Nobody']);
    expect(onUnknownNames).toHaveBeenCalledWith(message, ['unknown']);
    // A role that is not one, and an attribute of no variable.
    expect(
      resolve('{stranger_label, select, missing {Nobody} other {Somebody}}', {})
        .text,
    ).toBe('Nobody');
    expect(
      resolve(
        `{${attributeName(testVariableId('gone'))}, select, missing {Nobody} other {Somebody}}`,
        {},
      ).text,
    ).toBe('Nobody');
    // Shown, it shows nothing.
    expect(resolve('Hello {unknown}!', {})).toEqual({
      parts: ['Hello ', '!'],
      text: 'Hello !',
    });
  });

  it('takes the missing version for every kind of missing value', () => {
    for (const missing of [undefined, null, '', '   ', []]) {
      expect(resolve(GREETING, { [NAME]: missing })).toEqual({
        parts: ['Hello!'],
        text: 'Hello!',
      });
    }
  });

  it('shows a present value as text, marking where it is', () => {
    expect(resolve(GREETING, { [NAME]: 'Ada' })).toEqual({
      parts: ['Hello, ', { name: N.name, text: 'Ada' }, '!'],
      text: 'Hello, Ada!',
    });
  });

  it('reads a function’s count as a number, not as the text that shows it', () => {
    const LETTERS = testId('letters by age');
    const { text } = resolve(
      `{${functionName(LETTERS)}}`,
      { [NAME]: 'a'.repeat(150), [AGE]: 1000 },
      'en',
      {
        functions: {
          [LETTERS]: {
            function: 'firstLetters',
            from: { value: N.name },
            count: { value: N.age },
          },
        },
      },
    );
    expect(text).toBe('a'.repeat(100));
  });

  it('shows 0 and false as values, not as missing', () => {
    expect(
      resolve(`{${N.age}, select, missing {?} other {Age {${N.age}}}}`, {
        [AGE]: 0,
      }).text,
    ).toBe('Age 0');
    expect(
      resolve(`{${N.smokes}, select, missing {?} other {{${N.smokes}}}}`, {
        [SMOKES]: false,
      }).text,
    ).toBe('No');
  });

  it('chooses a version by a yes/no answer', () => {
    const message = `{${N.smokes}, select, missing {?} true {A smoker} false {Not a smoker} other {Other}}`;
    expect(resolve(message, { [SMOKES]: true }).text).toBe('A smoker');
    expect(resolve(message, { [SMOKES]: false }).text).toBe('Not a smoker');
    expect(
      resolve(`{${N.smokes}, select, true {A smoker} other {Other}}`, {
        [SMOKES]: false,
      }).text,
    ).toBe('Other');
  });

  it('chooses a case by the stored option’s id, and other for the rest', () => {
    const message = `{${N.closeness}, select, missing {?} ${optionCaseKey(OPTION.veryClose)} {Close: {${N.closeness}}} other {Not: {${N.closeness}}}}`;
    expect(resolve(message, { [CLOSENESS]: 1 }).text).toBe('Close: Very close');
    expect(resolve(message, { [CLOSENESS]: 0 }).text).toBe('Not: Not close');
    // An answer stored as text of a number is that option, as the schema
    // reads it.
    expect(resolve(message, { [CLOSENESS]: '1' }).text).toBe(
      'Close: Very close',
    );
    expect(resolve(message, { [CLOSENESS]: ['1'] }).text).toBe(
      'Close: Very close',
    );
  });

  it('matches a case among a list of answers, and lists them', () => {
    const message = `{${N.languages}, select, missing {?} ${optionCaseKey(OPTION.french)} {Bonjour ({${N.languages}})} other {{${N.languages}}}}`;
    expect(resolve(message, { [LANGUAGES]: ['en', 'fr'] }).text).toBe(
      'Bonjour (English and French)',
    );
    expect(resolve(message, { [LANGUAGES]: ['en', 'es'] }).text).toBe(
      'English and Spanish',
    );
  });

  it('chooses, for several answers, the first option in the codebook’s order that the text has a version for', () => {
    const versions = `${optionCaseKey(OPTION.spanish)} {Hola} ${optionCaseKey(OPTION.french)} {Bonjour} other {Hello}`;
    const message = `{${N.languages}, select, ${versions}}`;
    expect(resolve(message, { [LANGUAGES]: ['es', 'fr'] }).text).toBe(
      'Bonjour',
    );
    expect(resolve(message, { [LANGUAGES]: ['en', 'es'] }).text).toBe('Hola');
    expect(resolve(message, { [LANGUAGES]: ['en'] }).text).toBe('Hello');
  });

  it('lists the answers with the language’s conjunction and option labels', () => {
    const localized = {
      [LANGUAGES]: {
        name: 'languages',
        type: 'categorical',
        options: [
          {
            id: OPTION.english,
            label: { en: 'English', es: 'Inglés', de: 'Englisch' },
            value: 'en',
          },
          {
            id: OPTION.french,
            label: { en: 'French', es: '**Francés**', de: 'Französisch' },
            value: 'fr',
          },
          {
            id: OPTION.spanish,
            label: { en: 'Spanish', es: 'Español', de: 'Spanisch' },
            value: 'es',
          },
        ],
      },
    } as Record<string, Variable>;
    const resolveIn = (locale: string, languages: string[]) =>
      resolve(
        `{${N.languages}, select, missing {?} other {{${N.languages}}}}`,
        { [LANGUAGES]: languages },
        locale,
        { variablesFor: () => localized },
      ).text;
    expect(resolveIn('es', ['en', 'fr', 'es'])).toBe(
      'Inglés, Francés y Español',
    );
    expect(resolveIn('de', ['en', 'fr'])).toBe('Englisch und Französisch');
    expect(resolveIn('de', ['es'])).toBe('Spanisch');
  });

  it('chooses a plural by the language, and writes # as the number', () => {
    const message = `{${N.age}, select, missing {?} other {{${N.age}, plural, one {# year} other {# years}}}}`;
    expect(resolve(message, { [AGE]: 1 }).text).toBe('1 year');
    expect(resolve(message, { [AGE]: 1200 }).text).toBe('1,200 years');
    expect(resolve(message, { [AGE]: 1200 }, 'de').text).toBe('1.200 years');
    expect(resolve(message, { [AGE]: 1.0001 }).text).toBe('1.0001 years');
  });

  it('writes a stored date in the language, without a time zone shift', () => {
    const message = `{${N.born}, select, missing {?} other {{${N.born}}}}`;
    expect(resolve(message, { [BORN]: '2024-03-05' }).text).toBe(
      'March 5, 2024',
    );
    expect(resolve(message, { [BORN]: '2024-03' }).text).toBe('March 2024');
    expect(resolve(message, { [BORN]: '2024' }).text).toBe('2024');
    expect(resolve(message, { [BORN]: '2024-03-05' }, 'fr').text).toBe(
      '5 mars 2024',
    );
    expect(resolve(message, { [BORN]: '0050' }).text).toBe('50');
  });

  it('shows a stored date that is not on the calendar as it was stored', () => {
    const message = `{${N.born}, select, missing {?} other {{${N.born}}}}`;
    for (const stored of [
      '2024-02-31',
      '2024-13',
      '0000-01-01',
      '2024-1',
      '2024-01-01junk',
      '2024-02-31T00:00Z',
    ]) {
      expect(resolve(message, { [BORN]: stored }).text).toBe(stored);
    }
    expect(resolve(message, { [BORN]: '2024-03-05T12:00:00Z' }).text).toBe(
      'March 5, 2024',
    );
  });

  it('reads a role that is not on screen as missing', () => {
    expect(
      resolve(
        `{${N.partner}, select, missing {them} other {{${N.partner}}}}`,
        {},
      ).text,
    ).toBe('them');
  });

  it('shows the label the host gives each node on screen, where it gives no node type', () => {
    expect(
      resolve(`Do {${N.first}} and {${N.second}} know each other?`, {}, 'en', {
        labelOverrides: { dyadSource: 'Jim', dyadTarget: '{Alice} #1' },
      }),
    ).toEqual({
      parts: [
        'Do ',
        { name: N.first, text: 'Jim' },
        ' and ',
        { name: N.second, text: '{Alice} #1' },
        ' know each other?',
      ],
      text: 'Do Jim and {Alice} #1 know each other?',
    });
    expect(
      resolve(
        `{${N.first}, select, missing {Them} other {{${N.first}}}}`,
        {},
        'en',
        { labelOverrides: { dyadTarget: 'Alice' } },
      ).text,
    ).toBe('Them');
    // A label of only spaces is shown as the node shows it.
    expect(
      resolve(`Is {${N.first}} here?`, {}, 'en', {
        labelOverrides: { dyadSource: '  ' },
      }).parts,
    ).toEqual(['Is ', { name: N.first, text: '  ' }, ' here?']);
  });

  it('chooses a version by a condition already judged', () => {
    const id = testId('condition judged');
    const met = dynamicValueNameFor({ kind: 'condition', conditionId: id });
    const message = `{${met}, select, true {Met} false {Not met} other {?}}`;
    expect(
      resolve(message, {}, 'en', { conditionFacts: { [id]: true } }).text,
    ).toBe('Met');
    expect(
      resolve(message, {}, 'en', { conditionFacts: { [id]: false } }).text,
    ).toBe('Not met');
  });

  it("shows today's date, and the interview's language by its name", () => {
    expect(resolve(`Since {${N.today}}`, {}).text).toBe(
      'Since October 13, 2026',
    );
    const intrinsics = { now: new Date(), interviewLanguage: 'es' };
    expect(resolve(`In {${N.language}}`, {}, 'en', { intrinsics }).text).toBe(
      'In Spanish',
    );
    // A host that does not say shows nothing.
    expect(resolve(`In {${N.language}}`, {}).text).toBe('In ');
  });

  it('never parses a value as message syntax', () => {
    expect(resolve(GREETING, { [NAME]: "{name} '{x}' #" }).text).toBe(
      "Hello, {name} '{x}' #!",
    );
  });

  it('never reads an inherited member as an attribute: only a UUID names one', () => {
    const message = (name: string) =>
      `{${name}, select, missing {Missing} other {Got {${name}}}}`;
    const ego: Record<string, unknown> = {};
    Object.defineProperty(ego, '__proto__', {
      enumerable: true,
      value: 'Ada',
    });
    for (const name of ['ego_constructor', 'ego___proto__', 'ego_toString']) {
      expect(resolve(message(name), ego).text).toBe('Missing');
    }
  });

  it('shows an encrypted answer as its plaintext, else as the encrypted wording, and marks it', () => {
    const readAttribute = (_role: string, variableId: string) =>
      variableId === NAME
        ? { kind: 'encrypted' as const }
        : { kind: 'value' as const, value: undefined };
    const locked = resolve(GREETING, { [NAME]: [1, 2, 3] }, 'en', {
      readAttribute,
    });
    // Encrypted, it is an answer even before it is decrypted.
    expect(locked.parts).toEqual([
      'Hello, ',
      {
        name: N.name,
        text: 'Encrypted',
        encrypted: { waitingFor: [{ variableId: NAME }] },
      },
      '!',
    ]);
    const open = resolve(GREETING, { [NAME]: [1, 2, 3] }, 'en', {
      readAttribute: () => ({ kind: 'encrypted', plaintext: 'Ada' }),
    });
    expect(open.parts).toEqual([
      'Hello, ',
      { name: N.name, text: 'Ada', encrypted: { waitingFor: [] } },
      '!',
    ]);
  });
});

describe('resolveTextParts, with the codebook’s dynamic attributes', () => {
  const PERSON = testTypeId('person');
  const KNOWS = testTypeId('knows');
  const NICKNAME = testVariableId('nickname');
  const SINCE = testVariableId('since');
  const GREETING_ID = testId('dynamic greeting');
  const TIE_ID = testId('dynamic tie');
  const LOOP_ID = testId('dynamic loop');
  const INITIALS_ID = testId('function initials');
  const NUMBER_ID = testId('function node number');
  const PEEK_ID = testId('dynamic peek');
  const WHO_ID = testId('dynamic who');
  const CALLED_ID = testId('dynamic called');
  const IS_PARTICIPANT = testId('condition is the participant');
  const IS_SOMEONE_ELSE = testId('condition is not the participant');
  const OTHER_ID = testId('dynamic other');
  const LABEL_INITIALS_FN = testId('function initials of the label');
  const LABEL_INITIALS_ID = testId('dynamic initials of the label');
  const PROTOCOL_NAME = dynamicValueNameFor({
    kind: 'intrinsic',
    name: 'protocolName',
  });
  const ownDynamic = (role: AttributeDynamicValueRole, id: string) =>
    dynamicValueNameFor({ kind: 'dynamicAttribute', role, id });

  const codebook = {
    ego: {
      variables: { [NAME]: { name: 'name', type: 'text' } },
      dynamicAttributes: {
        [GREETING_ID]: {
          name: 'greeting',
          text: { en: `Dear {${attributeName(NAME, 'ego')}}` },
        },
      },
    },
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: { [NICKNAME]: { name: 'nickname', type: 'text' } },
        label: {
          en: `{${functionName(INITIALS_ID)}} {${functionName(NUMBER_ID)}}`,
        },
        functions: {
          [INITIALS_ID]: {
            function: 'initials',
            from: { value: attributeName(NICKNAME, 'node') },
          },
          [NUMBER_ID]: { function: 'nodeNumber', about: 'node' },
          [LABEL_INITIALS_FN]: {
            function: 'initials',
            from: { value: labelName('node') },
          },
        },
        conditions: {
          [IS_PARTICIPANT]: {
            about: 'node',
            rules: [
              {
                type: 'participant',
                id: testId('rule is the participant'),
                options: { is: true },
              },
            ],
          },
          [IS_SOMEONE_ELSE]: {
            about: 'node',
            rules: [
              {
                type: 'participant',
                id: testId('rule is not the participant'),
                options: { is: false },
              },
            ],
          },
        },
        dynamicAttributes: {
          [PEEK_ID]: {
            name: 'peek',
            text: {
              en: `[{${attributeName(NAME, 'ego')}}|{${PROTOCOL_NAME}}|{${attributeName(NICKNAME, 'node')}}]`,
            },
          },
          [WHO_ID]: {
            name: 'who',
            text: {
              en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: IS_PARTICIPANT })}, select, true {you} other {them}}`,
            },
          },
          [OTHER_ID]: {
            name: 'other',
            text: {
              en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: IS_SOMEONE_ELSE })}, select, true {them} other {you}}`,
            },
          },
          [CALLED_ID]: {
            name: 'called',
            text: { en: `called {${labelName('node')}}` },
          },
          [LABEL_INITIALS_ID]: {
            name: 'initials of the label',
            text: { en: `initials {${functionName(LABEL_INITIALS_FN)}}` },
          },
          [LOOP_ID]: {
            name: 'loop',
            text: {
              en: `again {${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: LOOP_ID })}}`,
            },
          },
        },
      },
    },
    edge: {
      [KNOWS]: {
        name: 'Knows',
        variables: { [SINCE]: { name: 'since', type: 'number' } },
        dynamicAttributes: {
          [TIE_ID]: {
            name: 'tie',
            text: { en: `for {${attributeName(SINCE, 'edge')}} years` },
          },
        },
      },
    },
  } as unknown as Codebook;

  const nodes = [
    { _uid: 'a', type: PERSON, attributes: {} },
    { _uid: 'b', type: PERSON, attributes: {} },
  ];

  const onScreen = (extra: Partial<TextSources> = {}): TextSources => ({
    attributes: {
      ego: { [NAME]: 'Ada' },
      dyadSource: { [NICKNAME]: 'Jim Bob' },
      dyadTarget: { [NICKNAME]: 'Sue' },
      edge: { [SINCE]: 3 },
    },
    entityIds: { dyadSource: 'a', dyadTarget: 'b' },
    types: { dyadSource: PERSON, dyadTarget: PERSON, edge: KNOWS },
    codebook,
    network: createNetworkIndex(nodes),
    ...extra,
  });

  const shown = (message: string, extra?: Partial<TextSources>) =>
    textOf(resolveTextParts(message, 'en', onScreen(extra), formattersIn()));

  it('shows the Label of each node on screen, read on that node', () => {
    expect(
      shown(`{${labelName('dyadSource')}} and {${labelName('dyadTarget')}}`),
    ).toBe('JB 1 and S 2');
  });

  it('shows the dynamic attributes of the participant and of an edge', () => {
    const greeting = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'ego',
      id: GREETING_ID,
    });
    const tie = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'edge',
      id: TIE_ID,
    });
    expect(shown(`{${greeting}}, known {${tie}}`)).toBe(
      'Dear Ada, known for 3 years',
    );
  });

  it('reads only its own entity and today’s date in a type’s dynamic attribute', () => {
    const intrinsics = { protocolName: 'Study' };
    expect(
      shown(`{${attributeName(NAME, 'ego')}} {${PROTOCOL_NAME}}`, {
        intrinsics,
      }),
    ).toBe('Ada Study');
    expect(
      shown(`{${ownDynamic('dyadSource', PEEK_ID)}}`, { intrinsics }),
    ).toBe('[||Jim Bob]');
  });

  it('never reads whether its own entity is the participant in a type’s dynamic attribute', () => {
    // Codebook text has no stage context: whether a node is the participant
    // is known only where a stage shows it, so a type's own definitions
    // never read it.
    const who = `{${ownDynamic('dyadSource', WHO_ID)}}`;
    expect(shown(who, { participants: { dyadSource: true } })).toBe('them');
    expect(shown(who, { participants: { dyadTarget: true } })).toBe('them');
    expect(shown(who)).toBe('them');
    const other = `{${ownDynamic('dyadSource', OTHER_ID)}}`;
    expect(shown(other)).toBe('them');
    expect(shown(other, { participants: { dyadSource: false } })).toBe('them');
    expect(shown(other, { participants: { dyadSource: true } })).toBe('them');
  });

  it('shows the label that the host gives in place of the codebook Label only in the stage’s own text', () => {
    const labelOverrides = { dyadSource: 'You' };
    expect(shown(`{${labelName('dyadSource')}}`, { labelOverrides })).toBe(
      'You',
    );
    expect(shown(`{${labelName('dyadTarget')}}`, { labelOverrides })).toBe(
      'S 2',
    );
    // A type's dynamic attribute shows the codebook Label, on every stage.
    expect(
      shown(`{${ownDynamic('dyadSource', CALLED_ID)}}`, { labelOverrides }),
    ).toBe('called JB 1');
    expect(shown(`{${ownDynamic('dyadSource', CALLED_ID)}}`)).toBe(
      'called JB 1',
    );
  });

  it('gives a function of the Label in a type’s dynamic attribute the codebook Label, not the host’s', () => {
    const initials = `{${ownDynamic('dyadSource', LABEL_INITIALS_ID)}}`;
    // The Label is "JB 1", whose initials are "J1".
    expect(shown(initials)).toBe('initials J1');
    expect(shown(initials, { labelOverrides: { dyadSource: 'You' } })).toBe(
      'initials J1',
    );
  });

  it('reads the Label and dynamic attributes of an entity that is not on screen as missing', () => {
    const message = (role: 'dyadSource' | 'dyadTarget') =>
      `{${labelName(role)}, select, missing {gone} other {here}} {${ownDynamic(role, WHO_ID)}, select, missing {gone} other {here}}`;
    expect(shown(message('dyadTarget'))).toBe('here here');
    expect(
      shown(message('dyadTarget'), {
        attributes: { dyadSource: { [NICKNAME]: 'Jim Bob' } },
      }),
    ).toBe('gone gone');
  });

  it('tells a stage’s function from a node type’s function with the same id', () => {
    const [findName] = Object.entries(DEFAULT_NODE_LABEL.functions).find(
      ([, use]) =>
        use.function === 'findAttribute' &&
        'text' in use.search &&
        use.search.text === 'name',
    ) ?? [testId('no such function')];
    const OLD = testTypeId('type without a Label');
    const NAMED = testVariableId('name of an old type');
    const old = {
      node: {
        [OLD]: {
          name: 'Old',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: { [NAMED]: { name: 'name', type: 'text' } },
        },
      },
    } as unknown as Codebook;
    expect(
      shown(`[{${functionName(findName)}}]`, {
        attributes: { node: { [NAMED]: 'Ada' } },
        types: { node: OLD },
        codebook: old,
        functions: {
          [findName]: {
            function: 'firstLetters',
            from: { value: labelName('node') },
            count: { number: 1 },
          },
        },
      }),
    ).toBe('[A]');
  });

  it('shows nothing where a dynamic attribute shows itself', () => {
    const loop = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'dyadSource',
      id: LOOP_ID,
    });
    expect(shown(`[{${loop}}]`)).toBe('[again]');
  });

  it('asks to decrypt only the encrypted answers that the words shown need, each node’s own', () => {
    const decrypt = { dyadSource: vi.fn(), dyadTarget: vi.fn() };
    const readAttribute = (role: string) =>
      role === 'dyadSource' || role === 'dyadTarget'
        ? { kind: 'encrypted' as const, decrypt: decrypt[role] }
        : { kind: 'value' as const, value: undefined };
    const encrypted = onScreen({
      attributes: {
        dyadSource: { [NICKNAME]: [1, 2] },
        dyadTarget: { [NICKNAME]: [3, 4] },
      },
      readAttribute,
    });
    const asked = (message: string) => {
      const parts = resolveTextParts(message, 'en', encrypted, formattersIn());
      // Resolving reads every answer the message names, and asks for none.
      expect(decrypt.dyadSource).not.toHaveBeenCalled();
      expect(decrypt.dyadTarget).not.toHaveBeenCalled();
      return (encryptionOf(parts)?.waitingFor ?? []).map(
        (locked) => locked.decrypt,
      );
    };

    // Both nodes show their nickname, which has the same id in each.
    expect(
      asked(
        `{${ownDynamic('dyadSource', PEEK_ID)}} {${ownDynamic('dyadTarget', PEEK_ID)}}`,
      ),
    ).toEqual([decrypt.dyadSource, decrypt.dyadTarget]);
    // The Label shows the initials of the nickname.
    expect(asked(`{${labelName('dyadTarget')}}`)).toEqual([decrypt.dyadTarget]);
    // Choosing by whether there is an answer, or by whether the Label shows
    // anything, needs no plaintext.
    expect(
      asked(
        `{${attributeName(NICKNAME, 'dyadSource')}, select, missing {none} other {one}} {${labelName('dyadTarget')}, select, missing {gone} other {here}}`,
      ),
    ).toEqual([]);
    // Nor does an answer in a version that is not shown.
    expect(
      asked(
        `{${attributeName(NICKNAME, 'dyadSource')}, select, missing {{${labelName('dyadTarget')}}} other {one}}`,
      ),
    ).toEqual([]);
  });

  it('labels a node of a type with the starting Label by its name, else its number', () => {
    const OLD = testTypeId('migrated type');
    const NAMED = testVariableId('full name');
    const old = {
      ...codebook,
      node: {
        [OLD]: {
          name: 'Old',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: { [NAMED]: { name: 'Full name', type: 'text' } },
          ...defaultNodeLabel(englishNodeLabelWording()),
        },
      },
    } as unknown as Codebook;
    const message = `{${labelName('node')}}`;
    const read = (attributes: Record<string, unknown>) =>
      shown(message, {
        attributes: { node: attributes },
        types: { node: OLD },
        entityIds: { node: 'b' },
        network: createNetworkIndex([
          { _uid: 'a', type: OLD, attributes: {} },
          { _uid: 'b', type: OLD, attributes: {} },
        ]),
        codebook: old,
      });
    expect(read({ [NAMED]: 'Ada Lovelace' })).toBe('Ada Lovelace');
    expect(read({})).toBe('Node 2');
  });
});

describe('resolveTextParts, with the contextual values of built-in wording', () => {
  const withValues = (
    message: string,
    contextual: NonNullable<TextSources['contextual']>,
    locale = 'en',
  ) => resolve(message, {}, locale, { contextual });

  it('chooses the version of a categorical value by its case, and `other` for any case it does not name', () => {
    const message =
      '{relation, select, parent {Add a parent} sibling {Add a sibling} other {Add someone}}';
    expect(withValues(message, { relation: 'sibling' }).text).toBe(
      'Add a sibling',
    );
    expect(withValues(message, { relation: 'cousin' }).text).toBe(
      'Add someone',
    );
  });

  it('chooses `other` for a Boolean that is false when the wording has no false version', () => {
    const message =
      '{isYou, select, true {Your parents} other {Their parents}}';
    expect(withValues(message, { isYou: true }).text).toBe('Your parents');
    expect(withValues(message, { isYou: false }).text).toBe('Their parents');
    expect(
      withValues(
        '{isYou, select, true {Yours} false {Theirs} other {Unknown}}',
        { isYou: false },
      ).text,
    ).toBe('Theirs');
  });

  it('chooses the version of a number by its plural category, and writes it as the language writes numbers', () => {
    const message =
      'Add {count, plural, one {# more person} other {# more people}}';
    expect(withValues(message, { count: 1 }).text).toBe('Add 1 more person');
    expect(withValues(message, { count: 1500 }).text).toBe(
      'Add 1,500 more people',
    );
    expect(withValues('{count} left', { count: 1500 }, 'fr').text).toBe(
      `${new Intl.NumberFormat('fr').format(1500)} left`,
    );
  });

  it('shows a list as one value part for each item, with the words that join them', () => {
    const { parts, text } = withValues('Remove {names}?', {
      names: ['Ava', 'Ben', 'Cal'],
    });
    expect(text).toBe('Remove Ava, Ben, and Cal?');
    expect(parts).toEqual([
      'Remove ',
      { name: 'names', text: 'Ava' },
      ', ',
      { name: 'names', text: 'Ben' },
      ', and ',
      { name: 'names', text: 'Cal' },
      '?',
    ]);
  });

  it('says which contextual value the place showing the wording does not supply', () => {
    const onUnknownNames = vi.fn();
    const message = 'Add {count} more {subject}';
    expect(
      textOf(
        resolveTextParts(
          message,
          'en',
          sources({}, { contextual: { count: 2 } }),
          formattersIn(),
          { onUnknownNames },
        ),
      ),
    ).toBe('Add 2 more ');
    expect(onUnknownNames).toHaveBeenCalledWith(message, ['subject']);
  });
});
