import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  type LocaleTag,
} from '@codaco/protocol-validation';

import type { ProtocolLocalization } from '../../localization/localizedText.ts';
import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import { DynamicMessageSummary } from '../dynamicText/DynamicMessageSummary.tsx';
import type { DynamicMessageSite } from '../dynamicText/messageSite.ts';

const ENGLISH: ProtocolLocalization = { defaultLocale: 'en', locales: ['en'] };
const LOCALE: LocaleTag = 'en';

const SITE: Pick<DynamicMessageSite, 'context'> = {
  context: {
    roles: new Set(),
    variablesFor: () => undefined,
  },
};

const TEAM_ID = testVariableId('team');
const TEAM = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: TEAM_ID,
});

const YEARS_ID = testId('function/years');
const YEARS = dynamicValueNameFor({ kind: 'function', id: YEARS_ID });

const CONDITION = dynamicValueNameFor({
  kind: 'condition',
  conditionId: '11111111-1111-4111-8111-111111111111',
});

const CONDITION_2 = dynamicValueNameFor({
  kind: 'condition',
  conditionId: '22222222-2222-4222-8222-222222222222',
});

const renderSummary = (message: string, markdown: boolean, multiline = false) =>
  render(
    <ProtocolLocalizationProvider localization={ENGLISH}>
      <div data-testid="summary">
        <DynamicMessageSummary
          message={message}
          markdown={markdown}
          multiline={multiline}
          locale={LOCALE}
          site={SITE}
        />
      </div>
    </ProtocolLocalizationProvider>,
  );

describe('DynamicMessageSummary', () => {
  it('keeps the emphasis and links of markdown of several lines around its values', () => {
    const { getByTestId } = renderSummary(
      'Read **{name}** at [this site](https://example.com) with _{place}_',
      true,
      true,
    );
    const summary = getByTestId('summary');

    const strong = summary.querySelector('strong');
    expect(strong?.querySelector('data[value="name"]')).toHaveTextContent(
      'name',
    );
    const link = summary.querySelector('a');
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveTextContent('this site');
    expect(summary.querySelector('em data[value="place"]')).toBeInTheDocument();
    expect(summary).toHaveTextContent('Read name at this site with place');
    expect(summary.textContent).not.toMatch(/[\u{F0000}-\u{FFFFD}]/u);
  });

  it('shows a choice that is not conditional text as the pill of the value it is on, never its versions', () => {
    const { getByTestId } = renderSummary(
      // A name that is no value at all: a choice on one is not logic.
      'You have {not_a_value, plural, one {**#** friend} other {**#** friends}}.',
      true,
    );
    const summary = getByTestId('summary');

    expect(summary).toHaveTextContent(/^You have not_a_value\.$/);
    expect(
      summary.querySelectorAll('data[data-variable-pill-size]'),
    ).toHaveLength(1);
    expect(
      summary.querySelector('data[value="not_a_value"]'),
    ).toHaveTextContent('not_a_value');
    expect(summary.textContent).not.toContain('friend');
  });

  it('keeps formatting that opens before conditional text and closes after it', () => {
    const { getByTestId } = renderSummary(
      '**Hello {name, select, missing {there} other {{name}}} today**',
      true,
    );
    const summary = getByTestId('summary');

    const strong = summary.querySelector('strong');
    expect(strong).toHaveTextContent(/^Hello name\/there today$/);
    expect(
      strong?.querySelector(
        '[data-conditional-text-summary] data[value="name"]',
      ),
    ).toBeInTheDocument();
    expect(summary.textContent).not.toContain('**');
    expect(summary.textContent).not.toMatch(/[\u{F0000}-\u{FFFFD}]/u);
  });

  it('keeps the headings, paragraphs and rules of text in a field of several lines', () => {
    const { getByTestId } = renderSummary(
      '## Welcome {name}\n\nFirst paragraph.\n\n---\n\nSecond paragraph.',
      true,
      true,
    );
    const summary = getByTestId('summary');

    expect(summary.querySelector('h2 data[value="name"]')).toBeInTheDocument();
    expect(summary.querySelectorAll('p')).toHaveLength(2);
    expect(summary.querySelector('hr')).toBeInTheDocument();
  });

  it('draws text in a field on one line as a label, without a paragraph', () => {
    const { getByTestId } = renderSummary('Tell us about **{name}**', true);
    const summary = getByTestId('summary');

    expect(summary.querySelector('p')).toBeNull();
    expect(
      summary.querySelector('strong data[value="name"]'),
    ).toBeInTheDocument();
  });

  // What the text is drawn as is the field's to say, not the words it holds
  // today.
  it('draws text on one line in a field of several lines as that field draws it', () => {
    const { getByTestId } = renderSummary('Welcome {name}', true, true);

    expect(getByTestId('summary').querySelector('p')).toBeInTheDocument();
  });

  it('draws text over several lines by the rules its host passes', () => {
    const { getByTestId } = render(
      <ProtocolLocalizationProvider localization={ENGLISH}>
        <div data-testid="summary">
          <DynamicMessageSummary
            message={'# Title {name}\n\nBody'}
            markdown
            multiline
            locale={LOCALE}
            site={SITE}
            blockMarkdown={{
              allowedElements: ['p'],
              components: {
                p: ({ children }) => <p data-host="">{children}</p>,
              },
            }}
          />
        </div>
      </ProtocolLocalizationProvider>,
    );
    const summary = getByTestId('summary');

    expect(summary.querySelector('h1')).toBeNull();
    expect(summary.querySelectorAll('p[data-host]')).toHaveLength(1);
    expect(summary).toHaveTextContent(/Title name\s*Body/);
  });

  it('shows plain text as written, with its values as pills', () => {
    const { getByTestId } = renderSummary('Hi **{name}**', false);
    const summary = getByTestId('summary');
    expect(summary.querySelector('strong')).toBe(null);
    expect(summary.textContent).toBe('Hi **name**');
    expect(summary.querySelector('data[value="name"]')).toBeInTheDocument();
  });
});

