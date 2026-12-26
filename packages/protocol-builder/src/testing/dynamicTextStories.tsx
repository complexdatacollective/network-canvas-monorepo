import { expect, userEvent, waitFor } from 'storybook/test';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  informationStage,
} from '@codaco/protocol-validation';

import DynamicTextField from '../fields/DynamicTextField.tsx';
import { markdownTextShapeAt } from '../localization/textShape.ts';
import type { InMemoryHost } from './host/createInMemoryHost.ts';
import { fixtureStageId } from './protocolFixture.ts';

/**
 * What the stories of the researcher's text editor share: an Information
 * stage's page, and a page that shows the participant's name and contains a
 * conditional section about whether the participant gave their name.
 */

export const INFORMATION_STAGE = fixtureStageId('information-1');

export const CONTENT_LABEL = 'Page content';

/** An Information stage's page: text of several lines. */
export const pageContentField = (
  <Field<typeof DynamicTextField>
    name="content"
    component={DynamicTextField}
    label={CONTENT_LABEL}
    dynamicValues="stageText"
    shape={markdownTextShapeAt(informationStage, ['content'])}
  />
);

/** The fixture's one ego attribute: the participant's name. */
const EGO_NAME = '63dd79a3-4154-52ad-b515-fb3cc8d24811';

const NAME_GIVEN = testId('story/condition/name-given');

const TODAY = testId('story/function/today');

/** The name that the stage's use of Today's date has in the text. */
export const TODAY_VALUE = dynamicValueNameFor({ kind: 'function', id: TODAY });

/** The name that the participant's name has in the text. */
export const EGO_NAME_VALUE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: EGO_NAME,
});

const NAME_GIVEN_NAME = dynamicValueNameFor({
  kind: 'condition',
  conditionId: NAME_GIVEN,
});

/** The content of the section that is shown when its rules are met. */
export const SHOWN_WHEN_MET = 'Thank you for telling us your name.';

/** The page's text, as it is stored. */
export const pageText = [
  '# Welcome',
  '',
  `Your name is {${EGO_NAME_VALUE}}. Today is {${TODAY_VALUE}}.`,
  '',
  `{${NAME_GIVEN_NAME}, select, true {${SHOWN_WHEN_MET}} other {Please tell us your name.}}`,
].join('\n');

/** The Information stage with the page above, its condition and its function. */
export const seedPageWithLogic = (host: InMemoryHost) => {
  const page = sectionId({ kind: 'stage', stageId: INFORMATION_STAGE });
  host.store.applyAsCollaborator(page, {
    ...host.store.read(page).document,
    content: { 'en-US': pageText },
    functions: { [TODAY]: { function: 'today' } },
    conditions: {
      [NAME_GIVEN]: {
        rules: [
          {
            id: testId('story/rule/name-given'),
            type: 'ego',
            options: { attribute: EGO_NAME, operator: 'EXISTS' },
          },
        ],
      },
    },
  });
};

/**
 * Selects the page's conditional section with a click on its first caption,
 * as a researcher does: its settings show while it is selected. Resolves to
 * the section.
 */
export const selectConditionalSection = async (
  canvasElement: HTMLElement,
): Promise<HTMLElement> => {
  const caption = await waitFor(() => {
    const found = canvasElement.querySelector(
      '[data-conditional-section-heading]',
    );
    if (found === null) throw new Error('No conditional section');
    return found;
  });
  await userEvent.click(caption.querySelector('[lang]') ?? caption);
  const block = caption.closest<HTMLElement>('[data-conditional-section-view]');
  if (block === null) throw new Error('No conditional section');
  await waitFor(() => expect(block).toHaveAttribute('data-selected'));
  return block;
};
