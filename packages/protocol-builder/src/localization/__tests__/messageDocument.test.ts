import { describe, expect, it } from 'vitest';

import { suppliedStageText } from '@codaco/interview/supplied-wording';
import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
  type MessageNode,
  messageStructure,
  optionCaseKey,
  readContentDocument,
} from '@codaco/protocol-validation';

import type { RichTextContent } from '../../markdown/markdownAdapter';
import {
  conditionVersionKey,
  documentToMessage,
  fieldBlockNodeOf,
  type FieldText,
  type MessageDocumentFormat,
  MessageDocumentProblem,
  messageToDocument,
} from '../messageDocument';

const DOCUMENT: MessageDocumentFormat = {
  markdown: true,
  singleLine: false,
  assetBlocks: true,
};
const MARKDOWN_LINE: MessageDocumentFormat = {
  markdown: true,
  singleLine: true,
};
const PLAIN: MessageDocumentFormat = { markdown: false, singleLine: true };

const ast = (message: string) => messageStructure(message);

/** The message, through the editor and back, as researcher text. */
const roundTrip = (
  message: string,
  format: MessageDocumentFormat,
  fieldText?: (fieldId: string) => FieldText | undefined,
) =>
  documentToMessage(
    messageToDocument(message, format, {
      ...(fieldText !== undefined && { fieldText }),
    }),
    format,
  );

const problemOf = (message: string, format: MessageDocumentFormat) => {
  try {
    messageToDocument(message, format);
  } catch (error) {
    if (error instanceof MessageDocumentProblem) return error.kind;
    throw error;
  }
  return undefined;
};

const COND_A = '11111111-1111-4111-8111-111111111111';
const COND_B = '22222222-2222-4222-8222-222222222222';
/** The names that text uses for the conditions `COND_A` and `COND_B`. */
const CONDITION_A = dynamicValueNameFor({
  kind: 'condition',
  conditionId: COND_A,
});
const CONDITION_B = dynamicValueNameFor({
  kind: 'condition',
  conditionId: COND_B,
});
const DYNAMIC_A = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: COND_A,
});
const GENDER = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: '33333333-3333-4333-8333-333333333333',
});
const AGE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: '44444444-4444-4444-8444-444444444444',
});
const WOMAN = optionCaseKey('55555555-5555-4555-8555-555555555555');
const MAN = optionCaseKey('66666666-6666-4666-8666-666666666666');
const FIELD_1 = '77777777-7777-4777-8777-777777777777';
const FIELD_2 = '88888888-8888-4888-8888-888888888888';

describe('researcher text of one line', () => {
  it('shows each value as an inline value', () => {
    expect(
      messageToDocument('Tell us about **{name}**.', MARKDOWN_LINE),
    ).toEqual({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Tell us about ' },
            {
              type: 'inlineValue',
              attrs: { id: 'name' },
              marks: [{ type: 'bold' }],
            },
            { type: 'text', text: '.' },
          ],
        },
      ],
    });
  });

  it.each([
    'Plain words',
    'Hello {name}, welcome back.',
    '**Hello {name}**, and _you_.',
    "Braces '{like this}' and it's {name}'s",
    'A [link](https://example.com) beside {name}',
    `Ask about {${DYNAMIC_A}} work`,
  ])('keeps the markdown message %s', (message) => {
    expect(ast(roundTrip(message, MARKDOWN_LINE).message ?? '')).toEqual(
      ast(message),
    );
  });

  it('keeps plain text', () => {
    const message = "A *plain* title for {name} with braces '{'";
    expect(ast(roundTrip(message, PLAIN).message ?? '')).toEqual(ast(message));
  });

  it('refuses a choice inside the line that is not conditional text', () => {
    expect(
      problemOf(
        'Tell us about {not_a_value, select, a {A} other {B}}.',
        MARKDOWN_LINE,
      ),
    ).toBe('inlineChoice');
  });

  it('writes an empty line as no message', () => {
    expect(
      documentToMessage(
        { type: 'doc', content: [{ type: 'paragraph' }] },
        MARKDOWN_LINE,
      ).message,
    ).toBeUndefined();
  });
});

