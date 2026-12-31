import type { Locator } from '@playwright/test';

import {
  DRAWN_FILES,
  expect,
  gotoProtocol,
  informationProtocol,
  PHOTO_ASSET,
  PHOTO_FILE,
  test,
} from '../../fixtures/information-page.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import {
  pageText,
  readProtocolJson,
  readStageJson,
} from '../../helpers/read-store.js';
import { AssetBlocks, placeBlockAt } from '../../pageobjects/asset-block.js';
import {
  chooseFromInsertMenu,
  writeHeadingAndText,
} from '../../pageobjects/rich-text.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

// The page is ONE rich text: a heading is a heading in it, and each image,
// audio recording or video is a block in it, saved as a markdown image whose
// address names a protocol resource (`![alt](asset:<id>?size=medium)`). The
// page's editor is the "Create or edit content" field of the "Configure content" section
// (`StageEditor.richText()`); the toolbar above it formats the text and
// inserts media from its Insert menu, and has a spec of its own
// (`rich-text-toolbar.spec.ts`).

test('creates a valid Information stage from scratch', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Information');
  await editor.setStageName('About This Study');

  await writeHeadingAndText(
    editor.richText(),
    'Welcome',
    'Thanks for taking part.',
  );

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  expect(stage.type).toBe('Information');
  expect(pageText(stage)).toBe('# Welcome\n\nThanks for taking part.');
  // `stageSnapshotJson` (helpers/normalize-stage.ts) normalizes generated ids
  // AND serializes to the exact string `toMatchSnapshot`'s file-snapshot mode
  // needs — see that function's comment for why a bare `normalizeStage(...)`
  // object or a plain `JSON.stringify` (no trailing newline) both break here.
  // This is the pattern every other interface spec should copy.
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'information-stage.json',
  );
});

test('places an image in the text from the Insert menu, with its settings', async ({
  architectPage,
  seed,
}) => {
  await seed(
    { ...emptyProtocol(), assetManifest: PHOTO_ASSET },
    {
      assets: PHOTO_FILE,
    },
  );
  await gotoProtocol(architectPage);
  const editor = new StageEditor(architectPage);
  await editor.createNew('Information');
  await editor.setStageName('About This Study');
  await writeHeadingAndText(editor.richText(), 'Welcome', 'Look at this.');

  await chooseFromInsertMenu(editor.section('Configure content'), /^Image/);
  // The browser is titled for the kind the field accepts, and each stored
  // resource is a button named for its own file; choosing one closes it.
  const resourceBrowser = architectPage.getByRole('dialog', {
    name: 'Choose an image',
  });
  await expect(resourceBrowser).toBeVisible();
  await resourceBrowser
    .getByRole('button', { name: 'photo.svg', exact: true })
    .click();
  await expect(resourceBrowser).toBeHidden();

  // The image just placed is selected; its settings open from the button in
  // its tab. An image has a description, and no playback; it is sized by
  // dragging its corner, so a new one has no size. With no description yet,
  // it is named for its file.
  const blocks = new AssetBlocks(architectPage);
  await expect(blocks.image('photo.svg')).toBeVisible();
  const settings = await blocks.openSettings(blocks.block('photo.svg'));
  await settings.getByLabel('Description', { exact: true }).fill('A photo');
  await expect(settings.getByLabel('Start playing automatically')).toHaveCount(
    0,
  );

  await editor.save();

  const stage = await readStageJson(architectPage, 0, (saved) =>
    (pageText(saved) ?? '').includes('asset:photo-asset'),
  );
  expect(pageText(stage)).toBe(
    '# Welcome\n\nLook at this.\n\n![A photo](asset:photo-asset)',
  );
});

test('deletes a placed image from the text, keeping its file among the resources', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A photo](asset:photo-asset?size=small)\n\nBye.',
    ),
    PHOTO_FILE,
  );
  const blocks = new AssetBlocks(architectPage);

  // Clicking a block selects it; it is deleted from its tab.
  await blocks.block('A photo').click();
  await blocks.deleteButton(blocks.block('A photo')).click();
  await expect(blocks.image('A photo')).toHaveCount(0);

  await new StageEditor(architectPage).save();

  const stage = await readStageJson(
    architectPage,
    0,
    (saved) => !(pageText(saved) ?? '').includes('asset:'),
  );
  expect(pageText(stage)).toBe('# Welcome\n\nBye.');
  // The file stays among the protocol's resources.
  const protocol = await readProtocolJson(architectPage);
  expect(Object.keys(protocol.assetManifest ?? {})).toContain('photo-asset');
});

