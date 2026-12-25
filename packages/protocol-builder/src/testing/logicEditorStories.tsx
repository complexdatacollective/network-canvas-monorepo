import { useState } from 'react';
import { expect, spyOn } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  dynamicValueNameFor,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  optionCaseKey,
} from '@codaco/protocol-validation';
import {
  attributeName,
  conditionName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import { DynamicMessageEditor } from '../fields/dynamicText/DynamicMessageEditor.tsx';
import {
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from '../fields/dynamicText/editorEnvironment.ts';
import { functionsOf } from '../fields/dynamicText/functionCatalog.ts';
import type { DynamicMessageSite } from '../fields/dynamicText/messageSite.ts';
import { ProtocolLocalizationProvider } from '../localization/ProtocolLocalization.tsx';

/**
 * What the stories of conditional text and of conditional sections share: a
 * string of a stage about a Person node, in its editor, with the definitions
 * of the stage and cases that depend on them.
 */

const PERSON = testTypeId('person');
export const NAME = testVariableId('name');
export const AGE = testVariableId('age');
const GENDER = testVariableId('gender');
const MAN = testId('option/gender/man');
const WOMAN = testId('option/gender/woman');
const NON_BINARY = testId('option/gender/non-binary');
type Variables = NonNullable<
  Parameters<typeof nodeTypeFixture>[0]
>['variables'];
const NODE_VARIABLES: Variables = {
  [NAME]: { name: 'name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
  [GENDER]: {
    name: 'gender',
    type: 'categorical',
    options: [
      { id: MAN, value: 'man', label: { en: 'Man' } },
      { id: WOMAN, value: 'woman', label: { en: 'Woman' } },
      { id: NON_BINARY, value: 'non-binary', label: { en: 'Non-binary' } },
    ],
  },
  [testVariableId('occupation')]: { name: 'occupation', type: 'text' },
  [testVariableId('employer')]: { name: 'employer', type: 'text' },
};
const AGE_NEXT_YEAR = testId('dynamic-attribute/age next year');
const NODE_DYNAMIC_ATTRIBUTES = {
  [AGE_NEXT_YEAR]: {
    name: 'age next year',
    type: 'number',
    value: {
      value: attributeName('node', AGE),
    },
  },
} as const;
/** The name that the dynamic attribute of the person has in the text. */
export const AGE_NEXT_YEAR_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: AGE_NEXT_YEAR,
});
const EGO_VARIABLES = {
  [testVariableId('employed')]: { name: 'employed', type: 'boolean' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      variables: NODE_VARIABLES,
      dynamicAttributes: NODE_DYNAMIC_ATTRIBUTES,
    }),
  },
  ego: { variables: EGO_VARIABLES },
};

const ADULT = testId('conditional-text/condition/adult');
export const COUNT = testId('conditional-text/function/people');
const DEFINITIONS: TextDefinitions = {
  conditions: {
    [ADULT]: {
      about: 'node',
      rules: [
        {
          id: testId('conditional-text/rule/adult'),
          type: 'node',
          options: {
            type: PERSON,
            attribute: AGE,
            operator: 'GREATER_THAN_OR_EQUAL',
            value: 18,
          },
        },
      ],
    },
  },
  functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
};

const FOUND_NAME = testId('conditional-text/function/name');
const FOUND_LABEL = testId('conditional-text/function/label');
const NODE_NUMBER = testId('conditional-text/function/number');
const HAS_NAME = testId('conditional-text/condition/name');
const HAS_LABEL = testId('conditional-text/condition/label');
const answeredRule = (found: string) => ({
  id: testId(`conditional-text/rule/${found}`),
  type: 'function',
  options: { function: found, operator: 'EXISTS' },
});
const functionValue = (id: string) =>
  `{${dynamicValueNameFor({ kind: 'function', id })}}`;
/**
 * What the default label of a node type says: the attribute found by one name,
 * or by another, or the node's number.
 */
export const FOUND_DEFINITIONS: TextDefinitions = {
  conditions: {
    [HAS_NAME]: {
      about: 'node',
      join: 'AND',
      rules: [
        answeredRule(FOUND_NAME),
        {
          id: testId('conditional-text/rule/person'),
          type: 'node',
          options: { type: PERSON, attribute: AGE, operator: 'EXISTS' },
        },
      ],
    },
    [HAS_LABEL]: { about: 'node', rules: [answeredRule(FOUND_LABEL)] },
  },
  functions: {
    [FOUND_NAME]: {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'name' },
    },
    [FOUND_LABEL]: {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'label' },
    },
    [NODE_NUMBER]: { function: 'nodeNumber', about: 'node' },
  },
};
/** The string that goes with `FOUND_DEFINITIONS`. */
export const FOUND_MESSAGE = `{${conditionName(HAS_NAME)}, select, true {${functionValue(FOUND_NAME)}} other {{${conditionName(HAS_LABEL)}, select, true {${functionValue(FOUND_LABEL)}} other {Node ${functionValue(NODE_NUMBER)}}}}}`;

