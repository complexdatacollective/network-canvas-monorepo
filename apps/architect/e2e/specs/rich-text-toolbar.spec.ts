import type { Locator } from '@playwright/test';

import {
  expect,
  informationProtocol,
  PHOTO_FILE,
  test,
} from '../fixtures/information-page.js';
import { chooseFromInsertMenu } from '../pageobjects/rich-text.js';
import { StageEditor } from '../pageobjects/stage-editor.js';
import { TextAttributes } from '../pageobjects/text-attributes.js';

// The toolbar of a rich text field: the controls above the text that format
// it and insert media. Exercised on an Information stage's page, whose
// "Configure content" section holds the one rich text field that has all of them.

test('shows each text style in the list of them as it is set in the text', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol('# Welcome\n\nBye.'),
    PHOTO_FILE,
  );
  const editor = new StageEditor(architectPage);
  await editor.richText().locator('p', { hasText: 'Bye.' }).click();
  await editor
    .section('Configure content')
    .getByRole('button', { name: /^Text style:\s*Paragraph$/ })
    .click();
  const fontSize = (name: string) =>
    architectPage
      .getByRole('menuitemradio', { name, exact: true })
      .getByText(name, { exact: true })
      .evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).fontSize),
      );
  const paragraph = await fontSize('Paragraph');
  const heading = await fontSize('Heading 1');
  expect(heading).toBeGreaterThan(paragraph);
  // The list's own button is not a sample: it is set as the toolbar is.
  const trigger = await editor
    .section('Configure content')
    .getByRole('button', { name: /^Text style:/ })
    .evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
  expect(trigger).toBeLessThan(heading);
});

/**
 * The names of the toolbar's buttons that are not on the same line as its
 * first, or that reach past one of its sides.
 */
const buttonsOutOfRow = (toolbar: Locator) =>
  toolbar.evaluate((bar) => {
    const sides = bar.getBoundingClientRect();
    const buttons = Array.from(bar.querySelectorAll('button'));
    const first = buttons[0]?.getBoundingClientRect();
    if (first === undefined) throw new Error('The toolbar holds nothing');
    return buttons
      .filter((button) => {
        const box = button.getBoundingClientRect();
        return (
          Math.abs(box.top + box.bottom - first.top - first.bottom) > 8 ||
          box.left < sides.left - 0.5 ||
          box.right > sides.right + 0.5
        );
      })
      .map((button) => button.getAttribute('aria-label') ?? button.textContent);
  });

/**
 * Attributes are added from the Insert menu, and have no button of their own
 * in the toolbar: the menu's item opens the list of attributes.
 */
const expectAttributeListFromInsertMenu = async (toolbar: Locator) => {
  await expect(
    toolbar.getByRole('button', { name: 'Attribute', exact: true }),
  ).toHaveCount(0);
  await chooseFromInsertMenu(toolbar, /^Attribute/);
  await expect(new TextAttributes(toolbar.page()).menu()).toBeInViewport();
};

test('draws every control on one row where there is room for them', async ({
  architectPage,
  openInformationPage,
}) => {
  await architectPage.setViewportSize({ width: 1280, height: 720 });
  await openInformationPage(
    informationProtocol('# Welcome\n\nBye.'),
    PHOTO_FILE,
  );
  const editor = new StageEditor(architectPage);
  await expect(editor.richText()).toBeEditable();
  const toolbar = editor.section('Configure content').getByRole('toolbar');
  for (const name of [
    /^Text style:/,
    'Bold',
    'Italic',
    'List',
    'Add link',
    'Insert',
    'Undo',
    'Redo',
  ]) {
    await expect(
      toolbar.getByRole('button', { name, exact: true }),
    ).toBeVisible();
  }
  await expect(
    toolbar.getByRole('button', { name: 'More', exact: true }),
  ).toHaveCount(0);
  expect(await buttonsOutOfRow(toolbar)).toEqual([]);
  await expectAttributeListFromInsertMenu(toolbar);
});

test('keeps to one row in a narrow window, with the rest in the More menu', async ({
  architectPage,
  openInformationPage,
}) => {
  await architectPage.setViewportSize({ width: 480, height: 720 });
  await openInformationPage(
    informationProtocol('# Welcome\n\nBye.'),
    PHOTO_FILE,
  );
  const editor = new StageEditor(architectPage);
  await expect(editor.richText()).toBeEditable();
  const toolbar = editor.section('Configure content').getByRole('toolbar');
  const more = toolbar.getByRole('button', { name: 'More', exact: true });
  await expect(more).toBeVisible();
  for (const name of [/^Text style:/, 'Bold', 'Insert']) {
    await expect(
      toolbar.getByRole('button', { name, exact: true }),
    ).toBeVisible();
  }
  for (const name of ['Italic', 'List', 'Add link', 'Undo', 'Redo']) {
    await expect(
      toolbar.getByRole('button', { name, exact: true }),
    ).toHaveCount(0);
  }
  expect(await buttonsOutOfRow(toolbar)).toEqual([]);

  await more.click();
  for (const name of [/^Italic/, /^Bullet list/, /^Numbered list/]) {
    await expect(
      architectPage.getByRole('menuitemcheckbox', { name }),
    ).toBeVisible();
  }
  for (const name of [/^Add link/, /^Undo/, /^Redo/]) {
    await expect(architectPage.getByRole('menuitem', { name })).toBeVisible();
  }
  await architectPage.keyboard.press('Escape');
  await expect(architectPage.getByRole('menu')).toHaveCount(0);
  await expectAttributeListFromInsertMenu(toolbar);
});

test('stays in view while a long text scrolls', async ({
  architectPage,
  openInformationPage,
}) => {
  const paragraphs = Array.from(
    { length: 60 },
    (_, index) => `Paragraph ${index + 1}.`,
  );
  await openInformationPage(
    informationProtocol(paragraphs.join('\n\n')),
    PHOTO_FILE,
  );
  const editor = new StageEditor(architectPage);
  await expect(editor.richText()).toBeEditable();
  const toolbar = editor.section('Configure content').getByRole('toolbar');
  const first = editor.richText().getByText('Paragraph 1.', { exact: true });
  const last = editor.richText().getByText('Paragraph 60.', { exact: true });

  await last.scrollIntoViewIfNeeded();
  await expect(first).not.toBeInViewport();
  await expect(toolbar).toBeInViewport({ ratio: 1 });
  // In view and not under something else, such as the page's own header.
  await expect
    .poll(() =>
      toolbar.evaluate((bar) => {
        const box = bar.getBoundingClientRect();
        return bar.contains(
          document.elementFromPoint(
            box.left + box.width / 2,
            box.top + box.height / 2,
          ),
        );
      }),
    )
    .toBe(true);
});

test('comes before the text in the Tab order', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol('# Welcome\n\nBye.'),
    PHOTO_FILE,
  );
  const editor = new StageEditor(architectPage);
  await editor.richText().locator('p', { hasText: 'Bye.' }).click();
  await expect(editor.richText()).toBeFocused();
  const toolbar = editor.section('Configure content').getByRole('toolbar');

  await architectPage.keyboard.press('Shift+Tab');
  await expect(toolbar.locator(':focus')).toHaveCount(1);
  // The toolbar is one stop, so the next is the text.
  await architectPage.keyboard.press('Tab');
  await expect(editor.richText()).toBeFocused();
});
