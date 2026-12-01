import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from '@codaco/protocol-validation';
import { sectionId } from '@codaco/studio-sync/taxonomy';

import {
  CONTENT_LABEL,
  EGO_NAME_VALUE,
  INFORMATION_STAGE,
  pageContentField,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../../testing/host/createInMemoryHost.ts';
import { testId } from '../../testing/testId.ts';

const NAME_GIVEN = testId('story/condition/inline-name-given');

/** The participant's name, which the rule asks about. */
const EGO_NAME = (() => {
  const parsed = parseDynamicValueName(EGO_NAME_VALUE);
  return parsed?.kind === 'attribute' ? parsed.variableId : '';
})();

/** A page whose greeting changes with whether the participant gave a name. */
const greeting = `Hello {${dynamicValueNameFor({ kind: 'condition', conditionId: NAME_GIVEN })}, select, true {**{${EGO_NAME_VALUE}}**} other {there}}, and welcome.`;

const seedPageWithInlineLogic = (host: InMemoryHost) => {
  const page = sectionId({ kind: 'stage', stageId: INFORMATION_STAGE });
  host.store.applyAsCollaborator(page, {
    ...host.store.read(page).document,
    content: { 'en-US': greeting },
    conditions: {
      [NAME_GIVEN]: {
        rules: [
          {
            id: testId('story/rule/inline-name-given'),
            type: 'ego',
            options: { attribute: EGO_NAME, operator: 'EXISTS' },
          },
        ],
      },
    },
  });
};

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Inline logic settings',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Inline logic: wording inside a line that changes with the case. It is drawn as a pill that shows its versions, and clicking the pill opens its settings: the logic and its rules, which logic blocks share, and the wording of each case, written in a Show field with Bold, Italic, Emoji and the Attribute menu.',
      },
    },
  },
  args: {
    stageId: INFORMATION_STAGE,
    sectionTitle: 'Content',
    children: pageContentField,
    seedEdit: seedPageWithInlineLogic,
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const openSettings = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  await awaitPassiveEffects();
  const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
  const pill = await waitFor(() => {
    const found = editor.querySelector<HTMLElement>('[data-versions-pill]');
    if (found === null) throw new Error('No inline logic yet');
    return found;
  });
  await userEvent.click(pill);
  const settings = await body.findByRole('dialog', { name: 'Logic' });
  return { canvas, editor, pill, settings: within(settings) };
};

/**
 * The pill shows each version, separated by slashes, and opens the settings
 * beside it: the logic, a case for each version with its rules and its Show
 * field, the note on languages, and Delete logic.
 */
export const ThePillAndItsSettings: Story = {
  play: async ({ canvasElement }) => {
    const { pill, settings } = await openSettings(canvasElement);
    await expect(pill).toHaveTextContent('there');
    await expect(settings.getByText('If')).toBeVisible();
    await expect(settings.getByText('Otherwise')).toBeVisible();
    await expect(
      settings.getByRole('textbox', { name: 'Show: Otherwise' }),
    ).toHaveTextContent('there');
    await expect(
      settings.getByText(/The rules are the same in every language/),
    ).toBeVisible();
    await expect(
      settings.getByRole('button', { name: 'Delete logic' }),
    ).toBeVisible();
  },
};

/**
 * What is written in a Show field is saved in the text, as the version of
 * its case.
 */
export const WritingACase: Story = {
  play: async ({ canvasElement }) => {
    const { canvas, settings } = await openSettings(canvasElement);
    const show = settings.getByRole('textbox', { name: 'Show: Otherwise' });
    // A double click selects the word, which the typing replaces.
    await userEvent.dblClick(within(show).getByText('there'));
    await userEvent.keyboard('friend');
    await waitFor(async () => {
      await expect(show).toHaveTextContent(/^friend$/);
    });
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(
        within(canvasElement.ownerDocument.body).queryByRole('dialog', {
          name: 'Logic',
        }),
      ).toBeNull();
    });
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));
    const status = canvas.getByRole('status', { name: 'Save status' });
    await waitFor(async () => {
      await expect(status).toHaveTextContent('other {friend}');
    });
  },
};

/**
 * The Logic tool wraps the line in new logic, whose first case shows the
 * line, and opens its settings at once.
 */
export const PuttingInLogic: Story = {
  args: { seedEdit: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    const editor = await canvas.findByRole('textbox', { name: CONTENT_LABEL });
    await userEvent.click(editor);
    await userEvent.keyboard('Welcome back');
    await userEvent.click(canvas.getByRole('button', { name: 'Logic' }));
    const settings = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'Logic',
      }),
    );
    await expect(
      await settings.findByRole('textbox', { name: 'Show: If' }),
    ).toHaveTextContent('Welcome back');
    await expect(
      editor.querySelector('[data-versions-pill]'),
    ).toHaveTextContent('Welcome back');
  },
};