describe('researcher text of several lines', () => {
  it.each([
    ['blocks with values', '# Hello {name}\n\n- one\n- two {name}'],
    [
      'a conditions conditional section',
      `Before\n\n{${CONDITION_A}, select, true {Shown when met} other {Otherwise this}}\n\nAfter`,
    ],
    [
      'an "If not" conditional section',
      `{${CONDITION_A}, select, false {Not met} other {Met}}`,
    ],
    [
      'else-if rows',
      `{${CONDITION_A}, select, true {First} other {{${CONDITION_B}, select, false {Second} other {Third}}}}`,
    ],
    [
      'an answers conditional section',
      `{${GENDER}, select, missing {Unknown} ${WOMAN} {# Her\n\nwords} ${MAN} {His} other {Theirs}}`,
    ],
    [
      'a number conditional section',
      `{${AGE}, select, missing {No age} other {{${AGE}, plural, one {One year} other {{${AGE}} years}}}}`,
    ],
    [
      'a conditional section nested in a case',
      `{${CONDITION_A}, select, true {Outer\n\n{${CONDITION_B}, select, true {You} other {Them}}} other {}}`,
    ],
    ['empty cases', `{${CONDITION_A}, select, true {} other {}}\n\nAfter`],
    [
      'blank lines beside a conditional section and in a case',
      `Before\n\n&nbsp;\n\n{${CONDITION_A}, select, true {One\n\n&nbsp;\n\nTwo} other {}}\n\n&nbsp;\n\n&nbsp;\n\nAfter`,
    ],
    [
      'blank lines between fields',
      `${fieldBlockMarkdown(FIELD_1)}\n\n&nbsp;\n\n&nbsp;\n\n${fieldBlockMarkdown(FIELD_2)}`,
    ],
    [
      'an asset block in a case',
      `{${CONDITION_A}, select, true {![A map](asset:a1)} other {Words}}`,
    ],
  ])('keeps %s', (_name, message) => {
    expect(roundTrip(message, DOCUMENT).message).toBe(message);
  });

  it('leaves out blank lines at either end of the text', () => {
    const line = (text: string): RichTextContent => ({
      type: 'paragraph',
      content: [{ type: 'text', text }],
    });
    const field = messageToDocument(fieldBlockMarkdown(FIELD_1), DOCUMENT);
    expect(
      documentToMessage(
        {
          type: 'doc',
          content: [
            { type: 'paragraph' },
            ...(field.content ?? []),
            { type: 'paragraph' },
            line('After'),
            { type: 'paragraph' },
          ],
        },
        DOCUMENT,
      ).message,
    ).toBe(`${fieldBlockMarkdown(FIELD_1)}\n\n&nbsp;\n\nAfter`);
  });

  it('writes text that is only blank lines as no message', () => {
    expect(
      documentToMessage(
        {
          type: 'doc',
          content: [{ type: 'paragraph' }, { type: 'paragraph' }],
        },
        DOCUMENT,
      ).message,
    ).toBeUndefined();
  });

  it('reads a conditional section as a block with a node for each case', () => {
    const document = messageToDocument(
      `{${CONDITION_A}, select, true {Met} other {{${CONDITION_B}, select, false {Not B} other {}}}}`,
      DOCUMENT,
    );
    expect(document.content).toEqual([
      {
        type: 'conditionalSection',
        attrs: { meta: { kind: 'conditions' } },
        content: [
          {
            type: 'conditionalSectionCase',
            attrs: {
              key: `row:${COND_A}`,
              meta: { conditionId: COND_A, when: 'met' },
            },
            content: [
              { type: 'paragraph', content: [{ type: 'text', text: 'Met' }] },
            ],
          },
          {
            type: 'conditionalSectionCase',
            attrs: {
              key: `row:${COND_B}`,
              meta: { conditionId: COND_B, when: 'notMet' },
            },
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Not B' }],
              },
            ],
          },
          {
            type: 'conditionalSectionCase',
            attrs: { key: 'otherwise', meta: null },
            content: [{ type: 'paragraph' }],
          },
        ],
      },
    ]);
  });

  it('keeps a literal # in a number case, as text', () => {
    const message = `{${AGE}, select, missing {} other {{${AGE}, plural, one {'#' Heading} other {Many}}}}`;
    const { message: written } = roundTrip(message, DOCUMENT);
    expect(written).toBe(message);
    const reading = readContentDocument(written ?? '');
    expect(reading.problems).toEqual([]);
  });

  it('shows the count of a number case as the value it is on', () => {
    const document = messageToDocument(
      `{${AGE}, select, missing {} other {{${AGE}, plural, other {# years}}}}`,
      DOCUMENT,
    );
    const sectionCase = document.content?.[0]?.content?.[0];
    expect(sectionCase?.content?.[0]?.content?.[0]).toEqual({
      type: 'inlineValue',
      attrs: { id: AGE },
    });
    expect(roundTrip(messageStructureText(document), DOCUMENT).message).toBe(
      `{${AGE}, select, missing {} other {{${AGE}, plural, other {{${AGE}} years}}}}`,
    );
  });

  it('refuses a choice inside a sentence that is not conditional text', () => {
    expect(
      problemOf('Hello {not_a_value, select, a {A} other {B}}', DOCUMENT),
    ).toBe('inlineChoice');
  });

  it('refuses a whole-block choice of no logic shape', () => {
    expect(problemOf('{not_a_value, select, a {A} other {B}}', DOCUMENT)).toBe(
      'unreadableDocument',
    );
  });

  it('writes a document of nothing as no message', () => {
    expect(
      documentToMessage(
        { type: 'doc', content: [{ type: 'paragraph' }] },
        DOCUMENT,
      ).message,
    ).toBeUndefined();
  });
});