test('keeps a placed image, byte for byte, through an edit of the text around it', async ({
  architectPage,
  openInformationPage,
}) => {
  const block = '![A photo](asset:photo-asset?size=large&loop=false)';
  await openInformationPage(
    informationProtocol(`# Welcome\n\n${block}\n\nBye`),
    PHOTO_FILE,
  );
  const editor = new StageEditor(architectPage);

  // The caret goes to the end of the last paragraph, after the block.
  await editor.richText().locator('p').last().click();
  await architectPage.keyboard.press('End');
  await architectPage.keyboard.insertText('!');
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (saved) =>
    (pageText(saved) ?? '').endsWith('Bye!'),
  );
  expect(pageText(stage)).toBe(`# Welcome\n\n${block}\n\nBye!`);
});

test('shows an image’s settings only while it is selected and the researcher is in the field', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A photo](asset:photo-asset?size=small)\n\nBye.',
    ),
    PHOTO_FILE,
  );
  const pageEditor = new StageEditor(architectPage).richText();
  const blocks = new AssetBlocks(architectPage);
  const settings = blocks.settings();
  const description = settings.getByLabel('Description', { exact: true });
  await expect(pageEditor).toBeEditable();
  await expect(settings).toBeHidden();

  // Selecting the image shows its settings button, not its settings, and
  // leaves the keyboard in the text.
  const button = blocks.settingsButton(blocks.block('A photo'));
  await blocks.image('A photo').click();
  await expect(button).toBeVisible();
  await expect(settings).toBeHidden();
  await expect(pageEditor).toBeFocused();

  // Enter presses the button: the settings open, at their first control.
  // Escape closes them, and gives focus back to the button; the image is
  // still selected, and Enter on the button opens them again.
  await architectPage.keyboard.press('Enter');
  await expect(description).toBeFocused();
  await architectPage.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(button).toBeFocused();
  await expect(blocks.block('A photo')).toHaveAttribute(
    'data-selected',
    'true',
  );
  await architectPage.keyboard.press('Enter');
  await expect(description).toBeFocused();

  // A press in the text closes them.
  await pageEditor.locator('p', { hasText: 'Bye.' }).click();
  await expect(settings).toBeHidden();
});

test('resizes an image by dragging the handle on its corner, to the nearest size', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A photo](asset:photo-asset?size=large)\n\nBye.',
    ),
    // Stored as the image it is, so that the picture is drawn: a picture that
    // cannot be drawn has no corner to take hold of.
    DRAWN_FILES,
  );
  const blocks = new AssetBlocks(architectPage);
  const image = blocks.image('A photo');
  const settings = await blocks.openSettings(blocks.block('A photo'));

  // The whole picture in view, so the pointer stays on the page as it goes.
  await image.evaluate((element) =>
    element.scrollIntoView({ block: 'center' }),
  );
  const handle = await blocks.resizeCorner().boundingBox();
  if (handle === null) throw new Error('The corner is not drawn');
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;

  // The picture follows how far the pointer has gone from where it took
  // hold, and the nearest size is named: a little way up is one size
  // smaller, further is two. (A square picture held to 60% of this 720px
  // window is 432px tall; Medium holds it to 384px and Small to 192px.)
  await architectPage.mouse.move(x, y);
  await architectPage.mouse.down();
  await architectPage.mouse.move(x, y - 60, { steps: 5 });
  // While it is dragged, the picture is drawn at the height it is dragged
  // to, the size it would take is named beside the handle, and the settings
  // stay under the picture.
  await expect
    .poll(async () => (await image.boundingBox())?.height ?? 0)
    .toBeCloseTo(432 - 60, 0);
  const pill = (name: string) =>
    new StageEditor(architectPage).richText().getByText(name, { exact: true });
  await expect(pill('Medium')).toBeVisible();
  await expect(settings).toBeVisible();
  const picture = await image.boundingBox();
  const shelf = await settings.boundingBox();
  if (picture === null || shelf === null) throw new Error('Nothing is drawn');
  expect(shelf.y).toBeGreaterThanOrEqual(picture.y + picture.height);
  await architectPage.mouse.move(x, y - 220, { steps: 10 });
  await expect(pill('Small')).toBeVisible();
  await architectPage.mouse.up();

  // Let go, the settings are still open.
  await expect(settings).toBeVisible();

  await blocks.saveFromText('Bye.');
  const stage = await readStageJson(architectPage, 0, (saved) =>
    (pageText(saved) ?? '').includes('size=small'),
  );
  expect(pageText(stage)).toBe(
    '# Welcome\n\n![A photo](asset:photo-asset?size=small)\n\nBye.',
  );
});

