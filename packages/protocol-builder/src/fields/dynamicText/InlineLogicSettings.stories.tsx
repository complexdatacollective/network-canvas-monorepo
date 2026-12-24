import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import {
  CONTENT_LABEL,
  EGO_NAME_VALUE,
  INFORMATION_STAGE,
  pageContentField,
} from '../../testing/dynamicTextStories.tsx';
import { FieldStoryHost } from '../../testing/FieldStoryHost.tsx';
import type { InMemoryHost } from '../../testing/host/createInMemoryHost.ts';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import { expectNotClipped } from '../../testing/logicStories.tsx';
import { testId } from '../../testing/testId.ts';
import { hostBarsStyle } from '../hostBars.ts';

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
  title: 'Protocol Builder/Fields/Dynamic text/Conditional text settings',
  component: FieldStoryHost,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Conditional text: words inside a line that change with the case. It is drawn as a pill that shows its versions, and clicking the pill opens its settings: what the cases depend on and what selects each case, which conditional sections share, and the words of each case, written in a Show field with Bold, Italic, the Attribute menu and an Insert menu for emoji.',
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
  const settings = await body.findByRole('dialog', {
    name: 'Conditional text',
  });
  return { canvas, editor, pill, settings: within(settings) };
};

/**
 * The pill shows each version, separated by slashes, and opens the settings
 * beside it: the logic, a case for each version with its rules and its Show
 * field, and Delete logic. No note stands between them: what a translation
 * may change is in the documentation.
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
      settings.queryByText(/The rules are the same in every language/),
    ).toBeNull();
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
    // The editor's own Select All, which the typing replaces. Not a double
    // click: the editor types over the selection it last read from the page,
    // and it reads a selection that the browser makes only when the
    // browser's `selectionchange` arrives, a task that a busy machine can run
    // after the typing has begun. Its Select All sets the selection itself.
    await userEvent.click(show);
    await waitFor(async () => {
      await expect(show).toHaveFocus();
    });
    await userEvent.keyboard(withMod('a'));
    await userEvent.keyboard('friend');
    await waitFor(async () => {
      await expect(show).toHaveTextContent(/^friend$/);
    });
    await userEvent.keyboard('{Escape}');
    await waitFor(async () => {
      await expect(
        within(canvasElement.ownerDocument.body).queryByRole('dialog', {
          name: 'Conditional text',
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
 * The Insert menu’s Conditional text item wraps the line in new logic, whose first case shows the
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
    await chooseFromInsertMenu(canvasElement, /^Conditional text/);
    const settings = within(
      await within(canvasElement.ownerDocument.body).findByRole('dialog', {
        name: 'Conditional text',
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

// The bars of a host such as Architect's stage editor: a title along the top
// of the window, and the bar that saves the stage along its bottom.
const COVERED = { top: 60, bottom: 330 } as const;

/**
 * In a host whose own bars cover the top and bottom of the window, the
 * settings keep clear of both, with the room between them as their most:
 * what does not fit scrolls under their heading, which stays in sight, and
 * Delete logic, at their end, can be scrolled to and pressed. Tab moves round
 * their own controls, and never out of them to the page.
 */
export const KeptClearOfTheHostsBars: Story = {
  render: (args) => (
    <div
      style={{
        ...hostBarsStyle({
          top: `${COVERED.top}px`,
          bottom: `${COVERED.bottom}px`,
        }),
        // The page starts below the bar at its top, as a host's does: the
        // settings open beside the pill, which must not be under the bar.
        paddingTop: COVERED.top,
      }}
    >
      <FieldStoryHost {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const { settings } = await openSettings(canvasElement);
    const popup = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'Conditional text' },
    );
    const window = canvasElement.ownerDocument.defaultView;
    if (window === null) throw new Error('No window');
    const room = {
      top: COVERED.top + 8,
      bottom: window.innerHeight - COVERED.bottom - 8,
    };
    const viewport = await waitFor(() => {
      const found = popup.querySelector('.scroll-area-viewport');
      if (!(found instanceof HTMLElement)) throw new Error('No viewport yet');
      return found;
    });
    await waitFor(() => {
      const box = popup.getBoundingClientRect();
      expect(box.height).toBeGreaterThan(100);
      expect(box.top).toBeGreaterThanOrEqual(room.top - 0.5);
      expect(box.bottom).toBeLessThanOrEqual(room.bottom + 0.5);
      // Taller than the room: they scroll within.
      expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
    });

    const remove = settings.getByRole('button', { name: 'Delete logic' });
    viewport.scrollTop = viewport.scrollHeight;
    await waitFor(() => {
      const shown = viewport.getBoundingClientRect();
      const at = remove.getBoundingClientRect();
      expect(at.top).toBeGreaterThanOrEqual(shown.top - 0.5);
      expect(at.bottom).toBeLessThanOrEqual(shown.bottom + 0.5);
      const pressed = canvasElement.ownerDocument.elementFromPoint(
        at.left + at.width / 2,
        at.top + at.height / 2,
      );
      expect(remove.contains(pressed)).toBe(true);
    });
    // Nor does the edge cut off Add case, beside it, or its focus ring.
    await expectNotClipped(settings.getByRole('button', { name: 'Add case' }));
    // Scrolled to their end, the heading is still in sight, above what
    // scrolls.
    const heading = within(popup).getByText('Conditional text', {
      selector: '[data-pill-popover-heading] *',
    });
    await expect(viewport.contains(heading)).toBe(false);
    const headingAt = heading.getBoundingClientRect();
    await expect(headingAt.top).toBeGreaterThanOrEqual(
      popup.getBoundingClientRect().top,
    );
    await expect(headingAt.bottom).toBeLessThanOrEqual(
      viewport.getBoundingClientRect().top,
    );

    // Tab from their last control goes round to their first, and Shift+Tab
    // back to the last: never out to the page.
    remove.focus();
    await userEvent.tab();
    await expect(popup.contains(document.activeElement)).toBe(true);
    await expect(remove).not.toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(remove).toHaveFocus();
  },
};
