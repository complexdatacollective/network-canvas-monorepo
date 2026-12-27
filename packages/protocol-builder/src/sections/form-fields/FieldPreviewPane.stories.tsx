import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { testId } from '@codaco/protocol-builder-core/testing/testId';

import { networkComposerStageEditor } from '../../editors/network-composer/NetworkComposerStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureStageId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';

const PERSON_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'name',
);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The fixture's network composer, with a form on its node entry for each new
 * person.
 *
 * A composer's form is the one that is still edited a field at a time, in
 * this dialog; the other forms are written as documents.
 */
const composerWithForm = (field: Record<string, unknown>) => {
  const { fields } = loadFixtureStage('network-composer-1');
  const [entry] = Array.isArray(fields.nodes) ? fields.nodes : [];
  if (!isRecord(entry)) throw new Error('The fixture composer has no node.');
  return {
    type: 'NetworkComposer' as const,
    fields: {
      ...fields,
      nodes: [
        {
          ...entry,
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: PERSON_NAME,
                component: 'Text',
                ...field,
              },
            ],
          },
        },
      ],
    },
  };
};

/**
 * The two panes, as a browser lays them out.
 *
 * jsdom gives every Tailwind class a zero box, so where the panes actually SIT
 * cannot be asserted in the unit suite at all — which is the whole reason this
 * story exists. Everything else about the preview (what it renders, what it
 * reads, what it refuses to write) is held in `FieldPreviewPane.test.tsx` and
 * the network composer's own tests.
 *
 * The rule under test is a CONTAINER query on the dialog's own width
 * (`DialogForm`'s `@min-[60rem]`), not a viewport media query — so the lever
 * here is the viewport only because the dialog is as wide as the viewport
 * allows it to be. The workspace preset caps at 80rem, so a 1200px viewport
 * puts the dialog well above the breakpoint and a 700px one well below it.
 */
