import { Toast } from '@base-ui/react/toast';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  SegmentedToolbar,
  ToolbarButton,
  ToolbarGroup,
} from '@codaco/fresco-ui/SegmentedToolbar';

import { PassphraseNoticeIcon } from '../components/PassphrasePrompter';
import {
  InterviewNotice,
  type InterviewNoticeVariant,
} from './InterviewNotice';
import {
  InterviewToastProvider,
  InterviewToastViewport,
} from './InterviewToast';
import { NavigationHint } from './NavigationHint';
import { useInterviewToast } from './useInterviewToast';
import { useNavigationHints } from './useNavigationHints';

const VARIANTS: InterviewNoticeVariant[] = [
  'info',
  'success',
  'warning',
  'destructive',
];

type NoticeArgs = {
  /** A toast at the top centre, or a hint on the Next button. */
  form: 'toast' | 'hint';
  variant: InterviewNoticeVariant;
  description: string;
  /**
   * The variant's own animated icon, or the passphrase toast's key, which
   * has its own animation.
   */
  icon: 'variant' | 'key';
  /** Whether clicking the notice performs `onClick`. */
  clickable: boolean;
  /** Milliseconds; 0 keeps the notice until it is closed. */
  timeout: number;
  onClick: () => void;
  onClose: () => void;
};

const iconFor = (icon: NoticeArgs['icon']) =>
  icon === 'key' ? PassphraseNoticeIcon : undefined;

/** Shows the notice that the controls describe, again whenever they change. */
function ShowNotice({
  form,
  variant,
  description,
  icon,
  clickable,
  timeout,
  onClick,
  onClose,
}: NoticeArgs) {
  const { showToast, closeToast } = useInterviewToast();
  const { showHint, closeHint } = useNavigationHints();

  useEffect(() => {
    const content = {
      description,
      variant,
      icon: iconFor(icon),
      onClick: clickable ? onClick : undefined,
      testId: 'notice-button',
      timeout,
      onClose,
    };
    // The toast stack starts listening in an effect of its own, which runs
    // after this one when both mount together.
    let id: string | undefined;
    const timer = setTimeout(() => {
      id =
        form === 'toast'
          ? showToast(content)
          : showHint({ ...content, target: 'forward' });
    }, 0);
    return () => {
      clearTimeout(timer);
      if (id === undefined) return;
      if (form === 'toast') closeToast(id);
      else closeHint(id);
    };
  }, [
    form,
    variant,
    description,
    icon,
    clickable,
    timeout,
    onClick,
    onClose,
    showToast,
    closeToast,
    showHint,
    closeHint,
  ]);

  return null;
}

/**
 * The notice, a button that shows it again, and the interview's toolbar with
 * a Back and a Next button for a hint to point at.
 */
function Notice(args: NoticeArgs) {
  const backRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [showings, setShowings] = useState(0);

  return (
    <div className="relative flex h-dvh w-full items-center justify-center">
      <ShowNotice key={showings} {...args} />
      <Button onClick={() => setShowings((count) => count + 1)}>
        Show the notice again
      </Button>
      <div
        ref={toolbarRef}
        data-testid="toolbar"
        className="absolute inset-e-4 bottom-4"
      >
        <SegmentedToolbar aria-label="Interview controls" size="lg">
          <ToolbarGroup aria-label="Move through the interview">
            <ToolbarButton ref={backRef}>Back</ToolbarButton>
            <ToolbarButton ref={nextRef} variant="default">
              Next
            </ToolbarButton>
          </ToolbarGroup>
        </SegmentedToolbar>
      </div>
      <NavigationHint
        anchors={{ backward: backRef, forward: nextRef }}
        clearOf={toolbarRef}
      />
    </div>
  );
}

const VARIANT_DESCRIPTIONS: Record<InterviewNoticeVariant, string> = {
  info: 'Info: drag each person into a group.',
  success: 'Success: you have named everyone.',
  warning: 'Warning: some answers here are protected.',
  destructive: 'Destructive: name at least one person to continue.',
};