// The handle is drawn beside the frame round the selected picture, at its
// bottom corner at the end of the line (the right, in text that reads left
// to right), outside the frame, so that it covers none of the picture.
test('puts the resize handle beside the bottom right corner of the frame of a selected image', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A photo](asset:photo-asset?size=small)\n\nBye.',
    ),
    DRAWN_FILES,
  );
  const blocks = new AssetBlocks(architectPage);
  await blocks.image('A photo').click();
  const block = blocks.block('A photo');
  await expect(block).toHaveAttribute('data-selected', 'true');
  // Selecting the block opens nothing.
  await expect(blocks.settings()).toHaveCount(0);

  const handle = await blocks.resizeCorner().boundingBox();
  if (handle === null) throw new Error('The handle is not drawn');
  const frame = await blocks.selectedFrame().evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      width: Number.parseFloat(getComputedStyle(element).borderTopWidth),
      right: box.right,
      bottom: box.bottom,
    };
  });
  // A frame is drawn, or there is no corner for the handle to stand by.
  expect(frame.width).toBeGreaterThan(0);
  // Past the frame's end, and level with its bottom.
  expect(handle.x).toBeGreaterThanOrEqual(frame.right - 0.5);
  expect(handle.x - frame.right).toBeLessThanOrEqual(12);
  expect(Math.abs(handle.y + handle.height - frame.bottom)).toBeLessThanOrEqual(
    2,
  );
});

test('replaces the file of a placed image, keeping its settings', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A photo](asset:photo-asset?size=small&loop=false)\n\nBye.',
      { moreFiles: true },
    ),
    DRAWN_FILES,
  );
  const blocks = new AssetBlocks(architectPage);
  const settings = await blocks.openSettings(blocks.block('A photo'));

  // The file the block shows, with the way to choose another.
  const file = settings.getByRole('group', { name: 'Image', exact: true });
  await expect(file.getByText('photo.svg', { exact: true })).toBeVisible();
  await file
    .getByRole('button', { name: 'Change the image', exact: true })
    .click();
  const resourceBrowser = architectPage.getByRole('dialog', {
    name: 'Choose an image',
  });
  await expect(resourceBrowser).toBeVisible();
  // The browser is over the page, settings and all: its files are not
  // covered.
  await expect(
    resourceBrowser.getByRole('button', { name: 'photo.svg', exact: true }),
  ).toBeVisible();
  // Cancelled, they come back as they were, with the button that opened it.
  await resourceBrowser
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(resourceBrowser).toBeHidden();
  const change = file.getByRole('button', {
    name: 'Change the image',
    exact: true,
  });
  await expect(change).toBeFocused();
  await change.click();
  await expect(resourceBrowser).toBeVisible();
  await resourceBrowser
    .getByRole('button', { name: 'garden.svg', exact: true })
    .click();
  await expect(resourceBrowser).toBeHidden();
  // The block is drawn again for the other file, still selected, with the
  // keyboard in the text: Enter opens its settings again.
  await expect(blocks.block('A photo')).toHaveAttribute(
    'data-selected',
    'true',
  );
  await expect(new StageEditor(architectPage).richText()).toBeFocused();
  await architectPage.keyboard.press('Enter');
  await expect(settings).toBeVisible();

  // The block now shows the other file, under the same description; its other
  // settings are kept in the saved text below.
  await expect(file.getByText('garden.svg', { exact: true })).toBeVisible();
  await expect(settings.getByLabel('Description', { exact: true })).toHaveValue(
    'A photo',
  );

  await blocks.saveFromText('Bye.');
  const stage = await readStageJson(architectPage, 0, (saved) =>
    (pageText(saved) ?? '').includes('asset:garden-asset'),
  );
  expect(pageText(stage)).toBe(
    '# Welcome\n\n![A photo](asset:garden-asset?size=small&loop=false)\n\nBye.',
  );
});