describe('DynamicMessageSummary pills', () => {
  it('draws each value as the pill of its kind, an attribute’s own name in its own direction', () => {
    const { getByTestId } = render(
      <ProtocolLocalizationProvider localization={ENGLISH}>
        <div data-testid="summary">
          <DynamicMessageSummary
            message={`{${TEAM}} {${YEARS}}`}
            markdown={false}
            multiline={false}
            locale={LOCALE}
            site={{
              context: {
                roles: new Set(['ego']),
                variablesFor: (role) =>
                  role === 'ego'
                    ? { [TEAM_ID]: { name: 'team-b!', type: 'text' } }
                    : undefined,
                functions: {
                  [YEARS_ID]: {
                    function: 'yearsSince',
                    date: { date: '2000-01-01' },
                  },
                },
              },
            }}
          />
        </div>
      </ProtocolLocalizationProvider>,
    );
    const summary = getByTestId('summary');

    // The researcher's name, which reads in its own direction whatever the
    // interface's is.
    const attribute = summary.querySelector('data[value="team-b!"]');
    expect(attribute).toHaveAttribute('data-attribute-type', 'text');
    expect(attribute?.querySelector('[dir="auto"]')).toHaveTextContent(
      'team-b!',
    );

    // Years since, a function of the stage.
    expect(
      summary.querySelector('data[data-attribute-type="function"]'),
    ).toBeInTheDocument();
  });
});

describe('DynamicMessageSummary of a value the place does not offer', () => {
  it('says that a deleted attribute was deleted, in a pill and in conditional text', () => {
    const { getByTestId } = renderSummary(
      `{${TEAM}} and {${CONDITION}, select, true {{${TEAM}}} other {}}`,
      false,
    );
    const summary = getByTestId('summary');

    expect(summary).toHaveTextContent(
      'Deleted attribute and Deleted attribute',
    );
    expect(summary).not.toHaveTextContent(TEAM);
  });

  it('calls an attribute the codebook still has by its name', () => {
    const { getByTestId } = render(
      <ProtocolLocalizationProvider localization={ENGLISH}>
        <div data-testid="summary">
          <DynamicMessageSummary
            message={`Hi {${TEAM}}`}
            markdown={false}
            multiline={false}
            locale={LOCALE}
            site={{
              ...SITE,
              conditions: {
                values: {},
                codebook: {
                  ego: {
                    variables: { [TEAM_ID]: { name: 'team', type: 'text' } },
                  },
                },
                subject: undefined,
                allowEgoRules: true,
              },
            }}
          />
        </div>
      </ProtocolLocalizationProvider>,
    );
    expect(getByTestId('summary')).toHaveTextContent('Hi team');
  });
});