/** Shows a toast of each variant, one after another, oldest first. */
function EveryVariant() {
  const { showToast } = useInterviewToast();
  useEffect(() => {
    // After the toast stack has started listening (see `ShowNotice`).
    const timers = VARIANTS.map((variant, index) =>
      setTimeout(
        () =>
          showToast({
            id: variant,
            variant,
            description: VARIANT_DESCRIPTIONS[variant],
            timeout: 0,
          }),
        index * 150,
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [showToast]);
  return null;
}

/** A Shell's notices: its own toast manager, toast stack and hint store. */
function NoticeShell({ children }: { children: ReactNode }) {
  const [manager] = useState(() => Toast.createToastManager());
  return (
    <InterviewToastProvider toastManager={manager}>
      <Toast.Provider toastManager={manager}>
        {children}
        <InterviewToastViewport />
      </Toast.Provider>
    </InterviewToastProvider>
  );
}

// Outside a toast or a popover, the notice's words are a paragraph and its
// close button is drawn as it is.
function StaticMessage({
  id,
  className,
  children,
}: {
  id: string;
  className: string;
  children?: ReactNode;
}) {
  return (
    <p id={id} className={className}>
      {children}
    </p>
  );
}

function StaticClose({ render }: { render: ReactElement }) {
  return render;
}

/** One notice of each variant, drawn where it is placed. */
function VariantRow({
  icon,
  clickable,
}: Pick<NoticeArgs, 'icon' | 'clickable'>) {
  return (
    <div className="flex flex-wrap gap-3">
      {VARIANTS.map((variant) => (
        <InterviewNotice
          key={variant}
          data-testid="notice"
          variant={variant}
          icon={iconFor(icon)}
          onClick={clickable ? () => undefined : undefined}
          Message={StaticMessage}
          description={VARIANT_DESCRIPTIONS[variant]}
          Close={StaticClose}
        />
      ))}
    </div>
  );
}

const DEEPEST_LEVEL = 3;

/**
 * A row of notices on the page and on surfaces nested up to three deep. A
 * notice starts the surface levels again, so the rows look the same on every
 * level. A button draws them again, which plays their icons' animations
 * again.
 */
function SurfaceLevels(args: NoticeArgs) {
  const [showings, setShowings] = useState(0);

  const nest = (level: number): ReactNode => (
    <Surface
      noContainer
      spacing="sm"
      className="flex flex-col gap-4"
      data-testid={`level-${level}`}
    >
      <VariantRow icon={args.icon} clickable={args.clickable} />
      {level < DEEPEST_LEVEL && nest(level + 1)}
    </Surface>
  );

  return (
    <div className="flex flex-col items-start gap-4 p-6">
      <Button onClick={() => setShowings((count) => count + 1)}>
        Play the animations again
      </Button>
      <div key={showings}>{nest(0)}</div>
    </div>
  );
}

const meta: Meta<NoticeArgs> = {
  title: 'Components/InterviewNotice',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The look of every interview notice, in its two forms. A toast appears at the top centre. The newest toast is in front of the older ones, which are stacked behind it, and pointing at the stack spreads it out. A toast drops in from above on a spring. A toast that is closed shrinks as it fades out, and a toast that is swiped away carries on in the direction of the swipe as it fades out. A toast can be swiped away up, left or right, or closed with its close button. A hint points at the Back or Next button, such as when the participant cannot move on yet, and closes with its close button or when its reason has gone. A hint opens and closes in the same way as a popover or a tooltip. When the participant prefers reduced motion, both forms only fade in and out. The variant sets the colour and the animated icon. A notice can replace the icon with one that has its own animation. A notice is always drawn at the first surface level, whatever it is placed on, and its background is tinted with the colour of its variant. Its border has the same width as the border of the toolbar, and the colour of its variant. A notice with a click action shows a chevron and acts as one button. Its tint deepens as soon as the pointer is over it, and it presses in slightly while it is held; when the participant prefers reduced motion, its tint deepens further instead. Neither form takes focus when it appears, and both are announced to screen readers.',
      },
    },
  },
  argTypes: {
    form: { control: 'inline-radio', options: ['toast', 'hint'] },
    variant: { control: 'select', options: VARIANTS },
    description: { control: 'text' },
    icon: { control: 'inline-radio', options: ['variant', 'key'] },
    clickable: { control: 'boolean' },
    timeout: { control: { type: 'number', min: 0, step: 1000 } },
  },
  args: {
    form: 'toast',
    variant: 'info',
    description: 'Drag each person into the group that describes them best.',
    icon: 'variant',
    clickable: false,
    timeout: 0,
    onClick: fn(),
    onClose: fn(),
  },
  render: (args) => (
    <NoticeShell>
      <Notice {...args} />
    </NoticeShell>
  ),
};