test('marks a block that a selection of the text runs across, and outlines one selected by itself', async ({
  architectPage,
  openInformationPage,
}) => {
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A photo](asset:photo-asset?size=small)\n\nBye.',
    ),
    DRAWN_FILES,
  );
  const pageEditor = new StageEditor(architectPage).richText();
  const blocks = new AssetBlocks(architectPage);
  const block = blocks.block('A photo');
  await expect(pageEditor).toBeEditable();

  // Everything selected: the block is part of the selection, not selected on
  // its own, so it has no settings.
  await pageEditor.locator('p', { hasText: 'Bye.' }).click();
  await expect(block).not.toHaveAttribute('data-in-selected-text');
  await architectPage.keyboard.press('ControlOrMeta+a');
  await expect(block).toHaveAttribute('data-in-selected-text', 'true');
  await expect(block).not.toHaveAttribute('data-selected');
  await expect(blocks.settings()).toHaveCount(0);

  // A caret in the text selects nothing.
  await pageEditor.locator('p', { hasText: 'Bye.' }).click();
  await expect(block).not.toHaveAttribute('data-in-selected-text');

  // The block clicked is selected by itself: framed, and not marked.
  await blocks.image('A photo').click();
  await expect(block).toHaveAttribute('data-selected', 'true');
  await expect(block).not.toHaveAttribute('data-in-selected-text');
  await expect(blocks.selectedFrame()).toBeVisible();
});

test('opens a video’s settings under it, reaches the last of them in a short window, and deletes the video from its tab', async ({
  architectPage,
  openInformationPage,
}) => {
  // Shorter than an ordinary window, so that the whole of a video and its
  // settings cannot be seen at once.
  await architectPage.setViewportSize({ width: 1280, height: 560 });
  await openInformationPage(
    informationProtocol(
      '# Welcome\n\n![A clip](asset:clip-asset?size=medium)\n\nBye.',
      { moreFiles: true },
    ),
    DRAWN_FILES,
  );
  const blocks = new AssetBlocks(architectPage);
  const block = blocks.blocks();
  await expect(block).toHaveCount(1);
  const settings = await blocks.openSettings(block, 'Video');

  // The settings are in the text, under the video: none of them over it,
  // and so none over the bar of controls along its bottom.
  const video = await block.locator('video').boundingBox();
  const box = await settings.boundingBox();
  if (video === null || box === null) throw new Error('Nothing is drawn');
  expect(box.y).toBeGreaterThanOrEqual(video.y + video.height);
  // The last setting is below the window, and is scrolled into sight whole
  // as it is reached from the keyboard.
  const last = settings.getByRole('button', {
    name: 'Change the video',
    exact: true,
  });
  await last.focus();
  await expect(last).toBeInViewport({ ratio: 1 });

  // The video is deleted from its tab, not from its settings.
  await expect(
    settings.getByRole('button', { name: 'Delete video', exact: true }),
  ).toHaveCount(0);
  await blocks.deleteButton(block, 'Video').click();
  await expect(block).toHaveCount(0);
  await new StageEditor(architectPage).save();
  const stage = await readStageJson(
    architectPage,
    0,
    (saved) => !(pageText(saved) ?? '').includes('asset:'),
  );
  expect(pageText(stage)).toBe('# Welcome\n\nBye.');
});