describe('DynamicMessageSummary of a page with a conditional section', () => {
  it('lists each case under a label that says when it is shown', () => {
    const { getByTestId } = renderSummary(
      `Before\n\n{${TEAM}, select, missing {Nobody yet.} other {Thanks, {${TEAM}}.}}\n\nAfter`,
      true,
      true,
    );
    const summary = getByTestId('summary');

    const cases = summary.querySelectorAll('[data-case-summary]');
    expect([...cases].map((sectionCase) => sectionCase.textContent)).toEqual([
      'Any other answerThanks, Deleted attribute.',
      'Not knownNobody yet.',
    ]);
    expect(summary).toHaveTextContent(/^Before.*After$/);
  });

  it('reads a condition about something that is not here now as its editor does', () => {
    const friend = testTypeId('friend');
    const closeness = testVariableId('closeness');
    const { getByTestId } = render(
      <ProtocolLocalizationProvider localization={ENGLISH}>
        <div data-testid="summary">
          <DynamicMessageSummary
            message={`Before\n\n{${CONDITION}, select, true {Close.} other {}}\n\nAfter`}
            markdown
            multiline
            locale={LOCALE}
            site={{
              context: {
                roles: new Set(['node']),
                variablesFor: () => undefined,
              },
              conditions: {
                values: {
                  // Written where the text was about an edge.
                  '11111111-1111-4111-8111-111111111111': {
                    about: 'edge',
                    rules: [
                      {
                        id: testId('rule/close'),
                        type: 'edge',
                        options: {
                          type: friend,
                          attribute: closeness,
                          operator: 'EXACTLY',
                          value: 3,
                        },
                      },
                    ],
                  },
                },
                codebook: {
                  edge: {
                    [friend]: {
                      name: 'Friend',
                      color: 'edge-color-seq-1',
                      variables: {
                        [closeness]: { name: 'closeness', type: 'number' },
                      },
                    },
                  },
                },
                subject: { entity: 'node', type: testTypeId('person') },
                allowEgoRules: false,
              },
            }}
          />
        </div>
      </ProtocolLocalizationProvider>,
    );
    // An edge rule is then about the edges of the node, and names their type.
    expect(
      getByTestId('summary').querySelector('[data-case-summary]'),
    ).toHaveTextContent(/^If Friend/);
  });

  it('says that a case with no content shows nothing, as the editor does', () => {
    const { getByTestId } = renderSummary(
      `Before\n\n{${TEAM}, select, missing {} other {Thanks.}}\n\nAfter`,
      true,
      true,
    );
    const cases = getByTestId('summary').querySelectorAll(
      '[data-case-summary]',
    );
    expect([...cases].map((sectionCase) => sectionCase.textContent)).toEqual([
      'Any other answerThanks.',
      'Not knownNothing is shown',
    ]);
    // In the interface's language, and marked as no text of the protocol's.
    const empty = cases[1]?.querySelector('[data-empty-version]');
    expect(empty).toHaveClass('italic');
  });

  it('draws a case that has words in the text it translates as waiting for its translation', () => {
    const { getByTestId } = render(
      <ProtocolLocalizationProvider localization={ENGLISH}>
        <div data-testid="summary">
          <DynamicMessageSummary
            message={`{${TEAM}, select, missing {} other {}}`}
            markdown
            multiline
            locale={LOCALE}
            site={SITE}
            source={`{${TEAM}, select, missing {} other {Thanks.}}`}
            untranslatedVersion="Not translated yet."
          />
        </div>
      </ProtocolLocalizationProvider>,
    );
    const cases = getByTestId('summary').querySelectorAll(
      '[data-case-summary]',
    );
    // Empty in the source too: nothing is shown, in any language.
    expect([...cases].map((sectionCase) => sectionCase.textContent)).toEqual([
      'Any other answerNot translated yet.',
      'Not knownNothing is shown',
    ]);
  });

  it('shows the `#` of a number block’s version as the value it counts', () => {
    const { getByTestId } = renderSummary(
      `{${TEAM}, select, missing {None.} other {{${TEAM}, plural, one {# team} other {# teams}}}}`,
      true,
      true,
    );
    const summary = getByTestId('summary');

    const cases = summary.querySelectorAll('[data-case-summary]');
    expect(cases).toHaveLength(3);
    for (const sectionCase of [...cases].slice(0, 2)) {
      expect(
        sectionCase.querySelector('data[data-variable-pill-size]'),
      ).toBeTruthy();
    }
    expect(summary.textContent).not.toContain('#');
    expect(summary.querySelector('h1')).toBeNull();
  });
});

