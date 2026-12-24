import type { Meta, StoryObj } from '@storybook/react-vite';
import { Copy, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { type SyntheticEvent, useRef, useState } from 'react';
import { expect, fireEvent, screen, userEvent, waitFor } from 'storybook/test';

import { IconButton } from './Button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  openContextMenuAt,
} from './ContextMenu';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from './DropdownMenu';
import { awaitPassiveEffects } from './storybook-support/awaitPassiveEffects';

type StageCopy = {
  menu: string;
  more: (stage: string) => string;
  edit: string;
  duplicate: string;
  insert: string;
  before: string;
  after: string;
  remove: string;
  hint: string;
  stages: readonly string[];
};

const ENGLISH: StageCopy = {
  menu: 'Stage actions',
  more: (stage) => `More actions for ${stage}`,
  edit: 'Edit stage',
  duplicate: 'Duplicate',
  insert: 'Insert a stage',
  before: 'Before this stage',
  after: 'After this stage',
  remove: 'Delete stage',
  hint: 'Right click a stage, or press Shift+F10.',
  stages: ['Welcome', 'Consent', 'People you know'],
};

const ARABIC: StageCopy = {
  menu: 'إجراءات المرحلة',
  more: (stage) => `المزيد من الإجراءات: ${stage}`,
  edit: 'تعديل المرحلة',
  duplicate: 'تكرار',
  insert: 'إدراج مرحلة',
  before: 'قبل هذه المرحلة',
  after: 'بعد هذه المرحلة',
  remove: 'حذف المرحلة',
  hint: 'انقر بزر الفأرة الأيمن على مرحلة، أو اضغط Shift+F10.',
  stages: ['مرحبًا', 'الموافقة', 'أشخاص تعرفهم'],
};

function StageList({ copy }: { copy: StageCopy }) {
  const [chosen, setChosen] = useState<string>();
  const pressed = useRef<string | undefined>(undefined);

  // Both ways that a press begins: a long press may send no `contextmenu`.
  const rememberStage = ({ target }: SyntheticEvent) => {
    pressed.current =
      target instanceof Element
        ? target.closest<HTMLElement>('[data-stage]')?.dataset.stage
        : undefined;
  };
  const choose = (action: string) => () =>
    setChosen(`${action}: ${pressed.current ?? ''}`);

  return (
    <div className="flex w-96 max-w-full flex-col gap-4">
      <ContextMenu>
        <ContextMenuTrigger
          onContextMenuCapture={rememberStage}
          onTouchStartCapture={rememberStage}
          onKeyDown={(event) => {
            if (event.key !== 'F10' || !event.shiftKey) return;
            if (!(event.target instanceof Element)) return;
            event.preventDefault();
            openContextMenuAt(event.target);
          }}
        >
          <ul className="flex flex-col gap-2">
            {copy.stages.map((stage) => (
              <li
                key={stage}
                data-stage={stage}
                className="bg-surface-1 text-surface-1-contrast flex items-center gap-2 rounded-sm p-2"
              >
                <button
                  type="button"
                  className="focusable min-h-10 flex-1 rounded-sm px-2 text-start"
                >
                  {stage}
                </button>
                <IconButton
                  variant="text"
                  icon={<Ellipsis />}
                  aria-label={copy.more(stage)}
                  aria-haspopup="menu"
                  onClick={(event) => openContextMenuAt(event.currentTarget)}
                />
              </li>
            ))}
          </ul>
        </ContextMenuTrigger>
        <ContextMenuContent aria-label={copy.menu}>
          <DropdownMenuItem icon={<Pencil />} onClick={choose(copy.edit)}>
            {copy.edit}
          </DropdownMenuItem>
          <DropdownMenuItem icon={<Copy />} onClick={choose(copy.duplicate)}>
            {copy.duplicate}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{copy.insert}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onClick={choose(copy.before)}>
                {copy.before}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={choose(copy.after)}>
                {copy.after}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={<Trash2 />} onClick={choose(copy.remove)}>
            {copy.remove}
          </DropdownMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <output className="min-h-6 text-sm">{chosen ?? copy.hint}</output>
    </div>
  );
}