// A video's settings open under it, clear of all of it (the bar of controls
// along its bottom too). Where their first row fits in the window, the page
// does not scroll, and the video stays where it was; where it does not, the
// page scrolls only as far as it takes to show that row whole.
for (const [height, fits] of [
  [1000, true],
  [560, false],
] as const) {
  test(`opens a video’s settings under it at 1280×${height}, scrolling the page ${fits ? 'not at all' : 'only to show their first row'}`, async ({
    architectPage,
    openInformationPage,
  }) => {
    await architectPage.setViewportSize({ width: 1280, height });
    const lines = (from: number) =>
      Array.from({ length: 20 }, (_, index) => `Line ${from + index}.`).join(
        '\n\n',
      );
    await openInformationPage(
      informationProtocol(
        `# Welcome\n\n${lines(1)}\n\n![A clip](asset:clip-asset?size=medium)\n\n${lines(21)}`,
        { moreFiles: true },
      ),
      DRAWN_FILES,
    );
    const blocks = new AssetBlocks(architectPage);
    const block = blocks.blocks();
    await expect(block).toHaveCount(1);
    const video = block.locator('video');

    // Selected first, then placed under the bar at the top of the window,
    // clear of it, and so low that its settings do not fit below it in the
    // lower window.
    await block.click();
    await expect(block).toHaveAttribute('data-selected', 'true');
    const topBar = await architectPage.evaluate(() => {
      const bar = document.querySelector(
        '[aria-label="Protocol bar"]',
      )?.firstElementChild;
      if (bar === undefined || bar === null) throw new Error('No top bar');
      return bar.getBoundingClientRect().bottom;
    });
    await placeBlockAt(block, topBar + 57);
    const before = await video.boundingBox();
    if (before === null) throw new Error('The video is not drawn');

    await blocks.settingsButton(block, 'Video').click();
    const settings = blocks.settings('Video');
    await expect(settings).toBeVisible();
    // The row of the control that has focus, once the page is still.
    const row = settings
      .locator('[data-block-shelf-rows] > *')
      .filter({ has: architectPage.locator(':focus') });
    await expect(row).toHaveCount(1);
    await expect(row).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const first = (await video.boundingBox())?.y;
        await architectPage.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(resolve)),
        );
        return first === (await video.boundingBox())?.y;
      })
      .toBe(true);

    const after = await video.boundingBox();
    const shelf = await settings.boundingBox();
    if (after === null || shelf === null) throw new Error('Nothing is drawn');
    expect(shelf.y).toBeGreaterThanOrEqual(after.y + after.height);
    if (fits) {
      expect(Math.abs(after.y - before.y)).toBeLessThan(1);
    } else {
      // Scrolled up, and no further than to put the row's bottom at the
      // bottom of what the page shows.
      expect(after.y).toBeLessThan(before.y - 1);
      const gap = await row.evaluate((element) => {
        let scroller: Element | null = element.parentElement;
        while (
          scroller !== null &&
          !/auto|scroll/.test(getComputedStyle(scroller).overflowY)
        ) {
          scroller = scroller.parentElement;
        }
        if (scroller === null) throw new Error('Nothing scrolls');
        const padding = Number.parseFloat(
          getComputedStyle(scroller).scrollPaddingBottom,
        );
        const shown =
          Math.min(scroller.getBoundingClientRect().bottom, innerHeight) -
          (Number.isNaN(padding) ? 0 : padding);
        return shown - element.getBoundingClientRect().bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(-1);
      expect(gap).toBeLessThanOrEqual(2);
    }
  });
}

// The bar at the top of the window stands over the page, and publishes how
// far into the page it reaches (`--architect-nav-bar-reach`). The toolbar of
// the text sticks at the end of that bar, and the tab of a tall image whose
// top is scrolled under the toolbar sticks 8px below the toolbar.
for (const [width, height] of [
  [1280, 560],
  [1440, 560],
] as const) {
  test(`keeps the toolbar at the end of the top bar, and a tall image’s tab 8px below the toolbar, at ${width}×${height}`, async ({
    architectPage,
    openInformationPage,
  }) => {
    await architectPage.setViewportSize({ width, height });
    const lines = (from: number) =>
      Array.from({ length: 20 }, (_, index) => `Line ${from + index}.`).join(
        '\n\n',
      );
    await openInformationPage(
      informationProtocol(
        `# Welcome\n\n${lines(1)}\n\n![A photo](asset:photo-asset?size=large)\n\n${lines(21)}`,
      ),
      DRAWN_FILES,
    );
    const blocks = new AssetBlocks(architectPage);
    const block = blocks.block('A photo');
    await blocks.image('A photo').click();
    await expect(block).toHaveAttribute('data-selected', 'true');
    // What the bar publishes is how far it really reaches into the page,
    // from the top of what the page scrolls in.
    const bars = await architectPage.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const bar = document.querySelector('[aria-label="Protocol bar"]');
      const topBar = bar?.firstElementChild?.getBoundingClientRect();
      const page = bar?.parentElement?.getBoundingClientRect();
      if (topBar === undefined || page === undefined) {
        throw new Error('The bar is not drawn');
      }
      return {
        topBar: topBar.bottom,
        topBarReach: topBar.bottom - page.top,
        publishedTopBarReach: Number.parseFloat(
          root.getPropertyValue('--architect-nav-bar-reach'),
        ),
      };
    });
    expect(bars.publishedTopBarReach).toBeCloseTo(bars.topBarReach, 0);

    // The top of the picture just below the bar, which is under the toolbar.
    await placeBlockAt(block, bars.topBar + 10);
    const toolbar = architectPage
      .locator('[data-rich-text-field]')
      .filter({ has: block })
      .locator(':scope > [role="toolbar"]');
    const edgesOf = async (element: Locator) => {
      const box = await element.boundingBox();
      if (box === null) throw new Error('Not drawn');
      return { top: box.y, bottom: box.y + box.height };
    };
    await expect
      .poll(async () => Math.round((await edgesOf(toolbar)).top - bars.topBar))
      .toBe(0);
    expect((await edgesOf(block)).top).toBeLessThan(
      (await edgesOf(toolbar)).bottom,
    );

    const tab = blocks.tab(block);
    await expect(tab).toBeVisible();
    await expect
      .poll(async () =>
        Math.round((await edgesOf(tab)).top - (await edgesOf(toolbar)).bottom),
      )
      .toBe(8);
  });
}