describe('DynamicMessageSummary of conditional text', () => {
  it('draws it as the pill of its versions, separated by slashes, with one word for those that show nothing', () => {
    const { getByTestId } = renderSummary(
      `Hello {${CONDITION}, select, true {**you**} other {{name, select, missing {} other {{name}}}}}!`,
      true,
    );
    const summary = getByTestId('summary');
    const pill = summary.querySelector('[data-conditional-text-summary]');
    expect(pill).toHaveTextContent(/^you\/name\/nothing$/);
    expect(pill?.querySelector('strong')).toHaveTextContent('you');
    // The nested conditional text is a pill of its own, inside the outer one.
    expect(
      pill?.querySelector('[data-conditional-text-summary] data[value="name"]'),
    ).toBeInTheDocument();
    expect(summary).toHaveTextContent(/^Hello you\/name\/nothing!$/);
    expect(summary.textContent).not.toMatch(/[\u{F0000}-\u{FFFFD}]/u);
  });

  it('lists each wording once, keeping versions that differ in bold or italic', () => {
    const { getByTestId } = renderSummary(
      `About you, {${CONDITION}, select, true {friend} other {{${CONDITION_2}, select, true {**friend**} other {friend }}}}`,
      true,
    );
    const pill = getByTestId('summary').querySelector(
      '[data-conditional-text-summary]',
    );
    expect(pill).toHaveTextContent(/^friend\/friend$/);
    expect(pill?.querySelectorAll('strong')).toHaveLength(1);

    const plain = renderSummary(
      `Hi {${CONDITION}, select, false {there} other {there}}`,
      false,
    );
    expect(
      plain
        .getAllByTestId('summary')[1]
        ?.querySelector('[data-conditional-text-summary]'),
    ).toHaveTextContent(/^there$/);
  });

  it('keeps each value, and the logic mark, on a line with the words beside it, as the editor does', () => {
    for (const markdown of [true, false]) {
      const { getAllByTestId, unmount } = renderSummary(
        `Hi {${CONDITION}, select, true {Back to the study, {name} and welcome} other {Welcome to the study}}`,
        markdown,
      );
      const pill = getAllByTestId('summary')[0]?.querySelector(
        '[data-conditional-text-summary]',
      );
      // Nothing in the pill is kept from wrapping as a whole version.
      expect(
        pill?.querySelector(
          '[data-conditional-text-version].whitespace-nowrap',
        ),
      ).toBeNull();
      const runs = Array.from(
        pill?.querySelectorAll('[data-conditional-text-together]') ?? [],
      );
      // The slash after the first version is kept with its last word, so
      // it never starts a line of its own.
      expect(runs.map((run) => run.textContent)).toEqual([
        'Back',
        'study, name and',
        'welcome/',
      ]);
      for (const run of runs) expect(run).toHaveClass('inline-block');
      expect(runs[0]?.querySelector('svg')).not.toBeNull();
      expect(runs[1]?.querySelector('data[value="name"]')).not.toBeNull();
      expect(
        runs[2]?.querySelector('[data-conditional-text-separator]'),
      ).not.toBeNull();
      expect(
        pill?.querySelectorAll('[data-conditional-text-separator]'),
      ).toHaveLength(1);
      unmount();
    }
  });

  it('draws conditional text inside a version as a pill that wraps with the words, kept out of the runs kept together', () => {
    for (const markdown of [true, false]) {
      const { getAllByTestId, unmount } = renderSummary(
        `Hi {${CONDITION}, select, true {Back, {${CONDITION_2}, select, true {to {name} again} other {to the study}} and welcome} other {Welcome {name}}}`,
        markdown,
      );
      const pill = getAllByTestId('summary')[0]?.querySelector(
        '[data-conditional-text-summary]',
      );
      const nested = pill?.querySelector('[data-conditional-text-summary]');
      expect(nested).toHaveTextContent(/^to name again\/to the study$/);
      expect(nested?.closest('[data-conditional-text-together]')).toBeNull();
      // Its values are still kept with their words, inside it.
      expect(
        nested?.querySelector(
          '[data-conditional-text-together] data[value="name"]',
        ),
      ).not.toBeNull();
      // The outer slash follows the words after the nested pill.
      expect(
        Array.from(
          pill?.querySelectorAll('[data-conditional-text-together]') ?? [],
        ).map((run) => run.textContent),
      ).toContain('welcome/');
      unmount();
    }
  });

  it('keeps the slash after a version that ends in bold words with them', () => {
    const { getByTestId } = renderSummary(
      `Hi {${CONDITION}, select, true {**dear friend**} other {there}}`,
      true,
    );
    const separator = getByTestId('summary').querySelector(
      '[data-conditional-text-separator]',
    );
    expect(
      separator?.closest('[data-conditional-text-together]'),
    ).toHaveTextContent(/^friend\/$/);
  });

  it('draws it in plain text too', () => {
    const { getByTestId } = renderSummary(
      `Hi {${CONDITION}, select, false {there} other {friend}}`,
      false,
    );
    expect(
      getByTestId('summary').querySelector('[data-conditional-text-summary]'),
    ).toHaveTextContent(/^there\/friend$/);
  });
});
