import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

import { Button } from './Button';
import ComboboxField from './form/fields/Combobox/Combobox';
import type { ComboboxOption } from './form/fields/Combobox/shared';
import StyledSelectField from './form/fields/Select/Styled';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from './Popover';
import {
  nextDrawing,
  pressAndHold,
  restoreAnimationsAfterwards,
  withAnimations,
} from './storybook-support/withAnimations';
import Heading from './typography/Heading';
import Paragraph from './typography/Paragraph';

const participantOptions: ComboboxOption[] = [
  { value: 'p1', label: 'Alice Johnson' },
  { value: 'p2', label: 'Bob Smith' },
  { value: 'p3', label: 'Charlie Brown' },
  { value: 'p4', label: 'Diana Ross' },
  { value: 'p5', label: 'Edward Norton' },
  { value: 'p6', label: 'Fiona Apple' },
  { value: 'p7', label: 'George Harrison' },
  { value: 'p8', label: 'Hannah Arendt' },
];

const countryOptions: ComboboxOption[] = [
  { value: 'us', label: 'United States' },
  { value: 'uk', label: 'United Kingdom' },
  { value: 'ca', label: 'Canada' },
  { value: 'au', label: 'Australia' },
  { value: 'de', label: 'Germany' },
  { value: 'fr', label: 'France' },
  { value: 'jp', label: 'Japan' },
  { value: 'br', label: 'Brazil' },
];

const languageOptions: ComboboxOption[] = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'ja', label: 'Japanese' },
];

const tagOptions: ComboboxOption[] = [
  { value: 'pilot', label: 'Pilot study' },
  { value: 'field', label: 'Field work' },
  { value: 'follow-up', label: 'Follow-up' },
  { value: 'archived', label: 'Archived' },
];

const statusOptions: ComboboxOption[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'complete', label: 'Complete' },
  { value: 'flagged', label: 'Flagged for review' },
];