export default meta;
type Story = StoryObj<NoticeArgs>;

// Toasts and hints are drawn in portals, outside the story's own element.
// Each is named by its words.
const findNotice = (text: string) =>
  screen.findByRole('dialog', { name: text });

// The notice's words name it, and are not also its description, so a screen
// reader says them once.
const expectNamedOnceByWords = async (notice: HTMLElement, text: string) => {
  await expect(notice).toHaveAccessibleName(text);
  await expect(notice).toHaveAccessibleDescription('');
};

/**
 * A toast drops in from above on a spring. Closing it performs its close
 * action, and it shrinks as it fades out.
 */
export const ToastNotice: Story = {
  name: 'Toast',
  play: async ({ canvasElement, args }) => {
    const notice = await findNotice(args.description);
    await expectNamedOnceByWords(notice, args.description);
    // It drops in from above and comes to rest in place, fully shown.
    const arrival = notice.firstElementChild!;
    await waitFor(async () => {
      await expect(getComputedStyle(arrival).opacity).toBe('1');
      await expect(getComputedStyle(arrival).transform).toMatch(
        /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/,
      );
    });
    // It leaves focus where it was.
    await expect(notice).not.toContainElement(
      canvasElement.ownerDocument.activeElement as HTMLElement | null,
    );
    // Without a click action there is no chevron.
    await expect(
      within(notice).queryByTestId('notice-button'),
    ).not.toBeInTheDocument();

    await userEvent.click(
      within(notice).getByRole('button', { name: 'Close' }),
    );
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    await expect(args.onClose).toHaveBeenCalledOnce();
  },
};

/**
 * Each variant's colour and animated icon, on the page and on surfaces nested
 * up to three deep. A notice is always drawn at the first surface level,
 * whatever it is placed on, with the variant's colour mixed into that level's
 * colour, so the notices of one variant look the same on every level. Its
 * border is the variant's colour. The icon and click-action controls apply to
 * every notice.
 */
export const Variants: Story = {
  render: (args) => <SurfaceLevels {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const levels = Array.from({ length: DEEPEST_LEVEL + 1 }, (_, level) =>
      canvas.getByTestId(`level-${level}`),
    );
    // Only the level's own row, not the rows of the levels inside it.
    const noticesAt = (level: HTMLElement) =>
      within(level)
        .getAllByTestId('notice')
        .filter(
          (notice) => notice.closest('[data-testid^="level-"]') === level,
        );
    const style = (element: Element) => getComputedStyle(element);

    // The levels themselves differ, but the notices on them do not.
    await expect(
      new Set(levels.map((level) => style(level).backgroundColor)).size,
    ).toBeGreaterThan(1);
    for (const index of VARIANTS.keys()) {
      const notices = levels.map((level) => noticesAt(level)[index]!);
      await expect(
        new Set(notices.map((notice) => style(notice).backgroundColor)).size,
      ).toBe(1);
      // Each is drawn at the first surface level.
      await expect(
        notices.map((notice) =>
          style(notice).getPropertyValue('--surface-depth').trim(),
        ),
      ).toEqual(notices.map(() => '0'));
      await expect(
        new Set(notices.map((notice) => style(notice).color)).size,
      ).toBe(1);
      const notice = notices[0]!;
      // Tinted: neither the plain first level nor the variant's colour.
      const chip = notice.querySelector('[aria-hidden="true"]')!;
      const variantColour = style(chip).backgroundColor;
      await expect(style(notice).backgroundColor).not.toBe(variantColour);
      await expect(style(notice).backgroundColor).not.toBe(
        style(levels[0]!).backgroundColor,
      );
      // The border is the variant's colour, at full strength. The green behind
      // the white icon is darker than the green of the border.
      if (VARIANTS[index] === 'success') {
        const probe = notice.ownerDocument.createElement('span');
        probe.className = 'text-success-ink';
        notice.append(probe);
        const inkColour = style(probe).color;
        probe.remove();
        await expect(inkColour).not.toBe(variantColour);
        await expect(style(notice).borderTopColor).toBe(inkColour);
      } else {
        await expect(style(notice).borderTopColor).toBe(variantColour);
      }
    }
  },
};