describe('a form document', () => {
  const fields: Record<string, FieldText> = {
    [FIELD_1]: {
      variable: 'v1',
      showValidationHints: true,
      inline: true,
      prompt: 'How old is **{node_label}**?',
      hint: 'In years',
    },
    [FIELD_2]: { variable: 'v2', showValidationHints: false, inline: false },
  };
  const fieldText = (fieldId: string) => fields[fieldId];
  const message = [
    '# About you',
    fieldBlockMarkdown(FIELD_1),
    `{${CONDITION_A}, select, true {${fieldBlockMarkdown(FIELD_2)}} other {}}`,
  ].join('\n\n');

  it('shows each field as a block with its question and hint', () => {
    const document = messageToDocument(message, DOCUMENT, { fieldText });
    expect(document.content?.[1]).toEqual({
      type: 'fieldBlock',
      attrs: {
        fieldId: FIELD_1,
        variable: 'v1',
        showValidationHints: true,
        inline: true,
      },
      content: [
        {
          type: 'fieldLabel',
          content: [
            { type: 'text', text: 'How old is ' },
            {
              type: 'inlineValue',
              attrs: { id: 'node_label' },
              marks: [{ type: 'bold' }],
            },
            { type: 'text', text: '?' },
          ],
        },
        { type: 'fieldHint', content: [{ type: 'text', text: 'In years' }] },
      ],
    });
  });

  it('gives the block of one field, as the document shows it', () => {
    const field = fieldText(FIELD_1);
    expect(field).toBeDefined();
    expect(field && fieldBlockNodeOf(FIELD_1, field)).toEqual(
      messageToDocument(message, DOCUMENT, { fieldText }).content?.[1],
    );
  });

  it('names the conditional text in a field’s question as the editor names it', () => {
    const block = fieldBlockNodeOf(
      FIELD_1,
      {
        variable: 'v1',
        showValidationHints: true,
        inline: false,
        prompt: `{${CONDITION_A}, select, true {Are you living?} other {Is this person living?}}`,
      },
      {
        logicLabel: (meta) => `Logic ${meta.kind}`,
        versionLabel: (_meta, key) => `Version ${key}`,
      },
    );
    const element = block && firstVersions(block);
    expect(element?.attrs?.label).toBe('Logic conditions');
    expect(element?.attrs?.versions).toEqual([
      expect.objectContaining({
        label: `Version ${conditionVersionKey(COND_A)}`,
      }),
      expect.objectContaining({ label: 'Version otherwise' }),
    ]);
  });

  it('writes the document back, with the text of each field beside it', () => {
    const written = roundTrip(message, DOCUMENT, fieldText);
    expect(written.message).toBe(message);
    expect(Object.fromEntries(written.fieldTexts)).toEqual(fields);
  });

  it('writes the conditional text in a field’s question and hint back into its prompt and hint', () => {
    const withLogic: Record<string, FieldText> = {
      [FIELD_1]: {
        variable: 'v1',
        showValidationHints: false,
        inline: false,
        prompt: `{${CONDITION_A}, select, true {Are you living?} other {Is this person living?}}`,
        hint: `Answer {${CONDITION_B}, select, false {for them} other {for yourself}}`,
      },
    };
    const written = roundTrip(
      fieldBlockMarkdown(FIELD_1),
      DOCUMENT,
      (fieldId) => withLogic[fieldId],
    );
    expect(Object.fromEntries(written.fieldTexts)).toEqual(withLogic);
  });

  it('shows a field that the form does not list as an indeterminate block', () => {
    const document = messageToDocument(
      fieldBlockMarkdown(FIELD_2),
      DOCUMENT,
      {},
    );
    expect(document.content?.[0]?.attrs).toEqual({
      fieldId: FIELD_2,
      variable: '',
      showValidationHints: false,
      inline: false,
    });
  });
});