/** Words that change with whether the person is an adult. */
export const byAge = (adult: string, otherwise: string) =>
  `{${conditionName(ADULT)}, select, true {${adult}} other {${otherwise}}}`;

/** Words that change with the answer to one question. */
export const pronounCases = (man: string, woman: string, other: string) =>
  `{${attributeName('node', GENDER)}, select, missing {${other}} ${optionCaseKey(MAN)} {${man}} ${optionCaseKey(WOMAN)} {${woman}} other {${other}}}`;

/** Enough paragraphs for the page to scroll. */
export const FILLER = Array.from(
  { length: 30 },
  () => 'You can stop the interview at any time.',
);

type HarnessProps = Readonly<{
  /** The string that is being edited, as it is stored. */
  message: string;
  /** Whether it is text of several lines, as on an Information stage. */
  multiLine?: boolean;
  /** Whether the string can only be read. */
  readOnly?: boolean;
  /** Whether only its words can be changed, as in a translation. */
  wordsOnly?: boolean;
  /** The width of the column that it is in, in pixels. */
  width?: number;
  /** The direction of the string's language. */
  dir?: 'ltr' | 'rtl';
  /** The conditions and functions of the stage. */
  definitions?: TextDefinitions;
  /** Whether it is in a section, which is a surface one level above the page. */
  inSection?: boolean;
}>;

/** A string of a stage about a Person node, with the stage's definitions. */
export function LogicEditorHarness({
  message,
  multiLine = false,
  readOnly = false,
  wordsOnly = false,
  width,
  dir,
  definitions: given = DEFINITIONS,
  inSection = false,
}: HarnessProps) {
  const [text, setText] = useState(message);
  const [definitions, setDefinitions] = useState(given);
  const owner: EditorOwner = {
    owner: { kind: 'stage' },
    definitions,
    ...(!wordsOnly && {
      writeDefinitions: (update) => setDefinitions(update),
    }),
  };
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node', 'ego']),
    entityTypeOf: (role) => (role === 'node' ? PERSON : undefined),
    variablesFor: (role) => (role === 'ego' ? EGO_VARIABLES : NODE_VARIABLES),
    dynamicAttributesFor: (role) =>
      role === 'node' ? NODE_DYNAMIC_ATTRIBUTES : undefined,
    functions: functionsOf(definitions.functions),
    conditions: new Map(
      Object.keys(definitions.conditions).map((id) => [
        id,
        { about: 'node' as const },
      ]),
    ),
  };
  const site: DynamicMessageSite = {
    context,
    conditions: {
      values: definitions.conditions,
      codebook: CODEBOOK,
      subject: { entity: 'node', type: PERSON },
      allowEgoRules: true,
    },
  };
  const label = multiLine ? 'Page content' : 'Prompt';
  const field = (
    <>
      <span id="string-label" className="mb-2 block font-semibold">
        {label}
      </span>
      <DynamicMessageEditor
        id="string"
        name="string"
        ariaLabelledBy="string-label"
        ariaDescribedBy=""
        readOnly={readOnly}
        markdown
        singleLine={!multiLine}
        message={text}
        onMessageChange={(next) => setText(next ?? '')}
        locale="en"
        site={site}
      />
    </>
  );
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <DialogProvider>
        <EditorOwnerContext value={owner}>
          <div className="mx-auto max-w-4xl p-8" style={{ width }} dir={dir}>
            {inSection ? (
              <Surface noContainer spacing="none" shadow="none">
                <Surface noContainer spacing="sm" data-testid="section">
                  {field}
                </Surface>
              </Surface>
            ) : (
              field
            )}
            <output data-testid="message" hidden>
              {text}
            </output>
          </div>
        </EditorOwnerContext>
      </DialogProvider>
    </ProtocolLocalizationProvider>
  );
}

/** What React has refused to draw in the story that is running. */
const refused: string[] = [];

/**
 * For the meta of stories that change the text: fails a story in which a
 * change of the text is made while React runs effects, which cannot draw the
 * elements in the text then, and says so.
 */
export const failsOnChangesInEffects = {
  beforeEach: () => {
    refused.length = 0;
    const { error: report } = console;
    const reported = spyOn(console, 'error');
    reported.mockImplementation((...args: unknown[]) => {
      if (String(args[0]).includes('flushSync')) refused.push(String(args[0]));
      report(...args);
    });
    return () => reported.mockRestore();
  },
  // Not in the cleanup above, which would fail the next story instead.
  afterEach: async () => {
    await expect(refused).toEqual([]);
  },
};