/**
 * Several toasts at once. The newest is in front, and each older one sits a
 * little lower, further back and fainter. At most three are shown: when one
 * is closed, the next older one takes its place. Pointing at the stack
 * spreads the toasts out one below another.
 */
export const Stack: Story = {
  render: () => (
    <NoticeShell>
      <div className="h-dvh" />
      <EveryVariant />
    </NoticeShell>
  ),
  play: async () => {
    const region = await screen.findByRole('region', {
      name: 'Interview notifications',
    });
    const noticeFor = (variant: InterviewNoticeVariant) =>
      within(region).getByRole('dialog', {
        name: VARIANT_DESCRIPTIONS[variant],
      });
    const opacityOf = (notice: HTMLElement) =>
      Number(getComputedStyle(notice).opacity);
    await waitFor(() =>
      expect(within(region).getAllByRole('dialog')).toHaveLength(4),
    );
    const [newest, ...older] = VARIANTS.toReversed().map(noticeFor);
    const oldest = older.at(-1)!;
    const shown = [newest!, ...older.slice(0, -1)];

    // The newest is in front of the others, and each older one is fainter.
    // The fourth is not shown.
    await waitFor(async () => {
      const { left, top, width, height } = newest!.getBoundingClientRect();
      const front = newest!.ownerDocument.elementFromPoint(
        left + width / 2,
        top + height / 2,
      );
      await expect(newest).toContainElement(front as HTMLElement | null);
      const opacities = shown.map(opacityOf);
      await expect(opacities[0]).toBe(1);
      await expect(opacities).toEqual(opacities.toSorted((a, b) => b - a));
      await expect(new Set(opacities).size).toBe(opacities.length);
      await expect(opacityOf(oldest)).toBe(0);
    });

    // Pointing at the stack spreads it out: every toast that is shown is
    // fully visible, and none overlaps another.
    await userEvent.hover(newest!);
    await waitFor(async () => {
      const rects = shown.map((notice) => notice.getBoundingClientRect());
      for (let index = 1; index < rects.length; index += 1) {
        await expect(rects[index]!.top).toBeGreaterThanOrEqual(
          rects[index - 1]!.bottom,
        );
      }
      await expect(shown.map(opacityOf)).toEqual(shown.map(() => 1));
    });

    // Closing the newest brings the oldest back.
    await userEvent.click(
      within(newest!).getByRole('button', { name: 'Close' }),
    );
    await waitFor(() => expect(newest).not.toBeInTheDocument());
    await waitFor(() => expect(opacityOf(oldest)).toBe(1));
  },
};

/**
 * With a click action, a click anywhere on the notice performs it. Point at
 * the notice to see its tint deepen, and hold it down to see it press in.
 * Pointing at the close button or holding it down does neither. Keyboard and
 * screen-reader users reach the chevron, which the words name.
 */
export const ClickAction: Story = {
  args: { clickable: true },
  play: async ({ args }) => {
    const notice = await findNotice(args.description);
    await userEvent.click(within(notice).getByText(args.description));
    await expect(args.onClick).toHaveBeenCalledOnce();

    const button = within(notice).getByTestId('notice-button');
    await expect(button).toHaveAccessibleName(args.description);
    button.focus();
    await userEvent.keyboard('{Enter}');
    await expect(args.onClick).toHaveBeenCalledTimes(2);
    // Clicking is not closing.
    await expect(notice).toBeInTheDocument();
    await expect(args.onClose).not.toHaveBeenCalled();
  },
};

