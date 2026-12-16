import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import {
  blockBoxProps,
  BlockTab,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import Section from '@codaco/fresco-ui/Section';

import { hostBarsStyle } from './assetBlocks/settingsPlacement.ts';
import { BlockSettingsPopover } from './BlockSettingsPopover.tsx';

/**
 * A block with its tab, as a view in the rich text editor draws one, and its
 * settings opened from the button in the tab.
 */
function Block({ select }: Readonly<{ select: () => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div className="p-16">
      <div
        className="bg-surface-1 relative h-40 w-96 rounded-sm"
        {...blockBoxProps(true)}
      >
        <BlockTab selected placement="inside">
          <BlockSettingsPopover
            name="Image settings"
            open={open}
            onOpenChange={setOpen}
            select={select}
          >
            <label className="flex flex-col gap-1">
              Description
              <input className="text-own-direction rounded border px-2" />
            </label>
          </BlockSettingsPopover>
        </BlockTab>
      </div>
    </div>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Block settings popover',
  component: Block,
  args: { select: fn() },
} satisfies Meta<typeof Block>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Closed until the button is pressed. Pressing it selects the block and opens
 * the settings below the button, with focus at their first control; Escape
 * closes them and gives focus back to the button.
 */
export const OpenedFromTheButton: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    const button = within(canvasElement).getByRole('button', {
      name: 'Image settings',
    });
    await expect(page.queryByRole('dialog')).toBeNull();

    await userEvent.click(button);
    const settings = await page.findByRole('dialog', {
      name: 'Image settings',
    });
    await expect(args.select).toHaveBeenCalled();
    await waitFor(() =>
      expect(within(settings).getByRole('textbox')).toHaveFocus(),
    );
    await waitFor(() => {
      expect(settings).toHaveAttribute('data-side', 'bottom');
      expect(settings.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        button.getBoundingClientRect().bottom,
      );
    });

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  },
};

/**
 * A block in a page that scrolls inside a frame 500 pixels tall, its settings
 * button 200 pixels down: there is no room for its settings below or above
 * the button, so they open at the end of the line. Its settings have a
 * section that the researcher can open, such as a field's validation.
 */
function BlockWithSection({ select }: Readonly<{ select: () => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-testid="frame"
      dir="ltr"
      className="overflow-y-auto"
      style={{ width: 1000, height: 500 }}
    >
      <div style={{ height: 200 }} />
      <div
        className="bg-surface-1 relative ms-10 h-40 w-72 rounded-sm"
        {...blockBoxProps(true)}
      >
        <BlockTab selected placement="inside">
          <BlockSettingsPopover
            name="Field settings"
            open={open}
            onOpenChange={setOpen}
            select={select}
          >
            <div className="flex w-72 flex-col">
              <label className="flex flex-col gap-1">
                Description
                <input className="text-own-direction rounded border px-2" />
              </label>
              <div style={{ height: 240 }} />
              <Section title="Validation" toggleable defaultOpen={false}>
                <div style={{ height: 400 }} />
              </Section>
            </div>
          </BlockSettingsPopover>
        </BlockTab>
      </div>
      <div className="h-[800px]" />
    </div>
  );
}

/**
 * Opening a section in the settings makes them taller than the room they
 * have. They stay where they are, on the side they opened on with their top
 * where it was, and scroll within, rather than moving to another side or
 * moving up: the switch that the researcher has just pressed stays under the
 * pointer.
 */
export const StayingPutAsTheyGrow: Story = {
  render: (args) => <BlockWithSection {...args} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Field settings' }),
    );
    const settings = await page.findByRole('dialog', {
      name: 'Field settings',
    });
    const opened = await waitFor(() => {
      expect(settings).toHaveAttribute('data-side', 'right');
      const box = settings.getBoundingClientRect();
      expect(box.height).toBeGreaterThan(0);
      return box;
    });

    await userEvent.click(within(settings).getByRole('switch'));

    // Taller than the frame: cut short, and scrolled within.
    await waitFor(() =>
      expect(settings).toHaveAttribute('data-scrolls', 'true'),
    );
    await waitFor(() => {
      const box = settings.getBoundingClientRect();
      expect(settings).toHaveAttribute('data-side', 'right');
      expect(box.top).toBeCloseTo(opened.top, 0);
      expect(box.left).toBeCloseTo(opened.left, 0);
      expect(box.height).toBeGreaterThanOrEqual(opened.height);
    });
  },
};

/**
 * A block in a page that scrolls inside a frame 400 pixels tall, whose
 * settings are taller than the frame and start with a long note, with their
 * first control under it.
 */
