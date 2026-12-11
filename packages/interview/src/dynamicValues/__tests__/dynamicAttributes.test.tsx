import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  type AttributeDynamicValueRole,
  type Codebook,
  type CodebookDynamicAttributes,
  CodebookDynamicAttributesSchema,
  type Conditions,
  ConditionsSchema,
  createProtocolObjectId,
  dynamicValueNameFor,
  type LocaleTag,
  type LocalizationDeclaration,
  type LocalizedString,
  optionCaseKey,
  type Variable,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import { useResolveLocalizedStringIn } from '../../localization/ProtocolLocalizationProvider';
import { DynamicMarkdown, DynamicTextParts } from '../DynamicText';
import {
  type DynamicValueSources,
  markdownSource,
} from '../resolveDynamicText';

const GENDER = testVariableId('gender');
const CHILDREN = testVariableId('children');
const AGE = testVariableId('age');
const NAME = testVariableId('name');
const WOMAN = testId('option woman');
const MAN = testId('option man');
const ADULT = testId('condition adult');

const VARIABLES: Record<string, Variable> = {
  [GENDER]: {
    name: 'gender',
    type: 'categorical',
    options: [
      { id: WOMAN, label: { en: 'Woman' }, value: 'woman' },
      { id: MAN, label: { en: 'Man' }, value: 'man' },
    ],
  },
  [CHILDREN]: { name: 'children', type: 'number' },
  [AGE]: { name: 'age', type: 'number' },
  [NAME]: { name: 'name', type: 'text' },
} as Record<string, Variable>;

const CONDITIONS: Conditions = ConditionsSchema.parse({
  [ADULT]: {
    rules: [
      {
        type: 'ego',
        id: createProtocolObjectId(),
        options: {
          attribute: AGE,
          operator: 'GREATER_THAN_OR_EQUAL',
          value: 18,
        },
      },
    ],
  },
});

const ID = {
  pronoun: testId('dynamic pronoun'),
  children: testId('dynamic children'),
  work: testId('dynamic work'),
  you: testId('dynamic you'),
  gone: testId('dynamic gone'),
  dear: testId('dynamic dear'),
  family: testId('dynamic family'),
  kidsOf: testId('dynamic kids of'),
  loose: testId('dynamic loose'),
  loopA: testId('dynamic loop a'),
  loopB: testId('dynamic loop b'),
  nickname: testId('dynamic nickname'),
};

const PERSON = testTypeId('person');
const PARTICIPANT = testId('condition participant');

const ego = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'ego', variableId });

/** The name text gives a dynamic attribute of the entity in `role`. */
const dynamicOf = (id: string, role: AttributeDynamicValueRole = 'ego') =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', id, role });

/** The name text gives a condition. */
const conditionOf = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

/** The participant's dynamic attributes. */
const EGO_DEFINITIONS: CodebookDynamicAttributes =
  CodebookDynamicAttributesSchema.parse({
    [ID.pronoun]: {
      name: 'pronoun',
      text: {
        en: `{${ego(GENDER)}, select, missing {their} ${optionCaseKey(WOMAN)} {her} ${optionCaseKey(MAN)} {his} other {their}}`,
        es: `{${ego(GENDER)}, select, missing {su} other {su}}`,
      },
    },
    [ID.children]: {
      name: 'children wording',
      text: {
        en: `{${ego(CHILDREN)}, select, missing {your children} other {{${ego(CHILDREN)}, plural, one {# child} other {# children}}}}`,
        es: `{${ego(CHILDREN)}, select, missing {sus hijos} other {{${ego(CHILDREN)}, plural, one {# hijo} other {# hijos}}}}`,
      },
    },
    // No Spanish: shown in the protocol's default language.
    [ID.work]: {
      name: 'work',
      text: {
        en: `{${conditionOf(ADULT)}, select, true {your work} other {your school}}`,
      },
    },
    // Text that is bold or italic and shows an attribute.
    [ID.dear]: {
      name: 'dear',
      text: {
        en: `{${conditionOf(ADULT)}, select, true {**dear** {${ego(NAME)}}} other {*young* {${ego(NAME)}}}}`,
      },
    },
    // Text that shows another dynamic attribute.
    [ID.family]: {
      name: 'family',
      text: {
        en: `{${conditionOf(ADULT)}, select, true {{${dynamicOf(ID.pronoun)}} family} other {the family}}`,
      },
    },
    // A plural whose versions show an attribute.
    [ID.kidsOf]: {
      name: 'kids of',
      text: {
        en: `{${ego(CHILDREN)}, select, missing {no one} other {{${ego(CHILDREN)}, plural, one {# child of **{${ego(NAME)}}**} other {# children of {${ego(NAME)}}}}}}`,
      },
    },
    // Markup that is not closed inside the text.
    [ID.loose]: { name: 'loose', text: { en: '*you' } },
    // Two dynamic attributes whose text shows each other.
    [ID.loopA]: {
      name: 'loop a',
      text: { en: `a {${dynamicOf(ID.loopB)}}` },
    },
    [ID.loopB]: {
      name: 'loop b',
      text: { en: `b {${dynamicOf(ID.loopA)}}` },
    },
  });