const meta = {
  title: 'Components/Popover',
  component: Popover,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LayeredSurfaces: Story = {
  args: {
    // children is required by Popover but unused — `render` controls the tree.
    children: null,
  },
  parameters: {
    docs: {
      description: {
        story:
          'A large Popover whose content contains multiple Comboboxes. Opening a Combobox stacks its popover-level surface on top of the outer Popover—the scenario we use to evaluate contrast and shadow intensity between adjacent popover surfaces. Use the toolbar Theme switcher to compare the Dashboard and Interview themes.',
      },
    },
  },
  render: () => {
    const [participants, setParticipants] = useState<(string | number)[]>([]);
    const [countries, setCountries] = useState<(string | number)[]>([]);
    const [languages, setLanguages] = useState<(string | number)[]>([]);
    const [tags, setTags] = useState<(string | number)[]>([]);
    const [statuses, setStatuses] = useState<(string | number)[]>([]);

    return (
      <Popover defaultOpen>
        <PopoverTrigger render={<Button>Open filters</Button>} />
        <PopoverContent className="w-[28rem]">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <PopoverTitle
                render={
                  <Heading level="h3" margin="none" className="text-lg" />
                }
              >
                Filter sessions
              </PopoverTitle>
              <Paragraph margin="none" className="text-sm opacity-70">
                Narrow the session list by any combination of attributes below.
                Filters are combined with AND.
              </Paragraph>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <Paragraph
                  id="filter-participants-label"
                  margin="none"
                  className="text-xs font-medium"
                >
                  Participants
                </Paragraph>
                <ComboboxField
                  aria-labelledby="filter-participants-label"
                  name="participants"
                  options={participantOptions}
                  placeholder="Select participants..."
                  singular="Participant"
                  plural="Participants"
                  value={participants}
                  onChange={(v) => setParticipants(v ?? [])}
                />
              </div>

              <div className="flex flex-col gap-1">
                <Paragraph
                  id="filter-countries-label"
                  margin="none"
                  className="text-xs font-medium"
                >
                  Countries
                </Paragraph>
                <ComboboxField
                  aria-labelledby="filter-countries-label"
                  name="countries"
                  options={countryOptions}
                  placeholder="Select countries..."
                  searchPlaceholder="Search countries..."
                  singular="Country"
                  plural="Countries"
                  value={countries}
                  onChange={(v) => setCountries(v ?? [])}
                />
              </div>

              <div className="flex flex-col gap-1">
                <Paragraph
                  id="filter-languages-label"
                  margin="none"
                  className="text-xs font-medium"
                >
                  Languages
                </Paragraph>
                <ComboboxField
                  aria-labelledby="filter-languages-label"
                  name="languages"
                  options={languageOptions}
                  placeholder="Select languages..."
                  singular="Language"
                  plural="Languages"
                  value={languages}
                  onChange={(v) => setLanguages(v ?? [])}
                />
              </div>

              <div className="flex flex-col gap-1">
                <Paragraph
                  id="filter-tags-label"
                  margin="none"
                  className="text-xs font-medium"
                >
                  Tags
                </Paragraph>
                <ComboboxField
                  aria-labelledby="filter-tags-label"
                  name="tags"
                  options={tagOptions}
                  placeholder="Select tags..."
                  singular="Tag"
                  plural="Tags"
                  value={tags}
                  onChange={(v) => setTags(v ?? [])}
                />
              </div>

              <div className="flex flex-col gap-1">
                <Paragraph
                  id="filter-statuses-label"
                  margin="none"
                  className="text-xs font-medium"
                >
                  Status
                </Paragraph>
                <ComboboxField
                  aria-labelledby="filter-statuses-label"
                  name="statuses"
                  options={statusOptions}
                  placeholder="Select statuses..."
                  singular="Status"
                  plural="Statuses"
                  value={statuses}
                  onChange={(v) => setStatuses(v ?? [])}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-current/10 pt-3">
              <Button
                variant="text"
                onClick={() => {
                  setParticipants([]);
                  setCountries([]);
                  setLanguages([]);
                  setTags([]);
                  setStatuses([]);
                }}
              >
                Reset
              </Button>
              <Button>Apply filters</Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    );
  },
};

const ARROW_SIDES = ['top', 'right', 'bottom', 'left'] as const;

export const ArrowAlignment: Story = {
  // One popup on each physical side, on purpose: the right-to-left mirror
  // check does not apply.
  tags: ['!mirror'],
  args: {
    children: null,
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        story:
          "One Popover per side. The arrow's outline has to continue the popup's border as one unbroken line; the play function measures that seam, since the failure it guards against is a fraction of a pixel.",
      },
    },
  },
  render: () => (
    <div className="grid h-dvh grid-cols-2 place-items-center">
      {ARROW_SIDES.map((side) => (
        <Popover defaultOpen key={side}>
          <PopoverTrigger render={<Button>{side}</Button>} />
          {/* No heading to name the popup after, so it is named directly. */}
          <PopoverContent
            side={side}
            className="w-40"
            aria-label={`Anchored ${side}`}
          >
            Anchored {side}
          </PopoverContent>
        </Popover>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => {
      // Popups portal to the body, so reach each one through its own trigger
      // rather than querying the document for four and hoping.
      const pairs = Array.from(
        canvasElement.querySelectorAll<HTMLElement>('button[aria-controls]'),
      ).map((trigger) => {
        const popup = document.getElementById(
          trigger.getAttribute('aria-controls')!,
        );
        expect(popup).not.toBeNull();
        const arrow = popup!.querySelector<SVGSVGElement>(
          '[aria-hidden="true"][data-side] > svg',
        );
        expect(arrow).not.toBeNull();
        return { trigger, popup: popup!, arrow: arrow! };
      });
      expect(pairs).toHaveLength(ARROW_SIDES.length);

      const measurements = pairs.flatMap(({ trigger, popup, arrow }) => {
        const box = arrow.parentElement!;
        const side = box.dataset.side!;
        // The square box lies over 17px of real content, and must not take its
        // clicks.
        const boxRect = box.getBoundingClientRect();
        const over = document.elementFromPoint(
          boxRect.left + boxRect.width / 2,
          boxRect.top + boxRect.height / 2,
        );
        expect(popup.contains(over)).toBe(true);
        expect(box.contains(over)).toBe(false);
        // The arrow sits beside the bordered surface, not inside it.
        const surface = Array.from(popup.children).find(
          (child) => child !== box,
        );
        expect(surface).toBeDefined();
        const popupRect = surface!.getBoundingClientRect();
        const triggerRect = trigger.getBoundingClientRect();
        const border = parseFloat(getComputedStyle(surface!).borderTopWidth);
        expect(border).toBeGreaterThan(0);
        const ctm = arrow.getScreenCTM()!;
        // The arrow is drawn at 1:1 and nothing else may scale it, so a popup
        // caught mid-entrance fails rather than being measured.
        expect(Math.hypot(ctm.a, ctm.b)).toBeCloseTo(1, 5);

        const horizontal = side === 'top' || side === 'bottom';
        const at = (x: number, y: number) => {
          const p = new DOMPoint(x, y).matrixTransform(ctm);
          return horizontal ? p : { x: p.y, y: p.x };
        };
        const borderCentre =
          side === 'bottom'
            ? popupRect.top + border / 2
            : side === 'top'
              ? popupRect.bottom - border / 2
              : side === 'right'
                ? popupRect.left + border / 2
                : popupRect.right - border / 2;
        const triggerCentre = horizontal
          ? triggerRect.left + triggerRect.width / 2
          : triggerRect.top + triggerRect.height / 2;

        // The feet sit on y=8, the border's centre line — both of them, so an
        // arrow tilted against the border is caught too. x=8 is the drawing's
        // centre.
        return [
          { side, what: 'start foot', offBy: at(1, 8).y - borderCentre },
          { side, what: 'end foot', offBy: at(15, 8).y - borderCentre },
          { side, what: 'aim', offBy: at(8, 8).x - triggerCentre },
        ];
      });

      expect(
        [...new Set(measurements.map(({ side }) => side))].toSorted(),
      ).toEqual(ARROW_SIDES.toSorted());
      // Negated, so a NaN fails instead of filtering itself out.
      expect(
        measurements.filter(({ offBy }) => !(Math.abs(offBy) <= 0.1)),
      ).toEqual([]);
    });
  },
};

// Kept clear of the frame's top and bottom by this much.
const FRAME_PADDING = 16;

export const StaysInsideAFrame: Story = {
  args: {
    children: null,
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        story:
          "A popup over a page that scrolls inside an app's own frame, opened from a button near the frame's foot. `collisionBoundary` makes the frame the box the popup keeps inside, `collisionPadding` keeps it that far from the frame's edges (clear of the bars an app draws along them), and `collisionAvoidance` with `side: 'shift'` keeps it on the side it asked for, moved up over its button rather than flipped above it. The play function measures the popup against the frame.",
      },
    },
  },
  render: () => {
    const [frame, setFrame] = useState<HTMLElement | null>(null);
    return (
      <div
        ref={setFrame}
        data-testid="frame"
        className="mx-auto mt-8 flex h-72 w-96 flex-col items-center justify-end rounded border-2 border-current/20 pb-4"
      >
        <Popover defaultOpen>
          <PopoverTrigger render={<Button>Image settings</Button>} />
          <PopoverContent
            aria-label="Image settings"
            side="bottom"
            className="h-40 w-56"
            collisionAvoidance={{ side: 'shift', fallbackAxisSide: 'none' }}
            collisionPadding={FRAME_PADDING}
            collisionBoundary={frame ?? undefined}
          >
            Stays inside the frame.
          </PopoverContent>
        </Popover>
      </div>
    );
  },
  play: async ({ canvas }) => {
    const frame = canvas.getByTestId('frame');
    await waitFor(() => {
      const popup = document.querySelector<HTMLElement>(
        '[role="dialog"][aria-label="Image settings"]',
      );
      expect(popup).not.toBeNull();
      // The box inside the frame's border, which is what the popup keeps in.
      const frameRect = frame.getBoundingClientRect();
      const inside = {
        top: frameRect.top + frame.clientTop,
        bottom: frameRect.top + frame.clientTop + frame.clientHeight,
      };
      const popupRect = popup!.getBoundingClientRect();
      // Still on the side it asked for: moved, not flipped above its button.
      expect(popup!.dataset.side).toBe('bottom');
      // Its foot as far above the frame's as the padding asks, which is where
      // a popup too long for the room under its button is moved to.
      expect(
        Math.abs(inside.bottom - popupRect.bottom - FRAME_PADDING),
      ).toBeLessThanOrEqual(0.5);
      expect(popupRect.top).toBeGreaterThanOrEqual(
        inside.top + FRAME_PADDING - 0.5,
      );
    });
  },
};