function BlockWithLongSettings({ select }: Readonly<{ select: () => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-testid="frame"
      dir="ltr"
      className="overflow-y-auto"
      style={{ width: 1000, height: 400 }}
    >
      <div style={{ height: 40 }} />
      <div
        className="bg-surface-1 relative ms-10 h-24 w-72 rounded-sm"
        {...blockBoxProps(true)}
      >
        <BlockTab selected placement="inside">
          <BlockSettingsPopover
            name="Field settings"
            open={open}
            onOpenChange={setOpen}
            select={select}
          >
            <div className="flex w-72 flex-col">
              <p data-testid="first-line">What the settings say first.</p>
              <div style={{ height: 600 }} />
              <label className="flex flex-col gap-1">
                Description
                <input className="text-own-direction rounded border px-2" />
              </label>
            </div>
          </BlockSettingsPopover>
        </BlockTab>
      </div>
      <div className="h-[800px]" />
    </div>
  );
}

/**
 * Settings cut short to fit, whose first control is below what is in sight:
 * they open shown from their start, with the first control taking focus
 * without scrolling them, and stay so as they are placed.
 */
export const OpenedFromTheirStart: Story = {
  render: (args) => <BlockWithLongSettings {...args} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Field settings' }),
    );
    const settings = await page.findByRole('dialog', {
      name: 'Field settings',
    });
    const viewport = await waitFor(() => {
      const found = settings.querySelector('.scroll-area-viewport');
      if (!(found instanceof HTMLElement)) throw new Error('No viewport yet');
      return found;
    });
    await waitFor(() => {
      expect(settings).toHaveAttribute('data-scrolls', 'true');
      expect(within(settings).getByRole('textbox')).toHaveFocus();
    });
    // Given a few frames to be placed, they are still at their start, with
    // their first line in sight.
    for (let frame = 0; frame < 10; frame += 1) {
      await new Promise((settle) => requestAnimationFrame(settle));
      await expect(viewport.scrollTop).toBe(0);
    }
    const firstLine = within(settings)
      .getByTestId('first-line')
      .getBoundingClientRect();
    const shown = viewport.getBoundingClientRect();
    await expect(firstLine.top).toBeGreaterThanOrEqual(shown.top);
    await expect(firstLine.bottom).toBeLessThanOrEqual(shown.bottom);
  },
};

/**
 * A block whose settings open from something other than the settings
 * button: here the control drawn in a field, which opens the settings of
 * that control.
 */
function BlockWithOwnTrigger({ select }: Readonly<{ select: () => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div className="p-16">
      <div
        className="bg-surface-1 relative w-96 rounded-sm p-4"
        {...blockBoxProps(true)}
      >
        <p className="mb-2">What is your name?</p>
        <BlockSettingsPopover
          name="Input control"
          open={open}
          onOpenChange={setOpen}
          select={select}
          trigger={
            <button
              type="button"
              className="focusable border-outline flex h-10 w-full cursor-pointer items-center rounded-sm border px-3 text-start text-current/70 hover:bg-current/5"
            >
              Text Input
            </button>
          }
        >
          <label className="flex flex-col gap-1">
            Placeholder
            <input className="text-own-direction rounded border px-2" />
          </label>
        </BlockSettingsPopover>
      </div>
    </div>
  );
}

/**
 * Opened from the block's own trigger, which takes the place of the
 * settings button: pressing it selects the block and opens the settings
 * beside it, with focus at their first control; Escape closes them and
 * gives focus back to the trigger.
 */