/** The dynamic attributes of each person. */
const PERSON_DEFINITIONS: CodebookDynamicAttributes =
  CodebookDynamicAttributesSchema.parse({
    [ID.you]: {
      name: 'you',
      text: {
        en: `{${conditionOf(PARTICIPANT)}, select, true {you} other {this person}}`,
      },
    },
    // Text that shows the person's own name.
    [ID.nickname]: {
      name: 'nickname',
      text: {
        en: `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: NAME })}} ⭐`,
      },
    },
  });

const CODEBOOK: Codebook = {
  ego: {
    variables: VARIABLES,
    conditions: CONDITIONS,
    dynamicAttributes: EGO_DEFINITIONS,
  },
  node: {
    [PERSON]: (() => {
      const person = nodeTypeFixture({ variables: VARIABLES });
      return {
        ...person,
        conditions: {
          ...person.conditions,
          ...ConditionsSchema.parse({
            [PARTICIPANT]: {
              about: 'node',
              rules: [
                {
                  type: 'participant',
                  id: testId('rule participant'),
                  options: { is: true },
                },
              ],
            },
          }),
        },
        dynamicAttributes: PERSON_DEFINITIONS,
      };
    })(),
  },
};

/**
 * What text reads where the participant's attributes are `attributes`, and
 * a person whose own are `person`, in `role`, is on screen.
 */
const sourcesWith = ({
  attributes = {},
  person,
  role = 'node',
  participant,
}: {
  attributes?: Record<string, unknown>;
  person?: Record<string, unknown>;
  role?: AttributeDynamicValueRole;
  participant?: boolean;
}): DynamicValueSources => ({
  intrinsics: { now: undefined },
  attributes: {
    ego: attributes,
    ...(person !== undefined && { [role]: person }),
  },
  types: person === undefined ? {} : { [role]: PERSON },
  codebook: CODEBOOK,
  ...(participant !== undefined && { participants: { [role]: participant } }),
  variablesFor: (asked) =>
    asked === 'ego' || asked === role ? VARIABLES : undefined,
});

const LOCALIZATION: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en', 'es'],
};

const nameOf = (id: string) => dynamicOf(id);

function Shown({
  value,
  sources,
}: {
  value: LocalizedString;
  sources: DynamicValueSources;
}) {
  const resolveIn = useResolveLocalizedStringIn();
  return <p data-testid="shown">{resolveIn(value, sources).text}</p>;
}

/** The text as it is drawn: as plain text, or as markdown. */
function Drawn({
  value,
  sources,
  markdown,
}: {
  value: LocalizedString;
  sources: DynamicValueSources;
  markdown: boolean;
}) {
  const resolveIn = useResolveLocalizedStringIn();
  const { text, parts } = resolveIn(value, sources);
  if (parts === undefined) return <p data-testid="drawn">{text}</p>;
  return (
    <div data-testid="drawn">
      {markdown ? (
        <DynamicMarkdown parts={parts} />
      ) : (
        <DynamicTextParts parts={parts} />
      )}
    </div>
  );
}

const shown = (
  message: Readonly<Record<string, string>>,
  {
    attributes = {},
    person,
    role,
    participant,
    locale = 'en',
  }: {
    attributes?: Record<string, unknown>;
    person?: Record<string, unknown>;
    role?: AttributeDynamicValueRole;
    participant?: boolean;
    locale?: LocaleTag;
  } = {},
): string => {
  const sources = sourcesWith({ attributes, person, role, participant });
  const { unmount } = render(
    <TestProtocolLocalization localization={LOCALIZATION} locale={locale}>
      <Shown value={message} sources={sources} />
    </TestProtocolLocalization>,
  );
  const text = screen.getByTestId('shown').textContent;
  unmount();
  return text;
};

