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
  type Functions,
  type Label,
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

const CHILDREN = testVariableId('children');
const AGE = testVariableId('age');
const NAME = testVariableId('name');
const NICKNAME = testVariableId('nickname');
const BORN = testVariableId('born');
const ADULT = testId('condition adult');
const NICKNAMED = testId('condition nicknamed');
const CHILD = testId('option child');
const GROWN = testId('option grown');
const YEARS = testId('function years');
const PERSON = testTypeId('person');

const VARIABLES: Record<string, Variable> = {
  [CHILDREN]: { name: 'children', type: 'number' },
  [AGE]: { name: 'age', type: 'number' },
  [NAME]: { name: 'name', type: 'text' },
  [NICKNAME]: { name: 'nickname', type: 'text' },
  [BORN]: { name: 'born', type: 'datetime' },
};

const ID = {
  called: testId('dynamic called'),
  years: testId('dynamic years'),
  lifeStage: testId('dynamic life stage'),
  since: testId('dynamic since'),
  adult: testId('dynamic adult'),
  gone: testId('dynamic gone'),
};

type Entity = 'ego' | 'node';

/** The name text gives an attribute of the entity in `role`. */
const attributeOf = (
  variableId: string,
  role: AttributeDynamicValueRole = 'ego',
) => dynamicValueNameFor({ kind: 'attribute', role, variableId });

/** The name text gives a dynamic attribute of the entity in `role`. */
const dynamicOf = (id: string, role: AttributeDynamicValueRole = 'ego') =>
  dynamicValueNameFor({ kind: 'dynamicAttribute', id, role });

/** The name text gives a condition. */
const conditionOf = (conditionId: string) =>
  dynamicValueNameFor({ kind: 'condition', conditionId });

/** The conditions of the participant, or of the person type. */
const conditionsOf = (entity: Entity): Conditions => {
  const rule = (attribute: string, comparison: object) => ({
    type: entity,
    id: createProtocolObjectId(),
    options: {
      ...(entity === 'node' && { type: PERSON }),
      attribute,
      ...comparison,
    },
  });
  const about = entity === 'node' ? { about: 'node' } : {};
  return ConditionsSchema.parse({
    [ADULT]: {
      ...about,
      rules: [rule(AGE, { operator: 'GREATER_THAN_OR_EQUAL', value: 18 })],
    },
    [NICKNAMED]: { ...about, rules: [rule(NICKNAME, { operator: 'EXISTS' })] },
  });
};

/** One dynamic attribute of each type, of the participant or of a person. */
const definitionsOf = (entity: Entity): CodebookDynamicAttributes =>
  CodebookDynamicAttributesSchema.parse({
    // The nickname, else the name.
    [ID.called]: {
      name: 'called',
      type: 'text',
      value: {
        cases: [
          {
            conditionId: NICKNAMED,
            when: 'met',
            value: { value: attributeOf(NICKNAME, entity) },
          },
        ],
        otherwise: { value: attributeOf(NAME, entity) },
      },
    },
    [ID.years]: {
      name: 'years',
      type: 'number',
      value: { value: dynamicValueNameFor({ kind: 'function', id: YEARS }) },
    },
    [ID.lifeStage]: {
      name: 'life stage',
      type: 'categorical',
      options: [
        { id: CHILD, value: 'child', label: { en: 'a child', es: 'menor' } },
        // No Spanish: shown in the protocol's default language.
        { id: GROWN, value: 'grown', label: { en: 'an adult' } },
      ],
      value: {
        cases: [{ conditionId: ADULT, when: 'met', value: { option: GROWN } }],
        otherwise: { option: CHILD },
      },
    },
    [ID.since]: {
      name: 'since',
      type: 'datetime',
      value: { value: attributeOf(BORN, entity) },
    },
    [ID.adult]: { name: 'is adult', type: 'boolean', conditionId: ADULT },
  });

const functionsOf = (entity: Entity): Functions => ({
  [YEARS]: {
    function: 'yearsSince',
    date: { value: attributeOf(BORN, entity) },
  },
});

/** The codebook, with `label` as the Label of its person type. */
const codebookWith = (label?: Label): Codebook => {
  const person = nodeTypeFixture({ variables: VARIABLES });
  return {
    ego: {
      variables: VARIABLES,
      conditions: conditionsOf('ego'),
      functions: functionsOf('ego'),
      dynamicAttributes: definitionsOf('ego'),
    },
    node: {
      [PERSON]: {
        ...person,
        ...(label !== undefined && { label }),
        conditions: { ...person.conditions, ...conditionsOf('node') },
        functions: { ...person.functions, ...functionsOf('node') },
        dynamicAttributes: definitionsOf('node'),
      },
    },
  };
};

