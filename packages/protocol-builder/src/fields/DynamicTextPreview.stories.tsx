import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { FieldStoryHost } from '../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../testing/host/createInMemoryHost.ts';
import { fixtureStageId } from '../testing/protocolFixture.ts';
import { DynamicTextPreview } from './DynamicTextPreview.tsx';

const STAGE_ID = fixtureStageId('anonymisation-1');

const TODAY_ID = testId('story/function/today');
const TODAY = dynamicValueNameFor({ kind: 'function', id: TODAY_ID });

/** The stage, with the use of Today’s date that a preview shows. */
const seedToday = (host: InMemoryHost) => {
  const stage = sectionId({ kind: 'stage', stageId: STAGE_ID });
  host.store.applyAsCollaborator(stage, {
    ...host.store.read(stage).document,
    functions: { [TODAY_ID]: { function: 'today' } },
  });
};

const preview = (value: unknown) => (
  <div data-testid="preview">
    <DynamicTextPreview value={value} />
  </div>
);

const meta = {
  title: 'Protocol Builder/Fields/Preview of text with values',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'How text a participant reads shows in a collapsed row of a stage editor: in the editing language, with markdown rendered as the participant will read it, and each value the interview fills in shown as the pill that the editor shows.',
      },
    },
  },
  args: {
    stageId: STAGE_ID,
    sectionTitle: 'A row’s preview',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof FieldStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Text without values is rendered as markdown, with no pills. */
export const PlainText: Story = {
  args: {
    children: preview({ en: 'Please answer **every** question.' }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const shown = await canvas.findByTestId('preview');
    await expect(shown).toHaveTextContent('Please answer every question.');
    await expect(shown.querySelector('strong')).toHaveTextContent('every');
    await expect(
      shown.querySelector('data[data-variable-pill-size]'),
    ).toBeNull();
  },
};

/** A value the text shows is drawn as its pill, named for what it holds. */
export const ShowingAValue: Story = {
  args: {
    children: preview({ en: `Welcome. Today is {${TODAY}}.` }),
    seedEdit: seedToday,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const shown = await canvas.findByTestId('preview');
    // The pill names the value; its first word is held beside its icon.
    await waitFor(async () => {
      await expect(
        shown.querySelector('data[value="Today’s date"]'),
      ).toBeInTheDocument();
    });
    await expect(shown).toHaveTextContent(/^Welcome\. Today is .+\.$/);
  },
};

const CONDITION = 'condition_6f1c2a4e_0b3d_4c5e_9f7a_1d2e3f4a5b6c';

/**
 * Conditional text in a row drawn on a coloured card, as a list of prompts or
 * fields draws its rows: the pill, its logic mark and the slash between its
 * versions are drawn in the colour of the text on the card, as the attribute
 * pills there are. In the conditional section's own colour they were all but
 * invisible on a purple card.
 */
export const ConditionalTextOnACard: Story = {
  args: {
    children: (
      <div
        data-testid="card"
        className="bg-primary text-primary-contrast publish-colors rounded p-4"
      >
        <DynamicTextPreview
          value={{
            en: `{${CONDITION}, select, true {You named this person.} other {This person has no name.}}`,
          }}
        />
      </div>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    const card = await canvas.findByTestId('card');
    const pill = await waitFor(() => {
      const found = card.querySelector<HTMLElement>(
        '[data-conditional-text-summary]',
      );
      if (found === null) throw new Error('No pill of conditional text yet.');
      return found;
    });
    await expect(pill).toHaveTextContent(
      'You named this person./This person has no name.',
    );

    const textColour = getComputedStyle(card).color;
    const mark = pill.querySelector('svg');
    const separator = pill.querySelector('[aria-hidden="true"]:not(svg)');
    await expect(mark).not.toBeNull();
    await expect(separator).toHaveTextContent('/');
    // The mark is drawn in the card's text colour, not the conditional section's
    // blue. The slash and the pill's edge are the same colour, faded.
    await expect(getComputedStyle(mark as Element).color).toBe(textColour);
  },
};