describe('dynamic attributes in the interview', () => {
  it.each([false, true])(
    'shows the wording as the words around it, not as a value filled in (markdown: %s)',
    (markdown) => {
      const message = {
        en: `Ask about {${nameOf(ID.pronoun)}} family, as a {${ego(GENDER)}}.`,
      };
      render(
        <TestProtocolLocalization localization={LOCALIZATION}>
          <Drawn
            value={message}
            markdown={markdown}
            sources={sourcesWith({ attributes: { [GENDER]: ['woman'] } })}
          />
        </TestProtocolLocalization>,
      );
      const drawn = screen.getByTestId('drawn');
      expect(drawn).toHaveTextContent('Ask about her family, as a Woman.');
      // Only the participant's answer is marked out as a value; the wording
      // that logic chose has no tint and no isolation of its own.
      const values = [...drawn.querySelectorAll('[data-dynamic-value]')];
      expect(values.map((value) => value.textContent)).toEqual(['Woman']);
      expect(
        [...drawn.querySelectorAll('bdi')].map((value) => value.textContent),
      ).toEqual(['Woman']);
    },
  );

  it('shows the wording for the answer given, and for no answer', () => {
    const message = { en: `Ask about {${nameOf(ID.pronoun)}} family.` };
    expect(shown(message, { attributes: { [GENDER]: ['woman'] } })).toBe(
      'Ask about her family.',
    );
    expect(shown(message, { attributes: { [GENDER]: ['man'] } })).toBe(
      'Ask about his family.',
    );
    expect(shown(message)).toBe('Ask about their family.');
  });

  it('shows the text in the language of the text, else in the default language', () => {
    const message = {
      en: `About {${nameOf(ID.pronoun)}} family, at {${nameOf(ID.work)}}.`,
      es: `Sobre {${nameOf(ID.pronoun)}} familia, en {${nameOf(ID.work)}}.`,
    };
    // Each language's text has its own logic: Spanish says "su" whatever
    // the answer.
    expect(
      shown(message, {
        attributes: { [GENDER]: ['man'], [AGE]: 40 },
        locale: 'es',
      }),
    ).toBe('Sobre su familia, en your work.');
    expect(
      shown(message, { attributes: { [GENDER]: ['man'], [AGE]: 40 } }),
    ).toBe('About his family, at your work.');
  });

  it('formats a number’s wording with the number, in the text’s language', () => {
    const message = {
      en: `You have {${nameOf(ID.children)}}.`,
      es: `Tiene {${nameOf(ID.children)}}.`,
    };
    expect(shown(message, { attributes: { [CHILDREN]: 1 } })).toBe(
      'You have 1 child.',
    );
    expect(shown(message, { attributes: { [CHILDREN]: 3 } })).toBe(
      'You have 3 children.',
    );
    expect(
      shown(message, { attributes: { [CHILDREN]: 1 }, locale: 'es' }),
    ).toBe('Tiene 1 hijo.');
    expect(shown(message)).toBe('You have your children.');
  });

  it('chooses by a condition, and never by whether the person is the participant', () => {
    const work = { en: `Tell us about {${nameOf(ID.work)}}.` };
    expect(shown(work, { attributes: { [AGE]: 40 } })).toBe(
      'Tell us about your work.',
    );
    expect(shown(work, { attributes: { [AGE]: 9 } })).toBe(
      'Tell us about your school.',
    );

    // Codebook text has no stage context: a type's dynamic attribute never
    // reads whether the person is the participant, which only the stage
    // that shows them knows, so the rule "is the participant" is false of
    // them there.
    const you = { en: `Tell us about {${dynamicOf(ID.you, 'node')}}.` };
    expect(shown(you, { person: {}, participant: true })).toBe(
      'Tell us about this person.',
    );
    expect(shown(you, { person: {}, participant: false })).toBe(
      'Tell us about this person.',
    );
    expect(shown(you, { person: {} })).toBe('Tell us about this person.');
  });

  it('reads a dynamic attribute on the entity in each role, by that entity’s own answers', () => {
    const message = {
      en: `Do {${dynamicOf(ID.nickname, 'dyadSource')}} and {${dynamicOf(ID.nickname, 'dyadTarget')}} know each other?`,
    };
    const sources: DynamicValueSources = {
      ...sourcesWith({}),
      attributes: {
        ego: {},
        dyadSource: { [NAME]: 'Ann' },
        dyadTarget: { [NAME]: 'Bob' },
      },
      types: { dyadSource: PERSON, dyadTarget: PERSON },
    };
    render(
      <TestProtocolLocalization localization={LOCALIZATION}>
        <Shown value={message} sources={sources} />
      </TestProtocolLocalization>,
    );
    expect(screen.getByTestId('shown')).toHaveTextContent(
      'Do Ann ⭐ and Bob ⭐ know each other?',
    );
  });

  it('shows a dynamic attribute of an entity only where its type is known', () => {
    const message = { en: `Hello {${dynamicOf(ID.nickname, 'node')}}!` };
    expect(shown(message, { person: { [NAME]: 'Ann' } })).toBe('Hello Ann ⭐!');
    // The participant has no such dynamic attribute, nor does a role that
    // is not on screen.
    expect(shown({ en: `Hello{${dynamicOf(ID.nickname)}}!` })).toBe('Hello!');
    expect(shown(message)).toBe('Hello !');
  });

  it('shows nothing for a dynamic attribute that the text’s owner does not have', () => {
    expect(shown({ en: `Hello{${nameOf(ID.gone)}}!` })).toBe('Hello!');
  });
});