/**
 * The toast that asks for the passphrase: a key in a warning chip. The key
 * has its own animation, in which it turns in its lock and back.
 */
export const CustomIcon: Story = {
  args: {
    variant: 'warning',
    icon: 'key',
    clickable: true,
    description:
      'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.',
  },
  play: async ({ args }) => {
    const notice = await findNotice(args.description);
    await expect(notice.querySelector('svg.lucide-key-round')).not.toBeNull();
    await expect(notice.querySelector('svg.lucide-triangle-alert')).toBeNull();
  },
};

/**
 * A toast can be swiped away up, left or right. A swipe closes it, and is
 * not a click.
 */
export const SwipeToDismiss: Story = {
  args: { clickable: true },
  play: async ({ args }) => {
    const notice = await findNotice(args.description);
    const words = within(notice).getByText(args.description);
    const { left, top, width, height } = words.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const drag = (distance: number) =>
      userEvent.pointer([
        { keys: '[MouseLeft>]', target: words, coords: { x, y } },
        { target: words, coords: { x, y: y - distance / 2 } },
        { target: words, coords: { x, y: y - distance } },
        { keys: '[/MouseLeft]', target: words, coords: { x, y: y - distance } },
      ]);

    // A drag too short to close the toast leaves it in place. The click that
    // follows it, where the pointer was released, is not the notice's.
    await drag(25);
    await expect(args.onClick).not.toHaveBeenCalled();
    await expect(notice).not.toHaveAttribute('data-ending-style');

    // A longer one closes it.
    await drag(90);
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    await expect(args.onClose).toHaveBeenCalledOnce();
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};

/**
 * A hint points at the Next button. It sits above the toolbar, clear of it,
 * and its border has the same width. It opens and closes in the same way as
 * a popover. It cannot be swiped. It closes with its close button, or with
 * Escape while focus is in it. Closing it moves focus to the button that it
 * points at.
 */
export const NextHint: Story = {
  args: {
    form: 'hint',
    variant: 'destructive',
    description: 'Name at least one person before you continue.',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const notice = await findNotice(args.description);
    await expectNamedOnceByWords(notice, args.description);
    const next = canvas.getByRole('button', { name: 'Next' });
    await waitFor(async () => {
      const toolbar = canvas.getByTestId('toolbar').getBoundingClientRect();
      await expect(notice.getBoundingClientRect().bottom).toBeLessThan(
        toolbar.top,
      );
    });
    await expect(notice).not.toContainElement(
      canvasElement.ownerDocument.activeElement as HTMLElement | null,
    );
    // The arrow's outline sits on the notice's border, as a popover's does:
    // 8px down to the outline, less half the border, measured from the
    // border's inner edge.
    const arrow = notice.querySelector<HTMLElement>('[data-side="top"]')!;
    const border = Number.parseFloat(
      getComputedStyle(arrow.parentElement!).borderBottomWidth,
    );
    await expect(border).toBeGreaterThan(0);
    await expect(getComputedStyle(arrow).bottom).toBe(
      `${String(-(8 + border / 2))}px`,
    );

    await userEvent.click(
      within(notice).getByRole('button', { name: 'Close' }),
    );
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    await expect(args.onClose).toHaveBeenCalledOnce();
    await expect(next).toHaveFocus();

    // Escape pressed elsewhere leaves the hint in place.
    await userEvent.click(
      canvas.getByRole('button', { name: 'Show the notice again' }),
    );
    const again = await findNotice(args.description);
    await userEvent.keyboard('{Escape}');
    await expect(again).toBeInTheDocument();
    await expect(args.onClose).toHaveBeenCalledOnce();

    // Escape pressed in the hint closes it.
    within(again).getByRole('button', { name: 'Close' }).focus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(again).not.toBeInTheDocument());
    await expect(args.onClose).toHaveBeenCalledTimes(2);
    await expect(next).toHaveFocus();
  },
};