/**
 * A select inside a popover, such as a field's settings: its list opens over
 * the popover, and Escape closes the list first, then the popover.
 */
export const SelectInsidePopover: Story = {
  args: {
    children: null,
  },
  render: () => {
    const [control, setControl] = useState<string | number>('text');
    return (
      <Popover defaultOpen>
        <PopoverTrigger render={<Button>Field settings</Button>} />
        <PopoverContent aria-label="Field settings" side="bottom">
          <div className="flex w-72 flex-col gap-2">
            <StyledSelectField
              aria-label="Input control"
              name="control"
              options={[
                { value: 'text', label: 'Text box' },
                { value: 'number', label: 'Number box' },
                { value: 'date', label: 'Date picker' },
              ]}
              value={control}
              onChange={(next) => setControl(next ?? 'text')}
            />
            {/* More settings below, which the list opens over. */}
            <Paragraph>Options</Paragraph>
            <Paragraph>Validation</Paragraph>
            <Paragraph>Show validation hints</Paragraph>
          </div>
        </PopoverContent>
      </Popover>
    );
  },
  play: async () => {
    const popup = await screen.findByRole('dialog', { name: 'Field settings' });
    const trigger = screen.getByRole('combobox', { name: 'Input control' });
    await userEvent.click(trigger);
    const list = await screen.findByRole('listbox');

    // The list is drawn over the popover: what is under the middle of each
    // option is the option.
    for (const option of screen.getAllByRole('option')) {
      const box = option.getBoundingClientRect();
      const under = document.elementFromPoint(
        box.left + box.width / 2,
        box.top + box.height / 2,
      );
      await expect(option.contains(under)).toBe(true);
    }

    // Escape closes the list, and the popover stays open.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(list).not.toBeVisible());
    await expect(popup).toBeVisible();
    await waitFor(() => expect(trigger).toHaveFocus());

    // Escape again closes the popover.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Field settings' }),
      ).not.toBeInTheDocument(),
    );
  },
};