describe('the wording Network Canvas supplies, through the editor and back', () => {
  // Every language the supplied wording is written in.
  const LOCALES = [
    'en',
    'de',
    'es',
    'fr',
    'it',
    'nl',
    'pt-BR',
    'zh-Hans',
    'zh-Hant',
  ];
  // The stages whose supplied wording contains contextual attributes and
  // logic, which the stage editor edits as any other text of the stage.
  const texts = [
    'FamilyPedigree',
    'NarrativePedigree',
    'NameGenerator',
    'NameGeneratorQuickAdd',
    'NameGeneratorRoster',
  ].flatMap((stageType) =>
    suppliedStageText(stageType, {
      defaultLocale: 'en',
      locales: LOCALES,
    }).flatMap(({ path, value }) =>
      Object.entries(value)
        .filter(([, message]) => message.includes('{'))
        .map(([locale, message]) => ({
          name: `${stageType} ${path.join('.')} (${locale})`,
          message,
        })),
    ),
  );

  it('finds the translatable strings with logic', () => {
    expect(texts.length).toBeGreaterThan(400);
  });

  /**
   * Researcher text writes a plural's `#` as the value it counts, which
   * reads the same: the number, formatted for the language.
   */
  const countsAsValues = (
    nodes: readonly MessageNode[],
    plural?: string,
  ): MessageNode[] =>
    nodes.map((node) => {
      if (node.kind === 'count' && plural !== undefined) {
        return { kind: 'argument', name: plural };
      }
      if (node.kind !== 'switch') return node;
      return {
        ...node,
        versions: node.versions.map((version) => ({
          ...version,
          nodes: countsAsValues(
            version.nodes,
            node.type === 'plural' ? node.argument : undefined,
          ),
        })),
      };
    });
  const read = (message: string) => {
    const structure = ast(message);
    return 'nodes' in structure ? countsAsValues(structure.nodes) : structure;
  };

  it('opens every one as researcher text and keeps what it says', () => {
    const changed = texts
      .filter(({ message }) => {
        const kept = roundTrip(message, MARKDOWN_LINE).message ?? '';
        return JSON.stringify(read(kept)) !== JSON.stringify(read(message));
      })
      .map(({ name }) => name);
    expect(changed).toEqual([]);
  });
});

/** The message a document writes, for a second trip through the editor. */
function messageStructureText(document: RichTextContent): string {
  return documentToMessage(document, DOCUMENT).message ?? '';
}

/** The first versions element in a document, at any depth. */
const firstVersions = (
  content: RichTextContent,
): RichTextContent | undefined => {
  if (content.type === 'versions') return content;
  for (const child of content.content ?? []) {
    const found = firstVersions(child);
    if (found !== undefined) return found;
  }
  return undefined;
};