// A small image in a long page, at the top of the window (just under the
// app's bar) and in the middle of it: its settings open under it, and their
// first row is seen whole, with nothing inside them scrolled out of sight.
for (const [where, top] of [
  ['top', 110],
  ['middle', 404],
] as const) {
  test(`shows an image’s settings under it at 1440×1000 with the image at the ${where} of the window`, async ({
    architectPage,
    openInformationPage,
  }) => {
    await architectPage.setViewportSize({ width: 1440, height: 1000 });
    const lines = (from: number) =>
      Array.from({ length: 20 }, (_, index) => `Line ${from + index}.`).join(
        '\n\n',
      );
    await openInformationPage(
      informationProtocol(
        `# Welcome\n\n${lines(1)}\n\n![A photo](asset:photo-asset?size=small)\n\n${lines(21)}`,
        { moreFiles: true },
      ),
      DRAWN_FILES,
    );
    const blocks = new AssetBlocks(architectPage);
    await placeBlockAt(blocks.block('A photo'), top);
    const settings = await blocks.openSettings(blocks.block('A photo'));

    const picture = await blocks.image('A photo').boundingBox();
    const box = await settings.boundingBox();
    if (picture === null || box === null) throw new Error('Nothing is drawn');
    expect(box.y).toBeGreaterThanOrEqual(picture.y + picture.height);
    await expect(
      settings.getByLabel('Description', { exact: true }),
    ).toBeInViewport({ ratio: 1 });
    // Nothing inside them holds more than it shows.
    expect(
      await settings.evaluate((element) =>
        [element, ...element.querySelectorAll('*')].some(
          (at) =>
            at.scrollHeight > at.clientHeight + 1 &&
            /auto|scroll/.test(getComputedStyle(at).overflowY),
        ),
      ),
    ).toBe(false);
  });
}

test('shows the whole page however long it is, with nothing of it scrolled out of sight inside the field', async ({
  architectPage,
  openInformationPage,
}) => {
  const lines = Array.from({ length: 80 }, (_, index) => `Line ${index + 1}.`);
  await openInformationPage(
    informationProtocol(lines.join('\n\n')),
    PHOTO_FILE,
  );
  const field = new StageEditor(architectPage).richText();
  await expect(field.locator('p')).toHaveCount(80);

  // Taller than the window, so a limit on the field's height would bite.
  const viewport = architectPage.viewportSize();
  const box = await field.boundingBox();
  expect(box?.height).toBeGreaterThan(viewport?.height ?? Infinity);

  // Nothing from the text up to its section holds more than it shows: the
  // page as a whole scrolls, and no box within the field does.
  const holdingBack = await field.evaluate((element) => {
    const found: string[] = [];
    for (
      let at: Element | null = element;
      at !== null && at.tagName !== 'SECTION';
      at = at.parentElement
    ) {
      if (
        at.scrollHeight > at.clientHeight + 1 &&
        getComputedStyle(at).overflowY !== 'visible'
      ) {
        found.push(`${at.tagName.toLowerCase()}.${at.className}`);
      }
    }
    return found;
  });
  expect(holdingBack).toEqual([]);
});