export const OpenedFromATriggerOfTheirOwn: Story = {
  render: (args) => <BlockWithOwnTrigger {...args} />,
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(
      canvas.queryByRole('button', { name: 'Input control' }),
    ).toBeNull();
    const trigger = canvas.getByRole('button', { name: 'Text Input' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');

    await userEvent.click(trigger);
    const settings = await page.findByRole('dialog', {
      name: 'Input control',
    });
    await expect(args.select).toHaveBeenCalled();
    await waitFor(() =>
      expect(within(settings).getByRole('textbox')).toHaveFocus(),
    );
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(page.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

/**
 * A block whose trigger is wide (the control drawn in a field), with its top
 * under the host's bar along the bottom of a page that scrolls inside a
 * frame: its settings fit on no side, and the strip at the end of the line
 * beside the trigger is far narrower than they are.
 */
function BlockUnderTheBottomBar({ select }: Readonly<{ select: () => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-testid="frame"
      dir="ltr"
      className="overflow-y-auto"
      style={{
        width: 768,
        height: 600,
        ...hostBarsStyle({ top: '0px', bottom: '84px' }),
      }}
    >
      <div style={{ height: 530 }} />
      <div className="ms-[124px] w-[532px]" {...blockBoxProps(true)}>
        <BlockSettingsPopover
          name="Input control"
          open={open}
          onOpenChange={setOpen}
          select={select}
          keepOut={(button) => [button.getBoundingClientRect()]}
          trigger={
            <button
              type="button"
              className="focusable border-outline flex h-12 w-full cursor-pointer items-center rounded-sm border px-3 text-start"
            >
              Text Input
            </button>
          }
        >
          <div className="w-[30rem] max-w-full">
            <label className="flex flex-col gap-1">
              Placeholder
              <input className="text-own-direction rounded border px-2" />
            </label>
          </div>
        </BlockSettingsPopover>
      </div>
      <div className="h-[800px]" />
    </div>
  );
}

/**
 * Settings that fit on no side are placed at the width they are drawn at by
 * themselves, not at the width the popover gives them while they stand on a
 * side with no room: they stand over the trigger, cut short and scrolled
 * within, rather than squeezed into the strip beside it.
 */
export const KeptAtTheirOwnWidth: Story = {
  render: (args) => <BlockUnderTheBottomBar {...args} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Text Input' }),
    );
    const settings = await page.findByRole('dialog', {
      name: 'Input control',
    });
    await waitFor(() => {
      expect(settings).toHaveAttribute('data-side', 'top');
      expect(settings.getBoundingClientRect().width).toBeGreaterThanOrEqual(
        480,
      );
    });
    // Given a few frames to be placed again, they stay there.
    for (let frame = 0; frame < 10; frame += 1) {
      await new Promise((settle) => requestAnimationFrame(settle));
    }
    await expect(settings).toHaveAttribute('data-side', 'top');
    await expect(settings.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      480,
    );
  },
};

/**
 * A video in a page that scrolls inside a narrow frame, with its settings
 * button in the tab inside its top corner: next to the button, the settings
 * would come to the video's bar of controls, there is no room over the
 * button, and the frame is too narrow for them beside it. Its settings have a
 * section that the researcher can open.
 */
function VideoBlockWithSection({ select }: Readonly<{ select: () => void }>) {
  const [open, setOpen] = useState(false);
  return (
    <div
      data-testid="frame"
      dir="ltr"
      className="overflow-y-auto"
      style={{ width: 600, height: 700 }}
    >
      <div style={{ height: 40 }} />
      <div data-asset-block="" className="relative ms-4 w-[400px]">
        {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a stand-in with no file */}
        <video
          controls
          aria-label="Walkthrough"
          className="block h-[300px] w-[400px]"
        />
        <div
          className="pointer-events-none absolute inset-0"
          {...blockBoxProps(true)}
        >
          <BlockTab selected placement="inside">
            <BlockSettingsPopover
              name="Video settings"
              open={open}
              onOpenChange={setOpen}
              select={select}
            >
              <div className="flex w-[30rem] flex-col">
                <label className="flex flex-col gap-1">
                  Description
                  <input className="text-own-direction rounded border px-2" />
                </label>
                <div style={{ height: 140 }} />
                <Section title="Playback" toggleable defaultOpen={false}>
                  <div style={{ height: 400 }} />
                </Section>
              </div>
            </BlockSettingsPopover>
          </BlockTab>
        </div>
      </div>
      <div className="h-[800px]" />
    </div>
  );
}

/**
 * Where they fit only past the video, they stand under it, clear of its bar
 * of controls, with their arrow pointing up at the button. Opening a section
 * in them makes them taller than the room under the video: they stay there,
 * and scroll within, rather than moving next to the button, where they would
 * come to the bar of controls.
 */
export const UnderTheVideoAsTheyGrow: Story = {
  render: (args) => <VideoBlockWithSection {...args} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Video settings' }),
    );
    const settings = await page.findByRole('dialog', {
      name: 'Video settings',
    });
    const video = within(canvasElement)
      .getByLabelText('Walkthrough')
      .getBoundingClientRect();
    const opened = await waitFor(() => {
      expect(settings).toHaveAttribute('data-side', 'bottom');
      expect(settings).not.toHaveAttribute('data-scrolls');
      const box = settings.getBoundingClientRect();
      expect(box.height).toBeGreaterThan(0);
      expect(box.top).toBeGreaterThanOrEqual(video.bottom);
      return box;
    });

    await userEvent.click(within(settings).getByRole('switch'));

    await waitFor(() =>
      expect(settings).toHaveAttribute('data-scrolls', 'true'),
    );
    await waitFor(() => {
      const box = settings.getBoundingClientRect();
      expect(settings).toHaveAttribute('data-side', 'bottom');
      expect(box.top).toBeCloseTo(opened.top, 0);
    });
  },
};