const meta = {
  title: 'Components/ContextMenu',
  component: StageList,
  args: { copy: ENGLISH },
  argTypes: { copy: { table: { disable: true } } },
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component: `A menu of what can be done to the thing under the pointer. A right click and a long press open it. \`openContextMenuAt\` opens it from a "More actions" button and from the keyboard: a browser sends \`contextmenu\` for Shift+F10 on Windows and Linux, and never on macOS, so listen for the keys as well.

Compose it from \`ContextMenu\`, \`ContextMenuTrigger\` (the area) and \`ContextMenuContent\` (the menu, which needs an \`aria-label\`), and put the parts of \`DropdownMenu\` in it: \`DropdownMenuItem\`, \`DropdownMenuSeparator\`, \`DropdownMenuSub\` and the rest.

When one trigger surrounds several things, find the one that was pressed in both \`onContextMenuCapture\` and \`onTouchStartCapture\`. Focus returns to the control that was pressed.

Every action in a context menu must also be available somewhere else, because speech and touch users may have no way to open one.`,
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageList>;

export default meta;
type Story = StoryObj<typeof meta>;

const rightClickMiddle = async (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  const place = { x: left + width / 2, y: top + height / 2 };
  await fireEvent.contextMenu(element, {
    button: 2,
    clientX: place.x,
    clientY: place.y,
  });
  return place;
};

/** The open menu's box, once it has come to rest. */
const settledBox = async (name: string) => {
  const menu = await screen.findByRole('menu', { name });
  await waitFor(() => expect(getComputedStyle(menu).opacity).toBe('1'));
  await Promise.all(
    menu.getAnimations({ subtree: true }).map(({ finished }) => finished),
  );
  return menu.getBoundingClientRect();
};

export const Default: Story = {
  play: async ({ canvas }) => {
    await awaitPassiveEffects();
    const consent = canvas.getByRole('button', { name: 'Consent' });
    const place = await rightClickMiddle(consent);

    const box = await settledBox('Stage actions');
    await expect(Math.abs(box.left - place.x)).toBeLessThan(12);
    await expect(Math.abs(box.top - place.y)).toBeLessThan(12);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(consent).toHaveFocus());
  },
};

export const FromMoreActions: Story = {
  play: async ({ canvas }) => {
    await awaitPassiveEffects();
    const more = canvas.getByRole('button', {
      name: 'More actions for Welcome',
    });
    more.focus();
    await userEvent.keyboard('{Enter}');

    const box = await settledBox('Stage actions');
    await expect(box.top).toBeGreaterThanOrEqual(
      more.getBoundingClientRect().bottom - 8,
    );
    await waitFor(() =>
      expect(screen.getByRole('menu')).toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      ),
    );
    await userEvent.keyboard('dup');
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toHaveFocus(),
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(more).toHaveFocus());
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Duplicate: Welcome',
    );
  },
};

export const RightToLeft: Story = {
  globals: { appDirection: 'rtl' },
  args: { copy: ARABIC },
  play: async ({ canvas }) => {
    await awaitPassiveEffects();
    await expect(document.documentElement.dir).toBe('rtl');
    const place = await rightClickMiddle(
      canvas.getByRole('button', { name: 'الموافقة' }),
    );

    const box = await settledBox('إجراءات المرحلة');
    await expect(Math.abs(box.right - place.x)).toBeLessThan(12);

    const insert = screen.getByRole('menuitem', { name: 'إدراج مرحلة' });
    await userEvent.click(insert);
    const before = await screen.findByRole('menuitem', {
      name: 'قبل هذه المرحلة',
    });
    const submenu = before.closest('[data-side]');
    await waitFor(() =>
      expect(submenu).toHaveAttribute('data-side', 'inline-end'),
    );
    await expect(submenu!.getBoundingClientRect().right).toBeLessThanOrEqual(
      insert.getBoundingClientRect().left,
    );
  },
};