function SettingsThatGrow() {
  const [rules, setRules] = useState(0);
  return (
    <Popover defaultOpen>
      <PopoverTrigger render={<Button>Field settings</Button>} />
      <PopoverContent
        aria-label="Field settings"
        side="bottom"
        followsContent
        className="w-72"
      >
        <div className="min-h-0 overflow-y-auto">
          {Array.from({ length: rules }, (_, index) => (
            <Paragraph key={index}>Validation rule {index + 1}</Paragraph>
          ))}
          <Button onClick={() => setRules(4)}>Show four rules</Button>
          <Button onClick={() => setRules(80)}>Show eighty rules</Button>
          <Button onClick={() => setRules(0)}>Hide the rules</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * With `followsContent`, the popover grows and shrinks smoothly when what is
 * in it changes height, as far as there is room for it. It opens at its own
 * height.
 */
export const FollowsContent: Story = {
  args: { children: null },
  tags: ['!autodocs'],
  decorators: [withAnimations()],
  beforeEach: restoreAnimationsAfterwards,
  render: () => <SettingsThatGrow />,
  play: async () => {
    const popup = await screen.findByRole('dialog', { name: 'Field settings' });
    const press = (name: string) =>
      pressAndHold(screen.getByRole('button', { name }));
    // The height as it is laid out, which the opening's scale leaves alone.
    const height = () => popup.offsetHeight;
    const room = () =>
      Number.parseFloat(
        getComputedStyle(popup).getPropertyValue('--available-height'),
      );
    // It has settled once its place has been measured and drawn.
    await waitFor(() => expect(room()).toBeGreaterThan(0));
    await waitFor(() =>
      expect(popup.getAnimations({ subtree: true })).toEqual([]),
    );
    await nextDrawing();
    const small = height();

    const growing = await press('Show four rules');
    const heights = [0, 40, 80, 120, 160, 240, 320].map((time) => {
      growing.at(time);
      return height();
    });
    await expect(Math.abs((heights[0] ?? 0) - small)).toBeLessThanOrEqual(1);
    await expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    await expect(new Set(heights).size).toBeGreaterThan(4);
    await growing.finish();
    const large = height();
    await expect(large).toBeGreaterThan(small + 40);

    // It stops at the room there is, and scrolls from there.
    const capped = await press('Show eighty rules');
    for (const time of [0, 80, 160, 320]) {
      capped.at(time);
      await expect(height()).toBeLessThanOrEqual(window.innerHeight);
    }
    await capped.finish();
    await waitFor(() =>
      expect(Math.abs(height() - room())).toBeLessThanOrEqual(1),
    );
    const full = height();

    const shrinking = await press('Hide the rules');
    shrinking.at(0);
    await expect(Math.abs(height() - full)).toBeLessThanOrEqual(1);
    await shrinking.finish();
    await expect(height()).toBe(small);
    await expect(
      [popup, ...popup.querySelectorAll<HTMLElement>('div')].filter(
        ({ style }) => style.height !== '' || style.marginBottom !== '',
      ),
    ).toEqual([]);
  },
};