const meta = {
  title: 'Protocol Builder/Stage editors/Form field preview',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('network-composer-1'),
    stage: composerWithForm({
      label: { 'en-US': 'What is their name?' },
    }),
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={networkComposerStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Editing a form field is a two-pane dialog: the field’s settings on the left, and on the right the question as the participant will meet it, in the interview’s own theme. Below the dialog’s breakpoint the two stack into one column and the divider between them goes away, because there is nothing left to divide.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Opens the dialog of a field this form already collects, and waits for it to
 * arrive.
 *
 * The popup fades and scales in, and while it is doing that every box in it is
 * a fraction of its final size and every colour is composited against what is
 * behind it. Both of the things these stories are about — where the panes sit,
 * and what axe makes of the contrast the moment the play returns — read the
 * wrong thing from a dialog still on its way. A precondition, not an oracle:
 * the assertions after it still fail when the layout is wrong.
 */
const openTheFieldDialog = async () => {
  await awaitPassiveEffects();
  await userEvent.click(
    await screen.findByRole('button', { name: 'Edit form field' }),
  );
  const dialog = await screen.findByRole('dialog', { name: 'Edit form field' });
  await waitFor(async () => {
    const style = getComputedStyle(dialog);
    await expect(style.opacity).toBe('1');
    await expect(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(
      style.transform,
    );
  });
  return within(dialog);
};

const panesOf = (dialog: ReturnType<typeof within>) => ({
  fields: dialog.getByRole('form', { name: 'Configuration' }),
  preview: dialog.getByRole('region', { name: 'Interactive preview' }),
  // `role="slider"`: the researcher adjusts how much of the dialog each pane
  // gets, which is a value rather than a boundary (`ResizableFlexPanel`).
  //
  // `hidden: true` and no name, so the SAME locator answers in both stories.
  // Stacked, the handle is `display: none`, and a hidden element has no
  // accessible name to match on — a named query would then find nothing and
  // the assertion below could not tell that from a misspelling. The name is
  // asserted where the handle is on screen.
  handle: dialog.getAllByRole('slider', { hidden: true })[0],
});

/** Wide enough for the split: the settings and the preview sit side by side. */
export const SideBySide: Story = {
  play: async () => {
    const dialog = await openTheFieldDialog();
    const { fields, preview, handle } = panesOf(dialog);

    await waitFor(async () => {
      const fieldsBox = fields.getBoundingClientRect();
      const previewBox = preview.getBoundingClientRect();
      // Two columns: the preview starts to the right of where the settings
      // end, and both start at the same height.
      await expect(previewBox.left).toBeGreaterThanOrEqual(fieldsBox.right);
      await expect(Math.abs(previewBox.top - fieldsBox.top)).toBeLessThan(2);
    });
    // There are two panes to divide, so the divider is on screen — and it says
    // what dragging it does.
    await expect(handle).toBeVisible();
    await expect(handle).toHaveAccessibleName('Resize form and preview panes');
  },
};

/**
 * Narrower than the dialog's breakpoint: one column, and no divider.
 *
 * 700px rather than a named preset so the number the assertion depends on is
 * the number written here — the dialog is the viewport less its own margins,
 * which at this width is comfortably under 60rem.
 */
export const StackedWhenNarrow: Story = {
  parameters: {
    viewport: {
      options: {
        narrowForTheSplit: {
          name: 'Narrower than the dialog’s split',
          type: 'desktop',
          styles: { width: '700px', height: '900px' },
        },
      },
      defaultViewport: 'narrowForTheSplit',
    },
  },
  play: async () => {
    const dialog = await openTheFieldDialog();
    const { fields, preview, handle } = panesOf(dialog);

    await waitFor(async () => {
      const fieldsBox = fields.getBoundingClientRect();
      const previewBox = preview.getBoundingClientRect();
      // One column: the preview begins below the settings rather than beside
      // them, and the two start at the same edge.
      await expect(previewBox.top).toBeGreaterThanOrEqual(fieldsBox.bottom);
      await expect(Math.abs(previewBox.left - fieldsBox.left)).toBeLessThan(2);
    });
    // Nothing to divide, so the divider is not offered.
    await expect(handle).not.toBeVisible();
  },
};

/**
 * A protocol in two languages: the preview carries a language menu of its own,
 * and choosing from it moves the whole dialog.
 *
 * The question is written in both languages and the hint only in English, so
 * the menu has something to flag, and a participant reading Spanish would meet
 * the English hint — which is what the preview shows once Spanish is chosen.
 */
export const SwitchingLanguage: Story = {
  args: {
    localization: { defaultLocale: 'en-US', locales: ['en-US', 'es'] },
    stage: composerWithForm({
      label: {
        'en-US': 'What is your name?',
        'es': '¿Cómo te llamas?',
      },
      hint: { 'en-US': 'Use the name you go by.' },
    }),
  },
  play: async () => {
    const dialog = await openTheFieldDialog();
    const { fields, preview } = panesOf(dialog);

    await expect(
      within(preview).getByRole('textbox', { name: 'What is your name?' }),
    ).toBeVisible();

    const trigger = within(preview).getByRole('button', {
      name: /Editing language/,
    });
    await userEvent.click(trigger);
    const spanish = await screen.findByRole('menuitemradio', {
      name: /^español/i,
    });
    await waitFor(async () => {
      await expect(within(spanish).getByText('Missing')).toBeVisible();
    });
    await userEvent.click(spanish);
    await waitFor(async () => {
      await expect(screen.queryByRole('menu')).toBeNull();
      await expect(trigger).toHaveFocus();
    });

    // The preview reads in Spanish, with the English hint a participant
    // reading Spanish would be shown in its place.
    await expect(
      within(preview).getByRole('textbox', { name: '¿Cómo te llamas?' }),
    ).toBeVisible();
    await expect(
      within(preview).getByText('Use the name you go by.'),
    ).toBeVisible();
    await expect(trigger).toHaveTextContent(/español/i);

    // One language for the whole dialog: the settings beside the preview have
    // moved with it.
    for (const menu of within(fields).getAllByRole('button', {
      name: /Editing language/,
    })) {
      await expect(menu).toHaveTextContent(/español/i);
    }
  },
};