/** The text drawn as plain text or as markdown, with the element it is in. */
const drawn = (
  message: Readonly<Record<string, string>>,
  markdown: boolean,
  { attributes = {} }: { attributes?: Record<string, unknown> } = {},
): HTMLElement => {
  // One drawing at a time.
  cleanup();
  render(
    <TestProtocolLocalization localization={LOCALIZATION}>
      <Drawn
        value={message}
        markdown={markdown}
        sources={sourcesWith({ attributes })}
      />
    </TestProtocolLocalization>,
  );
  return screen.getByTestId('drawn');
};

describe('the wording of a dynamic attribute in the interview', () => {
  it('shows the values that the wording shows, each filled in as a value', () => {
    const message = { en: `Hello, {${nameOf(ID.dear)}}.` };
    expect(shown(message, { attributes: { [AGE]: 40, [NAME]: 'Ann' } })).toBe(
      'Hello, dear Ann.',
    );
    expect(shown(message, { attributes: { [AGE]: 9, [NAME]: 'Ann' } })).toBe(
      'Hello, young Ann.',
    );
    const element = drawn(message, true, {
      attributes: { [AGE]: 40, [NAME]: 'Ann' },
    });
    expect(
      [...element.querySelectorAll('[data-dynamic-value]')].map(
        (value) => value.textContent,
      ),
    ).toEqual(['Ann']);
  });

  it('shows the dynamic attributes that the wording shows', () => {
    const message = { en: `Ask about {${nameOf(ID.family)}}.` };
    expect(
      shown(message, { attributes: { [AGE]: 40, [GENDER]: ['woman'] } }),
    ).toBe('Ask about her family.');
    expect(shown(message, { attributes: { [AGE]: 9 } })).toBe(
      'Ask about the family.',
    );
  });

  it('shows the number and the values in each version of number wording', () => {
    const message = { en: `You named {${nameOf(ID.kidsOf)}}.` };
    expect(
      shown(message, { attributes: { [CHILDREN]: 1, [NAME]: 'Ann' } }),
    ).toBe('You named 1 child of Ann.');
    expect(
      shown(message, { attributes: { [CHILDREN]: 3, [NAME]: 'Ann' } }),
    ).toBe('You named 3 children of Ann.');
  });

  it('draws bold and italics in formatted text, and only the words in plain text', () => {
    const message = { en: `Hello, {${nameOf(ID.dear)}}.` };
    const attributes = { [AGE]: 40, [NAME]: 'Ann' };
    const formatted = drawn(message, true, { attributes });
    expect(formatted).toHaveTextContent('Hello, dear Ann.');
    expect(formatted.querySelector('strong')?.textContent).toBe('dear');
    const plain = drawn(message, false, { attributes });
    expect(plain).toHaveTextContent('Hello, dear Ann.');
    expect(plain.querySelector('strong')).toBeNull();
    expect(plain.textContent).not.toContain('*');
    const young = drawn(message, true, {
      attributes: { [AGE]: 9, [NAME]: 'Ann' },
    });
    expect(young.querySelector('em')?.textContent).toBe('young');
  });

  it('never reads the markup of the wording with the markup around it', () => {
    // `*you` and the `*` after it would be italics if read as one text.
    const message = { en: `Ask {${nameOf(ID.loose)}} and your* family.` };
    const element = drawn(message, true);
    expect(element).toHaveTextContent('Ask *you and your* family.');
    expect(element.querySelector('em')).toBeNull();
  });

  it('writes the wording as markdown, with its values as text, for text read as markdown', () => {
    function Source() {
      const resolveIn = useResolveLocalizedStringIn();
      const resolved = resolveIn(
        { en: `Hello, {${nameOf(ID.dear)}}.` },
        sourcesWith({ attributes: { [AGE]: 40, [NAME]: '*Ann*' } }),
      );
      return <p data-testid="source">{markdownSource(resolved)}</p>;
    }
    render(
      <TestProtocolLocalization localization={LOCALIZATION}>
        <Source />
      </TestProtocolLocalization>,
    );
    expect(screen.getByTestId('source').textContent).toBe(
      'Hello, **dear** \\*Ann\\*.',
    );
  });

  it('shows nothing where wording would show a dynamic attribute already being shown', () => {
    expect(shown({ en: `Then {${nameOf(ID.loopA)}}.` })).toBe('Then a b.');
  });
});