type OnScreen = Readonly<{
  /** The participant's attributes. */
  attributes?: Record<string, unknown>;
  /** The attributes of a person on screen, in `role`. */
  person?: Record<string, unknown>;
  role?: AttributeDynamicValueRole;
  /** The Label of the person type. */
  label?: Label;
}>;

/** What text reads with `onScreen`. */
const sourcesWith = ({
  attributes = {},
  person,
  role = 'node',
  label,
}: OnScreen): DynamicValueSources => ({
  intrinsics: {},
  today: '2026-12-24',
  attributes: {
    ego: attributes,
    ...(person !== undefined && { [role]: person }),
  },
  types: person === undefined ? {} : { [role]: PERSON },
  codebook: codebookWith(label),
  variablesFor: (asked) =>
    asked === 'ego' || asked === role ? VARIABLES : undefined,
});

const LOCALIZATION: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en', 'es'],
};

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
  { locale = 'en', ...onScreen }: OnScreen & { locale?: LocaleTag } = {},
): string => {
  const { unmount } = render(
    <TestProtocolLocalization localization={LOCALIZATION} locale={locale}>
      <Shown value={message} sources={sourcesWith(onScreen)} />
    </TestProtocolLocalization>,
  );
  const text = screen.getByTestId('shown').textContent;
  unmount();
  return text;
};

/** The text drawn as plain text or as markdown, with the element it is in. */
const drawn = (
  message: Readonly<Record<string, string>>,
  markdown: boolean,
  onScreen: OnScreen = {},
): HTMLElement => {
  // One drawing at a time.
  cleanup();
  render(
    <TestProtocolLocalization localization={LOCALIZATION}>
      <Drawn
        value={message}
        markdown={markdown}
        sources={sourcesWith(onScreen)}
      />
    </TestProtocolLocalization>,
  );
  return screen.getByTestId('drawn');
};

const valuesMarkedIn = (element: HTMLElement) =>
  [...element.querySelectorAll('[data-dynamic-value]')].map(
    (value) => value.textContent,
  );

