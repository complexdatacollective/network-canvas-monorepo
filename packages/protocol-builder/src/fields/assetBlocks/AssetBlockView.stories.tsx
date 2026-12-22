import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useState } from 'react';
import {
  expect,
  fireEvent,
  fn,
  spyOn,
  userEvent,
  waitFor,
  within,
} from 'storybook/test';

import { assetBlockMediaVariants } from '@codaco/fresco-ui/assetBlockLayout';
import { AssetBlockResizeHandle } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { assetBlockAttributes } from '@codaco/fresco-ui/testing/assetBlock';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import { ASSET_BLOCK_SIZES, type AssetBlockSize } from '@codaco/shared-consts';

import {
  IMAGE_RESOURCE,
  PROTOCOL_RESOURCES,
  type StoryResource,
} from '../../resources/components/storyFixtures.ts';
import { PageContentStoryHost } from '../../testing/PageContentStoryHost.tsx';
import { messages } from './assetBlockMessages.ts';
import { createAssetBlockView } from './AssetBlockView.tsx';
import {
  PLAYER_CLICK_HEIGHT,
  PLAYER_START_BUTTON_SIZE,
  PLAYER_TOP_CONTROLS,
} from './videoClicks.ts';

// What a block's view draws, from stand-ins for where its files come from.
// Drawn on its own, outside an editor, a block has no tab: its tab and its
// shelf belong to the editor, and the stories that are about them draw a
// whole page (`PageHost`).
const View = createAssetBlockView({
  useAsset: (assetId) =>
    assetId === 'missing' ? undefined : { kind: 'image', name: 'harbour.png' },
  Preview: ({ name }) => (
    <div className="bg-surface-1 h-24 rounded p-2">{name}</div>
  ),
});

const meta = {
  title: 'Protocol Builder/Fields/Asset blocks',
  component: View,
  args: {
    attributes: assetBlockAttributes({ size: 'small' }),
    selected: true,
    editable: true,
    active: true,
    update: fn(),
    resizeHandle: null,
    resizing: undefined,
    remove: fn(),
    returnToText: fn(),
    selectKeepingFocus: fn(),
  },
} satisfies Meta<typeof View>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A block naming a file the protocol no longer contains says so. */
export const MissingFile: Story = {
  args: { attributes: { ...meta.args.attributes, assetId: 'missing' } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(messages.unusable.defaultMessage),
    ).toBeVisible();
  },
};