describe('conditional text in researcher text', () => {
  const IF_ELSE = `{${CONDITION_A}, select, true {Are you living?} other {{${CONDITION_B}, select, false {Is **{name}** living?} other {Is this person living?}}}}`;

  it('reads an “If” with an “Else if not” as one element with its versions', () => {
    const element = firstVersions(
      messageToDocument(`${IF_ELSE} Please answer.`, MARKDOWN_LINE, {
        conditionalText: {
          logicLabel: (meta) => `Logic ${meta.kind}`,
          versionLabel: (_meta, key) => `Version ${key}`,
        },
      }),
    );
    expect(element?.attrs).toEqual({
      label: 'Logic conditions',
      meta: {
        kind: 'conditions',
        conditionVersions: [
          { conditionId: COND_A, when: 'met' },
          { conditionId: COND_B, when: 'notMet' },
        ],
      },
      versions: [
        {
          key: conditionVersionKey(COND_A),
          label: `Version ${conditionVersionKey(COND_A)}`,
          content: [{ type: 'text', text: 'Are you living?' }],
        },
        {
          key: conditionVersionKey(COND_B),
          label: `Version ${conditionVersionKey(COND_B)}`,
          content: [
            { type: 'text', text: 'Is ' },
            {
              type: 'inlineValue',
              attrs: { id: 'name' },
              marks: [{ type: 'bold' }],
            },
            { type: 'text', text: ' living?' },
          ],
        },
        {
          key: 'otherwise',
          label: 'Version otherwise',
          content: [{ type: 'text', text: 'Is this person living?' }],
        },
      ],
    });
  });

  it('shows the versions of answers before the version for any other answer, and that for no answer last', () => {
    const element = firstVersions(
      messageToDocument(
        `{${GENDER}, select, missing {them} ${WOMAN} {her} other {him}}`,
        MARKDOWN_LINE,
      ),
    );
    expect(element?.attrs?.versions).toEqual([
      expect.objectContaining({ key: WOMAN }),
      expect.objectContaining({ key: 'otherwise' }),
      expect.objectContaining({ key: 'missing' }),
    ]);
    expect(element?.attrs?.meta).toEqual({ kind: 'answers', value: GENDER });
  });

  it.each([
    ['an “If” in a sentence', `Hello ${IF_ELSE} there`, MARKDOWN_LINE],
    [
      'an “If not”',
      `{${CONDITION_A}, select, false {not met} other {met}}`,
      MARKDOWN_LINE,
    ],
    [
      'answers, with a space kept at the end of a version',
      `I see {${GENDER}, select, missing {} ${WOMAN} {her } ${MAN} {him } other {them }}today`,
      MARKDOWN_LINE,
    ],
    [
      'a number',
      `{${AGE}, select, missing {an unknown age} other {{${AGE}, plural, one {{${AGE}} year} other {{${AGE}} years}}}}`,
      MARKDOWN_LINE,
    ],
    [
      'conditional text inside a version',
      `{${CONDITION_A}, select, true {You are {${GENDER}, select, missing {here} ${WOMAN} {_she_} other {they}}} other {Nobody}}`,
      MARKDOWN_LINE,
    ],
    [
      'plain text',
      `A {${CONDITION_A}, select, true {plain} other {*plain*}} title`,
      PLAIN,
    ],
    [
      'conditional text in a paragraph and in a conditional section',
      `Hello {${CONDITION_A}, select, true {you} other {them}}\n\n{${CONDITION_B}, select, true {Ask {${GENDER}, select, missing {them} other {her}}} other {}}`,
      DOCUMENT,
    ],
  ])('keeps %s as it is written', (_name, message, format) => {
    expect(roundTrip(message, format).message).toBe(message);
  });

  it('writes the number of a plural version as the value it is on', () => {
    expect(
      roundTrip(
        `{${AGE}, select, missing {} other {{${AGE}, plural, other {# years}}}}`,
        MARKDOWN_LINE,
      ).message,
    ).toBe(
      `{${AGE}, select, missing {} other {{${AGE}, plural, other {{${AGE}} years}}}}`,
    );
  });

  it('keeps conditional text in the question of a field', () => {
    const question = `{${CONDITION_A}, select, true {Are you living?} other {Is this person living?}}`;
    const field: FieldText = {
      variable: 'v',
      showValidationHints: false,
      inline: false,
      prompt: question,
    };
    const written = documentToMessage(
      messageToDocument(fieldBlockMarkdown(FIELD_1), DOCUMENT, {
        fieldText: () => field,
      }),
      DOCUMENT,
    );
    expect(written.fieldTexts.get(FIELD_1)?.prompt).toBe(question);
  });

  it('writes an “If” left with no condition version as its otherwise version', () => {
    const document: RichTextContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Hello ' },
            {
              type: 'versions',
              attrs: {
                label: '',
                meta: { kind: 'conditions', conditionVersions: [] },
                versions: [
                  {
                    key: 'otherwise',
                    label: '',
                    content: [{ type: 'text', text: 'there' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    expect(documentToMessage(document, MARKDOWN_LINE).message).toBe(
      'Hello there',
    );
  });
});