describe('dynamic attributes in the interview', () => {
  it.each([false, true])(
    'shows a dynamic attribute as a value filled in, as it shows an attribute (markdown: %s)',
    (markdown) => {
      const element = drawn(
        { en: `Hello {${dynamicOf(ID.called)}}, or {${attributeOf(NAME)}}.` },
        markdown,
        { attributes: { [NAME]: 'Ann', [NICKNAME]: 'Nan' } },
      );
      expect(element).toHaveTextContent('Hello Nan, or Ann.');
      expect(valuesMarkedIn(element)).toEqual(['Nan', 'Ann']);
      expect(
        [...element.querySelectorAll('bdi')].map((value) => value.textContent),
      ).toEqual(['Nan', 'Ann']);
    },
  );

  it('shows the value that its rules choose', () => {
    const message = { en: `Hello {${dynamicOf(ID.called)}}.` };
    expect(shown(message, { attributes: { [NAME]: 'Ann' } })).toBe(
      'Hello Ann.',
    );
    expect(
      shown(message, { attributes: { [NAME]: 'Ann', [NICKNAME]: 'Nan' } }),
    ).toBe('Hello Nan.');
    expect(shown(message)).toBe('Hello .');
  });

  it('shows a number, a date and an option as it shows those of an attribute', () => {
    const attributes = { [BORN]: '1990-12-25', [AGE]: 36 };
    expect(
      shown({ en: `{${dynamicOf(ID.years)}} years` }, { attributes }),
    ).toBe('35 years');
    expect(
      shown({ en: `Since {${dynamicOf(ID.since)}}` }, { attributes }),
    ).toBe('Since December 25, 1990');
    expect(
      shown({ en: `You are {${dynamicOf(ID.lifeStage)}}.` }, { attributes }),
    ).toBe('You are an adult.');
  });

  it('shows the label of an option in the language of the text, else in the default language', () => {
    const message = {
      en: `You are {${dynamicOf(ID.lifeStage)}}.`,
      es: `Usted es {${dynamicOf(ID.lifeStage)}}.`,
    };
    expect(shown(message, { attributes: { [AGE]: 9 }, locale: 'es' })).toBe(
      'Usted es menor.',
    );
    expect(shown(message, { attributes: { [AGE]: 40 }, locale: 'es' })).toBe(
      'Usted es an adult.',
    );
  });

  it('chooses wording by a Boolean, an option and a number', () => {
    const work = {
      en: `{${dynamicOf(ID.adult)}, select, true {your work} other {your school}}`,
    };
    expect(shown(work, { attributes: { [AGE]: 40 } })).toBe('your work');
    expect(shown(work, { attributes: { [AGE]: 9 } })).toBe('your school');

    const option = {
      en: `{${dynamicOf(ID.lifeStage)}, select, missing {?} ${optionCaseKey(GROWN)} {grown up} other {young}}`,
    };
    expect(shown(option, { attributes: { [AGE]: 40 } })).toBe('grown up');
    expect(shown(option, { attributes: { [AGE]: 9 } })).toBe('young');

    const years = {
      en: `{${dynamicOf(ID.years)}, select, missing {no date} other {{${dynamicOf(ID.years)}, plural, one {# year} other {# years}}}}`,
    };
    expect(shown(years, { attributes: { [BORN]: '2025-12-24' } })).toBe(
      '1 year',
    );
    expect(shown(years)).toBe('no date');
  });

  it('reads a dynamic attribute on the entity in each role, by that entity’s own answers', () => {
    const message = {
      en: `Do {${dynamicOf(ID.called, 'dyadSource')}} and {${dynamicOf(ID.called, 'dyadTarget')}} know each other?`,
    };
    const sources: DynamicValueSources = {
      ...sourcesWith({}),
      attributes: {
        ego: {},
        dyadSource: { [NAME]: 'Ann', [NICKNAME]: 'Nan' },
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
      'Do Nan and Bob know each other?',
    );
  });

  it('shows a dynamic attribute of an entity only where the entity is on screen', () => {
    const message = { en: `Hello {${dynamicOf(ID.called, 'node')}}!` };
    expect(shown(message, { person: { [NAME]: 'Ann' } })).toBe('Hello Ann!');
    expect(shown(message)).toBe('Hello !');
  });

  it('shows nothing for a dynamic attribute that the text’s owner does not have', () => {
    expect(shown({ en: `Hello{${dynamicOf(ID.gone)}}!` })).toBe('Hello!');
  });
});

describe('the wording of a node’s Label in the interview', () => {
  const NODE_LABEL = dynamicValueNameFor({ kind: 'label', role: 'node' });
  const message = { en: `Hello, {${NODE_LABEL}}.` };
  // Bold or italic words, and the person's name.
  const label: Label = {
    en: `{${conditionOf(ADULT)}, select, true {**dear** {${attributeOf(NAME, 'node')}}} other {*young* {${attributeOf(NAME, 'node')}}}}`,
  };

  it.each([false, true])(
    'shows the wording as the words around it, and the values in it as values (markdown: %s)',
    (markdown) => {
      const element = drawn(message, markdown, {
        label,
        person: { [AGE]: 40, [NAME]: 'Ann' },
      });
      expect(element).toHaveTextContent('Hello, dear Ann.');
      expect(valuesMarkedIn(element)).toEqual(['Ann']);
    },
  );

  it('shows a dynamic attribute in the wording as a value', () => {
    const element = drawn(message, true, {
      label: { en: `my friend {${dynamicOf(ID.called, 'node')}}` },
      person: { [NAME]: 'Ann', [NICKNAME]: 'Nan' },
    });
    expect(element).toHaveTextContent('Hello, my friend Nan.');
    expect(valuesMarkedIn(element)).toEqual(['Nan']);
  });

  it('draws bold and italics in formatted text, and only the words in plain text', () => {
    const adult = { label, person: { [AGE]: 40, [NAME]: 'Ann' } };
    const formatted = drawn(message, true, adult);
    expect(formatted.querySelector('strong')?.textContent).toBe('dear');
    const plain = drawn(message, false, adult);
    expect(plain.querySelector('strong')).toBeNull();
    expect(plain.textContent).not.toContain('*');
    const young = drawn(message, true, {
      label,
      person: { [AGE]: 9, [NAME]: 'Ann' },
    });
    expect(young.querySelector('em')?.textContent).toBe('young');
  });

  it('never reads the markup of the wording with the markup around it', () => {
    // `*dear` and the `*` after it would be italics if read as one text.
    const element = drawn(
      { en: `Ask {${NODE_LABEL}} and your* family.` },
      true,
      {
        label: { en: `*dear {${attributeOf(NAME, 'node')}}` },
        person: { [NAME]: 'Ann' },
      },
    );
    expect(element).toHaveTextContent('Ask *dear Ann and your* family.');
    expect(element.querySelector('em')).toBeNull();
  });

  it('writes the wording as markdown, with its values as text, for text read as markdown', () => {
    function Source() {
      const resolveIn = useResolveLocalizedStringIn();
      const resolved = resolveIn(
        message,
        sourcesWith({ label, person: { [AGE]: 40, [NAME]: '*Ann*' } }),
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
});