// A square picture that is drawn, so that it has a corner: held to a size, it
// is narrower than its box, and sits against one side of it.
const SQUARE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#6ecae8"/></svg>',
)}`;

const DrawnView = createAssetBlockView({
  useAsset: () => ({ kind: 'image', name: 'square.svg' }),
  Preview: ({ name, className }) => (
    <img src={SQUARE} alt={name} className={className} />
  ),
});

/**
 * A picture drawn as its block's node view draws it in an editor: inside an
 * element marked as the block, and, while it is selected and can be changed,
 * with the editor's resize handle, which says what a drag would do and hands
 * the size it is let go at to `update`.
 */
function DrawnBlock(args: ComponentProps<typeof DrawnView>) {
  const [resizing, setResizing] = useState<
    Readonly<{ size: AssetBlockSize | null }> | undefined
  >(undefined);
  const resizable = args.selected && args.editable;
  return (
    <div data-asset-block="" className="relative">
      <DrawnView
        {...args}
        resizing={resizable ? resizing : undefined}
        resizeHandle={
          resizable ? (
            <AssetBlockResizeHandle
              size={args.attributes.size}
              onPreview={setResizing}
              onResize={(size) => args.update({ size })}
              onLeave={args.returnToText}
            />
          ) : null
        }
      />
    </div>
  );
}

/**
 * Drags the resize handle by `by` from its middle and lets it go, with
 * pointer events. The browser gives pointer capture only to a real pointer,
 * so capturing it is stood in for while it is dragged.
 */
const dragHandle = async (
  handle: HTMLElement,
  by: Readonly<{ x: number; y: number }>,
  { release = true }: Readonly<{ release?: boolean }> = {},
) => {
  const { left, top, width, height } = handle.getBoundingClientRect();
  const middle = { clientX: left + width / 2, clientY: top + height / 2 };
  const to = { clientX: middle.clientX + by.x, clientY: middle.clientY + by.y };
  const pointer = { pointerId: 1, pointerType: 'mouse', button: 0 };
  const setCapture = spyOn(
    window.HTMLElement.prototype,
    'setPointerCapture',
  ).mockImplementation(() => {});
  try {
    await fireEvent.pointerDown(handle, { ...pointer, buttons: 1, ...middle });
    await fireEvent.pointerMove(handle, { ...pointer, buttons: 1, ...to });
    if (release) await fireEvent.pointerUp(handle, { ...pointer, ...to });
  } finally {
    setCapture.mockRestore();
  }
};

/**
 * Where the handle that resizes the picture in `scope` is wanted: beside the
 * bottom corner of the picture at the end of the line (the right in text
 * that reads left to right, the left in text that reads right to left), 6
 * pixels past the picture's end and level with its bottom, 4 pixels below
 * it, so that it never covers the picture or the frame round it. The
 * picture is where the view says the frame goes (`data-block-box`), however
 * much narrower than its line it is.
 */
const expectHandleBesideTheCorner = async (scope: Element) => {
  const handle = await waitFor(() => {
    const found = scope.querySelector('[data-asset-block-resize]');
    if (found === null) throw new Error('No handle yet');
    return found.getBoundingClientRect();
  });
  const framed = scope.querySelector('[data-block-box]');
  if (framed === null) throw new Error('No picture');
  const box = framed.getBoundingClientRect();
  const past =
    getComputedStyle(framed).direction === 'rtl'
      ? box.left - handle.right
      : handle.left - box.right;
  await expect(Math.abs(past - 6)).toBeLessThanOrEqual(1);
  await expect(Math.abs(handle.bottom - (box.bottom + 4))).toBeLessThanOrEqual(
    1,
  );
};

const handleIsBesideTheCorner: Story['play'] = async ({ canvasElement }) => {
  await expectHandleBesideTheCorner(canvasElement);
};

// These stories are each about one direction of text, which they set
// themselves, so there is no other direction to draw them in and compare.
const ONE_DIRECTION = ['!mirror'];

const drawnIn = (direction: 'ltr' | 'rtl'): Story['render'] =>
  function Drawn(args) {
    return (
      <div dir={direction} className="w-[600px] pt-12">
        <DrawnBlock {...args} />
      </div>
    );
  };

/**
 * Text that reads right to left: the picture is centred, and the handle is
 * beside its bottom left corner, where the lines end.
 */
export const HandleOfAPictureInRightToLeftText: Story = {
  render: drawnIn('rtl'),
  tags: ONE_DIRECTION,
  play: handleIsBesideTheCorner,
};

const SIZE_CHOICES = [null, ...ASSET_BLOCK_SIZES] as const;

/**
 * A picture at each size, each selected: its handle is beside the corner of
 * the picture every time.
 */
export const HandleAtEverySize: Story = {
  args: { active: false },
  tags: ONE_DIRECTION,
  render: function EverySize(args) {
    return (
      <div dir="ltr" className="flex w-[600px] flex-col gap-10">
        {SIZE_CHOICES.map((size) => (
          <div key={size ?? 'full'} data-testid={`block-${size ?? 'full'}`}>
            <DrawnBlock {...args} attributes={{ ...args.attributes, size }} />
          </div>
        ))}
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const blocks = within(canvasElement).getAllByTestId(/^block-/);
    await expect(blocks).toHaveLength(4);
    for (const block of blocks) await expectHandleBesideTheCorner(block);
  },
};

/**
 * While the handle is dragged, the size it would take is named on the
 * picture, in the interface's language and direction, though the text
 * around it is in another.
 */
export const SizeNamedInTheInterfaceLanguage: Story = {
  globals: { appLocale: 'ar' },
  // The text's direction is fixed by its language, whichever way the
  // interface reads, so there is no other direction to draw it in.
  tags: ONE_DIRECTION,
  render: function Drawn(args) {
    return (
      <div lang="en-US" dir="ltr" className="w-[600px] pt-12">
        <DrawnBlock {...args} />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const languageOf = (element: Element) => ({
      lang: element.closest('[lang]')?.getAttribute('lang'),
      dir: element.closest('[dir]')?.getAttribute('dir'),
    });
    const corner = await waitFor(() => {
      const found = canvasElement.querySelector('[data-asset-block-resize]');
      if (!(found instanceof HTMLElement)) throw new Error('No corner yet');
      return found;
    });
    await dragHandle(corner, { x: 0, y: -20 }, { release: false });
    const sizeName = await waitFor(() => {
      const found = corner.nextElementSibling;
      if (found === null) throw new Error('No size named yet');
      return found;
    });
    await expect(languageOf(sizeName)).toEqual({ lang: 'ar', dir: 'rtl' });
    await expect(getComputedStyle(sizeName).fontFamily).toMatch(/Readex Pro/);
    corner.dispatchEvent(
      new PointerEvent('lostpointercapture', { pointerId: 1, bubbles: true }),
    );
  },
};

const SQUARE_RESOURCE: StoryResource = Object.freeze({
  kind: 'image',
  id: 'image-2',
  name: 'Square sketch',
  source: 'square.svg',
  contentType: 'image/svg+xml',
  bytes:
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="#6ecae8"/></svg>',
});

/**
 * Whether `media` is drawn: a picture once it has loaded, which until then
 * has no height, so its block has none either; a player once it has a box.
 */
const isDrawn = (media: Element): boolean =>
  media instanceof HTMLImageElement
    ? media.complete && media.naturalWidth > 0
    : media.getBoundingClientRect().height > 0;

/**
 * A page being written in a stage editor, its text containing the block that
 * `block` spells, over a host that also contains the square picture to
 * replace a file with.
 */
function PageHost({ block }: Readonly<{ block: string }>) {
  return (
    <PageContentStoryHost
      resources={[...PROTOCOL_RESOURCES, SQUARE_RESOURCE]}
      content={`Welcome to the study.\n\n${block}\n\nPlease read on.`}
    />
  );
}

/** The block in the page, once its file is drawn. */
const drawnBlock = (canvasElement: HTMLElement) =>
  waitFor(() => {
    const found =
      canvasElement.querySelector<HTMLElement>('[data-asset-block]');
    const media = found?.querySelector('img, video, audio');
    if (found === null || media === null || media === undefined) {
      throw new Error('No file in the block yet');
    }
    if (!isDrawn(media)) throw new Error('The file is not drawn yet');
    return { block: found, media };
  });

/**
 * Selects the block in the page with a click on its file, opens its shelf
 * from the settings button in its tab, and waits for the shelf. Clicked once
 * its file is drawn: the preview arrives after the block, and a click where
 * an empty block is lands in the text around it.
 */
const selectBlock = async (canvasElement: HTMLElement, name: string) => {
  const { block, media } = await drawnBlock(canvasElement);
  // Clicked where it is drawn, as a pointer clicks: the text finds what was
  // clicked from where the click was.
  const { left, top, width, height } = media.getBoundingClientRect();
  await userEvent.pointer({
    keys: '[MouseLeft]',
    target: media,
    coords: { clientX: left + width / 2, clientY: top + height / 2 },
  });
  await waitFor(() => expect(block).toHaveAttribute('data-selected'));
  // Selecting the block opens nothing.
  await expect(within(block).queryByRole('group', { name })).toBeNull();
  await userEvent.click(await within(block).findByRole('button', { name }));
  const settings = await within(block).findByRole('group', { name });
  return { block, settings: within(settings), shelf: settings };
};

/** Resolves once `element` has been drawn in the same place for two frames. */
const settledIn = async (element: Element) => {
  const frame = () =>
    new Promise<DOMRect>((resolve) => {
      requestAnimationFrame(() => resolve(element.getBoundingClientRect()));
    });
  let last = await frame();
  for (;;) {
    const next = await frame();
    if (
      next.top === last.top &&
      next.bottom === last.bottom &&
      next.left === last.left &&
      next.right === last.right
    ) {
      return next;
    }
    last = next;
  }
};

/** Whether two boxes share any of the window. */
const overlap = (one: DOMRect, other: DOMRect): boolean =>
  one.left < other.right &&
  other.left < one.right &&
  one.top < other.bottom &&
  other.top < one.bottom;

// The page is a whole editor rather than a layout in the reading direction:
// the other stories mirror the block itself.
const WHOLE_EDITOR = ['!mirror'];

/**
 * A selected picture in a page being written: its tab, in the gutter at the
 * end of its line, has the settings button and, after it, the button that
 * deletes the picture. The settings open only from the button, in the
 * picture's shelf, under the picture: each a labelled field, with focus at
 * the first. Neither the tab nor the shelf covers any of the picture.
 */
export const SelectedImage: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageHost
      block={`![The neighbourhood](asset:${IMAGE_RESOURCE.id}?size=small)`}
    />
  ),
  play: async ({ canvasElement }) => {
    const { block, settings, shelf } = await selectBlock(
      canvasElement,
      'Image settings',
    );
    const tab = block.querySelector('[data-block-tab]');
    if (tab === null) throw new Error('No tab');
    await expect(
      [...tab.querySelectorAll('button')].map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual(['Image settings', 'Delete image']);
    await expect(
      within(block).getByRole('button', { name: 'Image settings' }),
    ).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() =>
      expect(
        settings.getByRole('textbox', { name: 'Description' }),
      ).toHaveFocus(),
    );
    await expect(
      settings.getByText(
        'This is read aloud to participants who use screen reader technology. Leave it blank if the image is decorative.',
      ),
    ).toBeVisible();
    // Its size is set by dragging the handle beside its corner, not with a
    // control of their own.
    await expect(
      settings.queryByRole('group', { name: 'Display size' }),
    ).toBeNull();
    await expect(
      settings.queryByRole('button', { name: 'Delete image' }),
    ).toBeNull();
    const picture = block.querySelector('[data-block-box]');
    if (picture === null) throw new Error('No picture');
    const drawn = await settledIn(shelf);
    const pictureBox = picture.getBoundingClientRect();
    await expect(drawn.top).toBeGreaterThanOrEqual(pictureBox.bottom);
    await expect(overlap(drawn, pictureBox)).toBe(false);
    await expect(overlap(tab.getBoundingClientRect(), pictureBox)).toBe(false);
  },
};

/**
 * The settings reached from the keyboard: Tab from the selected block
 * reaches its settings button, and Enter presses it, as Enter on the block
 * does; focus goes to the first setting. Escape closes the shelf and gives
 * focus back to the button, where Enter opens it again. Enter on the block
 * changes nothing in the text.
 */
export const SettingsFromTheKeyboard: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageHost
      block={`![The neighbourhood](asset:${IMAGE_RESOURCE.id}?size=small)`}
    />
  ),
  play: async ({ canvasElement }) => {
    const { block, media } = await drawnBlock(canvasElement);
    const text = within(canvasElement).getByRole('textbox', {
      name: /^Create or edit content/,
    });
    // Selected with a click on the picture, which leaves focus in the text.
    const { left, top, width, height } = media.getBoundingClientRect();
    await userEvent.pointer({
      keys: '[MouseLeft]',
      target: media,
      coords: { clientX: left + width / 2, clientY: top + height / 2 },
    });
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));
    await waitFor(() => expect(text).toHaveFocus());
    await expect(block.querySelector('[data-block-shelf]')).toBeNull();
    // What the text is made of: a paragraph, the block, a paragraph.
    const parts = () => [...text.children].map((part) => part.tagName);
    const before = parts();

    await userEvent.keyboard('{Enter}');
    const settings = within(
      await within(block).findByRole('group', { name: 'Image settings' }),
    );
    const first = settings.getByRole('textbox', { name: 'Description' });
    await waitFor(() => expect(first).toHaveFocus());

    const button = within(block).getByRole('button', {
      name: 'Image settings',
    });
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(block.querySelector('[data-block-shelf]')).toBeNull(),
    );
    await waitFor(() => expect(button).toHaveFocus());
    await expect(button).toHaveAttribute('aria-expanded', 'false');

    // The button that deletes the block comes after the settings button,
    // in the order of Tab.
    await userEvent.tab();
    await expect(
      within(block).getByRole('button', { name: 'Delete image' }),
    ).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect(button).toHaveFocus();

    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(
        within(
          within(block).getByRole('group', { name: 'Image settings' }),
        ).getByRole('textbox', { name: 'Description' }),
      ).toHaveFocus(),
    );
    // Enter went to the settings: the page still has its block, and no new
    // paragraph took its place.
    await expect(canvasElement.querySelector('[data-asset-block]')).not.toBe(
      null,
    );
    await expect(parts()).toEqual(before);
  },
};

/**
 * A video's settings: its playback, as well as how it shows, in its shelf
 * under the video, which covers none of the video and so none of the
 * controls that a browser draws over it.
 */
export const VideoSettings: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageHost block="![A walkthrough](asset:video-1?size=medium&autoplay=false)" />
  ),
  play: async ({ canvasElement }) => {
    const { block, settings, shelf } = await selectBlock(
      canvasElement,
      'Video settings',
    );
    const video = block.querySelector('video');
    if (video === null) throw new Error('No video');
    const drawn = await settledIn(shelf);
    await expect(overlap(drawn, video.getBoundingClientRect())).toBe(false);
    await expect(
      settings.getByRole('switch', { name: 'Start playing automatically' }),
    ).not.toBeChecked();
    await expect(
      settings.getByRole('switch', { name: 'Repeat when it ends' }),
    ).toBeChecked();
    await expect(
      settings.getByRole('group', { name: 'Video' }),
    ).toBeInTheDocument();
    await expect(
      within(block).getByRole('button', { name: 'Delete video' }),
    ).toBeInTheDocument();

    // Every setting is as far from the next as a field is, the switches
    // too, whether they stand side by side or one above the other.
    const rows = shelf.querySelector('[data-block-shelf-rows]');
    if (rows === null) throw new Error('No rows');
    const autoplay = settings.getByRole('switch', {
      name: 'Start playing automatically',
    });
    const switches = [...rows.children].find((row) => row.contains(autoplay));
    const fieldOf = (control: Element): DOMRect => {
      let at: Element | null = control;
      while (at !== null && at.parentElement !== rows) {
        if (at.parentElement === switches && switches !== rows) break;
        at = at.parentElement;
      }
      if (at === null) throw new Error('Not a setting');
      return at.getBoundingClientRect();
    };
    const description = fieldOf(
      settings.getByRole('textbox', { name: /Description/ }),
    );
    const first = fieldOf(autoplay);
    const second = fieldOf(
      settings.getByRole('switch', { name: 'Repeat when it ends' }),
    );
    const file = fieldOf(settings.getByRole('group', { name: 'Video' }));
    const spacing = first.top - description.bottom;
    await expect(spacing).toBeGreaterThan(0);
    await expect(
      Math.abs(file.top - Math.max(first.bottom, second.bottom) - spacing),
    ).toBeLessThanOrEqual(1);
    if (second.top > first.top) {
      await expect(
        Math.abs(second.top - first.bottom - spacing),
      ).toBeLessThanOrEqual(1);
    }
  },
};

const LONG_PARAGRAPH =
  'The answers stay with the study, and nobody outside it sees them. Take as long as you need over each one, and ask the interviewer if anything is unclear.';

/** `count` paragraphs of the page's text, numbered from `from`. */
const paragraphs = (from: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) => `Paragraph ${from + index}. ${LONG_PARAGRAPH}`,
  ).join('\n\n');

/** The nearest element round `element` that scrolls, or the page's own. */
const scrollerOf = (element: Element): Element => {
  for (
    let current = element.parentElement;
    current !== null;
    current = current.parentElement
  ) {
    const { overflowY } = getComputedStyle(current);
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      current.scrollHeight > current.clientHeight
    ) {
      return current;
    }
  }
  return document.scrollingElement ?? document.documentElement;
};

/** Selects the video by a click on its picture. */
const selectVideo = async (block: HTMLElement, video: Element) => {
  const { left, top, width, height } = video.getBoundingClientRect();
  await userEvent.pointer({
    keys: '[MouseLeft]',
    target: video,
    coords: { clientX: left + width / 2, clientY: top + height / 4 },
  });
  await waitFor(() => expect(block).toHaveAttribute('data-selected'));
};

/** Opens the selected video's settings from its tab. */
const openVideoSettings = async (block: HTMLElement) => {
  await userEvent.click(
    await within(block).findByRole('button', { name: 'Video settings' }),
  );
  const shelf = await within(block).findByRole('group', {
    name: 'Video settings',
  });
  await settledIn(shelf);
  return shelf;
};

/**
 * A video in a long page, with room below it, has its settings opened: the
 * page does not scroll, and the video stays where it was, with its settings
 * under it. Near the bottom of the page, the page scrolls only as far as
 * the bottom of the first row of the settings, the description, which has
 * focus: far enough to show it whole, and not as far as the next setting.
 */
export const VideoSettingsOpenInPlace: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageContentStoryHost
      resources={[...PROTOCOL_RESOURCES, SQUARE_RESOURCE]}
      content={`${paragraphs(1, 8)}\n\n![A walkthrough](asset:video-1?size=small&autoplay=false)\n\n${paragraphs(9, 20)}`}
    />
  ),
  play: async ({ canvasElement }) => {
    const { block, media } = await drawnBlock(canvasElement);
    const scroller = scrollerOf(block);
    await selectVideo(block, media);
    // The selected video just below the bars over the top of the page, where its
    // settings have room below it.
    const covered =
      Number.parseFloat(
        getComputedStyle(block).getPropertyValue('--rich-text-covered-top'),
      ) || 0;
    scroller.scrollBy({
      top: media.getBoundingClientRect().top - covered - 24,
      behavior: 'instant',
    });
    const before = await settledIn(media);
    const scrolledBefore = scroller.scrollTop;
    // The page could scroll further down: a scroll would show.
    await expect(
      scroller.scrollHeight - scroller.clientHeight - scrolledBefore,
    ).toBeGreaterThan(200);
    const shelf = await openVideoSettings(block);
    await expect(scroller.scrollTop).toBe(scrolledBefore);
    const after = media.getBoundingClientRect();
    await expect(after.top, 'video top').toBe(before.top);
    await expect(after.left).toBe(before.left);
    await expect(shelf.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      after.bottom,
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(shelf.isConnected).toBe(false));

    // The video's bottom at the bottom of the window, with focus back on
    // its settings button.
    const view = scroller === document.scrollingElement;
    const bottomOfView = view
      ? window.innerHeight
      : scroller.getBoundingClientRect().bottom;
    scroller.scrollBy({
      top: media.getBoundingClientRect().bottom - bottomOfView,
      behavior: 'instant',
    });
    const placed = await settledIn(media);
    const scrolled = scroller.scrollTop;
    const near = await openVideoSettings(block);
    const firstRow = near.querySelector('[data-block-shelf-rows] > *');
    if (firstRow === null) throw new Error('No row');
    // The page scrolls smoothly, and can start to a few frames after the
    // settings have opened: until it has, they stand still under the view.
    await waitFor(() =>
      expect(firstRow.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        bottomOfView + 1,
      ),
    );
    await settledIn(firstRow);
    await expect(firstRow).toContainElement(
      within(near).getByRole('textbox', { name: 'Description' }),
    );
    const rowBelow =
      firstRow.getBoundingClientRect().bottom -
      media.getBoundingClientRect().bottom;
    const nextBelow =
      within(near)
        .getByRole('switch', { name: 'Start playing automatically' })
        .getBoundingClientRect().top - media.getBoundingClientRect().bottom;
    await expect(scroller.scrollTop - scrolled).toBeGreaterThan(0);
    await expect(scroller.scrollTop - scrolled).toBeLessThanOrEqual(
      rowBelow + 1,
    );
    await expect(scroller.scrollTop - scrolled).toBeLessThan(nextBelow);
    // Shown whole: its bottom is at the bottom of the view, not under it.
    await expect(firstRow.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      bottomOfView + 1,
    );
    await expect(placed.left).toBe(media.getBoundingClientRect().left);
  },
};

/**
 * A picture's file replaced from its settings: the resource browser opens
 * over the page, and once a file is chosen the block draws it, is still
 * selected, and keeps its description, size and place. The settings close
 * with the view drawn for the first file, and open again from the block.
 */
export const ReplacingThePicture: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageHost
      block={`![The neighbourhood](asset:${IMAGE_RESOURCE.id}?size=small)`}
    />
  ),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const { block, settings } = await selectBlock(
      canvasElement,
      'Image settings',
    );
    const file = settings.getByRole('group', { name: 'Image' });
    // How tall its size holds the first picture to.
    const heldTo = block.querySelector('img')?.getBoundingClientRect().height;
    if (heldTo === undefined) throw new Error('No picture');
    await expect(within(file).getByText('Neighbourhood photo')).toBeVisible();

    // Closed with nothing chosen, the browser leaves the block as it was.
    await userEvent.click(
      within(file).getByRole('button', { name: 'Change the image' }),
    );
    await body.findByRole('dialog', { name: 'Choose an image' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        body.queryByRole('dialog', { name: 'Choose an image' }),
      ).toBeNull(),
    );
    await expect(block).toHaveAttribute('data-selected');
    const settingsAfterEscape = await within(block).findByRole('group', {
      name: 'Image settings',
    });
    await expect(
      within(settingsAfterEscape).getByText('Neighbourhood photo'),
    ).toBeVisible();

    await userEvent.click(
      within(settingsAfterEscape).getByRole('button', {
        name: 'Change the image',
      }),
    );
    const browser = await body.findByRole('dialog', {
      name: 'Choose an image',
    });
    await userEvent.click(
      await within(browser).findByRole('button', { name: /Square sketch/ }),
    );

    // The new file, drawn: square, where the first was wide.
    await waitFor(() => {
      const image = block.querySelector('img');
      expect(image?.naturalWidth).toBeGreaterThan(0);
      expect(image?.naturalWidth).toBe(image?.naturalHeight);
    });
    // Still the selection, with the caret on it. The view is made again for
    // the new file, and its settings with it: Enter on the block opens them.
    await expect(block).toHaveAttribute('data-selected');
    await waitFor(() =>
      expect(
        within(canvasElement).getByRole('textbox', {
          name: /^Create or edit content/,
        }),
      ).toHaveFocus(),
    );
    await within(block).findByRole('button', { name: 'Image settings' });
    await userEvent.keyboard('{Enter}');
    const again = within(
      await within(block).findByRole('group', { name: 'Image settings' }),
    );
    await expect(
      within(again.getByRole('group', { name: 'Image' })).getByText(
        'Square sketch',
      ),
    ).toBeVisible();
    // Its handle is beside the corner of the frame round it, small as it is.
    await expectHandleBesideTheCorner(canvasElement);
    // Its other settings are kept.
    await expect(
      again.getByRole('textbox', { name: 'Description' }),
    ).toHaveValue('The neighbourhood');
    // So is its size, which holds the new picture to the same height, in
    // the middle of the line.
    const picture = block.querySelector('img');
    if (picture === null) throw new Error('No picture');
    await expect(picture.getBoundingClientRect().height).toBeCloseTo(heldTo, 0);
    await expect(getComputedStyle(picture).objectPosition).toBe('50% 50%');
    // And nothing else was chosen as the browser closed.
    await waitFor(() =>
      expect(
        body.queryByRole('dialog', { name: 'Choose an image' }),
      ).toBeNull(),
    );
  },
};

/**
 * How wide a square picture is drawn at `size` in `block`, as the interview
 * draws it: an image given the classes that the interview gives it
 * (`assetBlockMediaVariants`), in a line as wide as the block's.
 */
const widthInTheInterview = async (
  block: HTMLElement,
  size: AssetBlockSize | null,
): Promise<number> => {
  const line = document.createElement('div');
  line.style.width = `${block.getBoundingClientRect().width}px`;
  const image = document.createElement('img');
  image.src = `data:image/svg+xml,${encodeURIComponent(SQUARE_RESOURCE.bytes ?? '')}`;
  image.className = assetBlockMediaVariants({ size: size ?? undefined });
  line.append(image);
  document.body.append(line);
  try {
    await waitFor(() => expect(isDrawn(image)).toBe(true));
    const { width, height } = image.getBoundingClientRect();
    // A square drawn whole inside the image's box.
    return Math.min(width, height);
  } finally {
    line.remove();
  }
};

/** How wide the picture in `block` is drawn, by the frame drawn round it. */
const drawnWidth = (block: HTMLElement): number => {
  const box = block.querySelector('[data-block-box]');
  if (box === null) throw new Error('No picture drawn');
  return box.getBoundingClientRect().width;
};

const sizeOf = (image: Element): AssetBlockSize | null =>
  ASSET_BLOCK_SIZES.find((size) =>
    image.classList.contains(
      { small: 'max-h-48', medium: 'max-h-96', large: 'max-h-[60vh]' }[size],
    ),
  ) ?? null;

/**
 * A picture resized with its handle, in the editor. While the handle is
 * dragged the picture grows and shrinks with the pointer and the size it
 * would take is named; let go, it takes the nearest size, drawn as wide as
 * the interview draws that size, and one undo takes it back. From the
 * keyboard, Tab reaches the handle after the settings and delete buttons,
 * and the arrow keys move it a size at a time.
 */
export const ResizedByDragging: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageHost block={`![A square](asset:${SQUARE_RESOURCE.id}?size=large)`} />
  ),
  play: async ({ canvasElement }) => {
    const block = await waitFor(() => {
      const found =
        canvasElement.querySelector<HTMLElement>('[data-asset-block]');
      const image = found?.querySelector('img');
      if (found === null || image === null || image === undefined) {
        throw new Error('No picture yet');
      }
      if (!isDrawn(image)) throw new Error('The picture is not drawn yet');
      return found;
    });
    const image = block.querySelector('img');
    if (image === null) throw new Error('No picture');
    await userEvent.click(image);
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));
    const handle = await within(block).findByRole('slider', {
      name: 'Display size',
    });
    await expect(handle).toHaveAttribute('aria-valuetext', 'Large');
    await waitFor(async () =>
      expect(
        Math.abs(
          drawnWidth(block) - (await widthInTheInterview(block, 'large')),
        ),
      ).toBeLessThanOrEqual(1),
    );
    const large = drawnWidth(block);

    // Dragged up a little: the picture follows the pointer, a square 60
    // pixels shorter and narrower, between the sizes.
    await dragHandle(handle, { x: 0, y: -60 }, { release: false });
    await waitFor(() =>
      expect(Math.abs(drawnWidth(block) - (large - 60))).toBeLessThanOrEqual(1),
    );
    const named = handle.nextElementSibling;
    await expect(named?.textContent).toMatch(/^(Small|Medium|Large)$/);
    handle.dispatchEvent(
      new PointerEvent('lostpointercapture', { pointerId: 1, bubbles: true }),
    );
    // Let go of without a release, nothing changes.
    await waitFor(() => expect(drawnWidth(block)).toBeCloseTo(large, 0));
    await expect(sizeOf(image)).toBe('large');

    // Dragged to the width that the interview draws Small at, and let go.
    const small = await widthInTheInterview(block, 'small');
    await dragHandle(handle, { x: 0, y: -(large - small) });
    await waitFor(() => expect(sizeOf(image)).toBe('small'));
    await expect(handle).toHaveAttribute('aria-valuetext', 'Small');
    await expect(handle.nextElementSibling).toBeNull();
    await waitFor(() =>
      expect(Math.abs(drawnWidth(block) - small)).toBeLessThanOrEqual(1),
    );

    // One undo, in the text, takes it back.
    const text = within(canvasElement).getByRole('textbox', {
      name: /^Create or edit content/,
    });
    await expect(text).toHaveFocus();
    await userEvent.keyboard(withMod('z'));
    await waitFor(() => expect(sizeOf(image)).toBe('large'));

    // From the keyboard: Tab reaches the settings button, the delete
    // button, then the handle.
    await userEvent.tab();
    await expect(
      within(block).getByRole('button', { name: 'Image settings' }),
    ).toHaveFocus();
    await userEvent.tab();
    await expect(
      within(block).getByRole('button', { name: 'Delete image' }),
    ).toHaveFocus();
    await userEvent.tab();
    await expect(handle).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(sizeOf(image)).toBe('medium'));
    await expect(handle).toHaveAttribute('aria-valuetext', 'Medium');
    await expect(handle).toHaveFocus();
    await waitFor(async () =>
      expect(
        Math.abs(
          drawnWidth(block) - (await widthInTheInterview(block, 'medium')),
        ),
      ).toBeLessThanOrEqual(1),
    );
  },
};

/** A pointer event at (`x`, `y`) of the window, as a mouse sends it. */
const pointerAt = (
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  on: EventTarget,
  x: number,
  y: number,
) =>
  on.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
    }),
  );

const middleOf = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
};

/**
 * A small picture, selected, in the middle of its line. Its drag handle
 * stands in the gutter at the start of the line, 40 pixels before it, where
 * every block's handle does, and not beside the picture; its tab stands in
 * the gutter at the end of the line, level with the top of the frame round
 * the picture.
 * While its resize corner is dragged, the pointer stays over the picture,
 * wherever it goes.
 * Dragged by the handle, the copy that follows the pointer is the picture
 * itself, cut to it, without the corner that resizes it.
 */
export const MovedByItsHandle: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageHost
      block={`![The neighbourhood](asset:${IMAGE_RESOURCE.id}?size=small)`}
    />
  ),
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument;
    const { block, image } = await waitFor(() => {
      const found =
        canvasElement.querySelector<HTMLElement>('[data-asset-block]');
      const media = found?.querySelector('img');
      if (found === null || media === null || media === undefined) {
        throw new Error('No picture yet');
      }
      if (!isDrawn(media)) throw new Error('The picture is not drawn yet');
      return { block: found, image: media };
    });
    await userEvent.click(image);
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));
    const host = block.closest('[data-block-frames-host]');
    if (host === null) throw new Error('No frames');
    const box = await waitFor(() => {
      const found = block.querySelector('[data-block-boxed]');
      if (found === null) throw new Error('No picture drawn');
      return found;
    });
    const picture = box.getBoundingClientRect();
    const line = block.getBoundingClientRect();
    // Small, so much narrower than its line.
    await expect(picture.width).toBeLessThan(line.width - 100);

    const over = middleOf(box);
    pointerAt('pointermove', image, over.x, over.y);
    const grip = await waitFor(() => {
      const found = host.querySelector<HTMLElement>('[data-block-handle]');
      if (found === null) throw new Error('No handle');
      return found;
    });
    await expect(
      Math.round(line.left - grip.getBoundingClientRect().left),
    ).toBe(40);
    const handleTop = grip.getBoundingClientRect().top;

    const tab = block.querySelector('[data-block-tab]');
    if (tab === null) throw new Error('No tab');
    const tabBox = tab.getBoundingClientRect();
    // Past the end of the line, clear of the picture, level with the top of
    // the frame round the picture, 4 pixels above it.
    await expect(tabBox.left).toBeGreaterThanOrEqual(line.right);
    await expect(Math.abs(tabBox.top - (picture.top - 4))).toBeLessThanOrEqual(
      1,
    );

    // The resize corner dragged down, below the picture, over the text
    // after it: the handle stays beside the picture.
    const corner = within(block).getByRole('slider', { name: 'Display size' });
    await dragHandle(corner, { x: 0, y: 160 }, { release: false });
    await expect(grip.isConnected).toBe(true);
    await expect(grip.getBoundingClientRect().top).toBe(handleTop);
    corner.dispatchEvent(
      new PointerEvent('lostpointercapture', { pointerId: 1, bubbles: true }),
    );
    await expect(block).toHaveAttribute('data-selected');

    // Picked up by the handle.
    pointerAt('pointermove', image, over.x, over.y);
    const held = await waitFor(() => {
      const found = host.querySelector('[data-block-handle]');
      if (found === null) throw new Error('No handle');
      return found;
    });
    const from = middleOf(held);
    pointerAt('pointerdown', held, from.x, from.y);
    for (let step = 1; step <= 6; step += 1) {
      pointerAt('pointermove', page, from.x + step * 4, from.y - step * 12);
    }
    const preview = await waitFor(() => {
      const found = host.querySelector('[data-block-drag-preview]');
      if (!(found instanceof HTMLElement)) throw new Error('No preview');
      return found;
    });
    await expect(preview.querySelector('img')).not.toBeNull();
    await expect(preview.querySelector('[data-asset-block-resize]')).toBeNull();
    await expect(preview.querySelector('[data-block-tab]')).toBeNull();
    const copied = preview.getBoundingClientRect();
    await expect(copied.width).toBeCloseTo(picture.width, 0);
    await expect(copied.height).toBeCloseTo(picture.height, 0);
    // The picture, drawn in the middle of its element, is in the middle of
    // the copy: the copy shows the picture and nothing beside it.
    const copiedImage = preview.querySelector('img');
    if (copiedImage === null) throw new Error('No picture in the copy');
    const shown = middleOf(copiedImage);
    const middle = middleOf(preview);
    await expect(shown.x).toBeCloseTo(middle.x, 0);
    await expect(shown.y).toBeCloseTo(middle.y, 0);

    // Escape puts it down where it was.
    page.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    pointerAt('pointerup', page, from.x, from.y);
    await waitFor(() =>
      expect(host.querySelector('[data-block-drag-preview]')).toBeNull(),
    );
  },
};

// A video drawn as a page draws one. Without a file, so that it never plays:
// it says it is 640 by 320 pixels, and keeps that shape, as a file of that
// size would once it loaded.
const VideoView = createAssetBlockView({
  useAsset: () => ({ kind: 'video', name: 'walkthrough.mp4' }),
  Preview: ({ name, className }) => (
    // oxlint-disable-next-line jsx-a11y/media-has-caption -- a stand-in with no file
    <video
      aria-label={name}
      className={className}
      style={{ aspectRatio: '2' }}
      ref={(video) => {
        if (video === null) return;
        Object.defineProperties(video, {
          videoWidth: { value: 640, configurable: true },
          videoHeight: { value: 320, configurable: true },
        });
        video.dispatchEvent(new Event('loadedmetadata'));
      }}
    />
  ),
});

/**
 * Clicks `video` at `x`, `y` (from its top left corner), and says whether
 * the click `reaches` the player, as a click on Safari's controls must, and
 * whether its default action is `prevented`. A click on the picture starts
 * or stops the video in Safari where it reaches the player, and in Chromium
 * and Firefox where its default action is not prevented.
 */
const clickAt = (
  video: HTMLVideoElement,
  x: number,
  y: number,
): Readonly<{ reaches: boolean; prevented: boolean }> => {
  const { left, top } = video.getBoundingClientRect();
  let reaches = false;
  const reached = () => {
    reaches = true;
  };
  video.addEventListener('click', reached);
  const letThrough = video.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: left + x,
      clientY: top + y,
    }),
  );
  video.removeEventListener('click', reached);
  return { reaches, prevented: !letThrough };
};

// What a click does on the picture (nothing reaches the player), on a
// control that Safari draws (it reaches the player, which in Chromium and
// Firefox does not start or stop the video), and on the bar of controls
// along the bottom (the player has it untouched).
const ON_THE_PICTURE = { reaches: false, prevented: true } as const;
const ON_SAFARIS_CONTROLS = { reaches: true, prevented: true } as const;
const ON_THE_BAR = { reaches: true, prevented: false } as const;

/**
 * A click on a video's picture, in a field that can be changed, selects the
 * block without starting or stopping the video, in any browser; the controls
 * that any browser draws over it still work, and so does a click on a video
 * that cannot be changed.
 */
export const ClickOnAVideosPicture: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <div data-testid="editable">
        <VideoView {...args} />
      </div>
      <div data-testid="read-only">
        <VideoView {...args} editable={false} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const videoIn = (testId: string) => {
      const found = within(canvasElement)
        .getByTestId(testId)
        .querySelector('video');
      if (found === null) throw new Error(`No video in ${testId}`);
      return found;
    };
    const editable = videoIn('editable');
    const { width, height } = editable.getBoundingClientRect();
    await expect(height).toBeGreaterThan(
      PLAYER_TOP_CONTROLS.tall + PLAYER_CLICK_HEIGHT + PLAYER_START_BUTTON_SIZE,
    );
    await expect(width).toBeGreaterThan(
      PLAYER_TOP_CONTROLS.left + PLAYER_TOP_CONTROLS.right + 40,
    );
    const middle = { x: width / 2, y: height / 2 };
    // Between Safari's controls along the top.
    const between =
      (PLAYER_TOP_CONTROLS.left + width - PLAYER_TOP_CONTROLS.right) / 2;
    // The picture: nothing reaches the player, so that no browser starts or
    // stops the video. Along the top between Safari's controls, beside the
    // button in its middle, and just above the bottom of the bar of
    // controls.
    await expect(clickAt(editable, between, 10)).toEqual(ON_THE_PICTURE);
    await expect(clickAt(editable, 60, middle.y)).toEqual(ON_THE_PICTURE);
    await expect(
      clickAt(editable, middle.x + PLAYER_START_BUTTON_SIZE, middle.y),
    ).toEqual(ON_THE_PICTURE);
    await expect(
      clickAt(editable, middle.x, height - PLAYER_CLICK_HEIGHT - 2),
    ).toEqual(ON_THE_PICTURE);
    // Over the timeline, among Chromium's buttons, 65 pixels above the
    // bottom: Firefox's and Safari's shorter bars leave the picture there,
    // and Chromium's buttons act on a click that reaches nothing in the
    // player.
    await expect(clickAt(editable, middle.x, height - 65)).toEqual(
      ON_THE_PICTURE,
    );
    // Before the video has started, Safari draws only the button in its
    // middle, and the picture in the top corners.
    await expect(clickAt(editable, middle.x, middle.y)).toEqual(
      ON_SAFARIS_CONTROLS,
    );
    await expect(clickAt(editable, 29, 29)).toEqual(ON_THE_PICTURE);
    await expect(clickAt(editable, width - 29, 29)).toEqual(ON_THE_PICTURE);
    // Once it has played some of itself, Safari draws its controls along
    // the top, in either corner, whatever the direction of the text, and the
    // picture in the middle.
    Object.defineProperty(editable, 'played', {
      value: { length: 1 },
      configurable: true,
    });
    await expect(clickAt(editable, 29, 29)).toEqual(ON_SAFARIS_CONTROLS);
    await expect(clickAt(editable, width - 29, 29)).toEqual(
      ON_SAFARIS_CONTROLS,
    );
    await expect(clickAt(editable, middle.x, middle.y)).toEqual(ON_THE_PICTURE);
    // The bottom of the bar of controls.
    await expect(
      clickAt(editable, middle.x, height - PLAYER_CLICK_HEIGHT + 2),
    ).toEqual(ON_THE_BAR);
    await expect(clickAt(editable, 29, height - 4)).toEqual(ON_THE_BAR);
    // Where nothing can be changed, a click is the player's.
    const readOnly = videoIn('read-only');
    await expect(clickAt(readOnly, between, 10)).toEqual(ON_THE_BAR);
    await expect(clickAt(readOnly, 60, middle.y)).toEqual(ON_THE_BAR);
  },
};

/**
 * A video held to a size is drawn as large as an image of the same shape:
 * as tall as the size, and no wider than the page, even where the file is
 * smaller than that (this one is 640 by 320 pixels). Its element is exactly
 * its picture, so that its frame, its corner and its controls are all the
 * picture's.
 */
export const VideoAtEverySize: Story = {
  args: { selected: false },
  render: (args) => (
    <div className="w-[900px]">
      {(['small', 'medium', 'large'] as const).map((size) => (
        <div key={size} data-testid={size}>
          <VideoView {...args} attributes={{ ...args.attributes, size }} />
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const page = canvasElement.ownerDocument.defaultView;
    if (page === null) throw new Error('No window');
    const heights = { small: 192, medium: 384, large: page.innerHeight * 0.6 };
    for (const size of ['small', 'medium', 'large'] as const) {
      const block = within(canvasElement).getByTestId(size);
      const video = block.querySelector('video');
      if (video === null) throw new Error(`No ${size} video`);
      await waitFor(() => {
        const drawn = video.getBoundingClientRect();
        const width = Math.min(900, heights[size] * 2);
        expect(drawn.width, `${size} width`).toBeCloseTo(width, 0);
        expect(drawn.height, `${size} height`).toBeCloseTo(width / 2, 0);
        // Centred on its line.
        const line = block.getBoundingClientRect();
        expect(drawn.left - line.left).toBeCloseTo(line.right - drawn.right, 0);
        // What its frame goes round is the element itself.
        const box = block.querySelector('[data-block-box]');
        if (box === null) throw new Error(`${size} is not drawn`);
        const framed = box.getBoundingClientRect();
        expect(framed.width).toBeCloseTo(drawn.width, 0);
        expect(framed.height).toBeCloseTo(drawn.height, 0);
      });
    }
  },
};

/**
 * A click on a video in a page whose text does not have focus selects the
 * video, and the page does not scroll: the video stays where it was clicked.
 */
export const SelectedWhereItIs: Story = {
  tags: WHOLE_EDITOR,
  render: () => (
    <PageContentStoryHost
      resources={[...PROTOCOL_RESOURCES, SQUARE_RESOURCE]}
      content={`${paragraphs(1, 8)}\n\n![A walkthrough](asset:video-1?size=small&autoplay=false)\n\n${paragraphs(9, 20)}`}
    />
  ),
  play: async ({ canvasElement }) => {
    const { block, media } = await drawnBlock(canvasElement);
    const scroller = scrollerOf(block);
    scroller.scrollBy({
      top: media.getBoundingClientRect().top - 300,
      behavior: 'instant',
    });
    const before = (await settledIn(media)).top;
    await selectVideo(block, media);
    const after = (await settledIn(media)).top;
    await expect(after).toBe(before);
  },
};
