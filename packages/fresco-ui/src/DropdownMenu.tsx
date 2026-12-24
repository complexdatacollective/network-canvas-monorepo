'use client';

import { Menu } from '@base-ui/react/menu';
import { Check, CheckIcon, ChevronRight } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import * as React from 'react';

import { MenuScrollArea } from './MenuScrollArea';
import { ArrowSvg, BaseUISharedPopoverContainer } from './Popover';
import {
  POPOVER_ARROW_CLASS_NAME,
  POPOVER_ARROW_PADDING,
} from './popoverArrow';
import { type PopupSide, usePhysicalSide } from './popupSide';
import { useDrawnOnTopWhenOpened, usePortalContainer } from './PortalContainer';
import {
  dropdownItemVariants,
  proportionalLucideIconVariants,
} from './styles/controlVariants';
import { cx } from './utils/cva';

type DropdownMenuContextValue = {
  mounted: boolean;
  setMounted: (mounted: boolean) => void;
};

const DropdownMenuContext =
  React.createContext<DropdownMenuContextValue | null>(null);

function useDropdownMenuContext() {
  const context = React.useContext(DropdownMenuContext);
  if (!context) {
    throw new Error(
      'DropdownMenu components must be used within a DropdownMenu',
    );
  }
  return context;
}

/**
 * Moves the highlight that a menu opened from the keyboard starts on to its
 * checked radio item, so the choice in use is the one Enter keeps and the
 * one a screen reader announces first. Base UI starts on the first item.
 */
function useHighlightCheckedOnOpen(
  open: boolean,
  onItemHighlighted: React.ComponentPropsWithoutRef<
    typeof Menu.Root
  >['onItemHighlighted'],
) {
  // Set as the menu opens, and cleared by the first highlight after that.
  const awaiting = React.useRef(false);
  React.useLayoutEffect(() => {
    awaiting.current = open;
  }, [open]);

  return (
    ...[item, details]: Parameters<
      NonNullable<
        React.ComponentPropsWithoutRef<typeof Menu.Root>['onItemHighlighted']
      >
    >
  ) => {
    // The highlight a keyboard open starts with has no event of its own: an
    // arrow key or the pointer highlights an item the person chose.
    if (awaiting.current && item !== undefined) {
      awaiting.current = false;
      if (details.reason === 'none') {
        const checked = item
          .closest('[role="menu"]')
          ?.querySelector<HTMLElement>(
            '[role="menuitemradio"][aria-checked="true"]',
          );
        if (checked != null && checked !== item) checked.focus();
      }
    }
    onItemHighlighted?.(item, details);
  };
}

function DropdownMenu({
  children,
  onItemHighlighted,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.Root>) {
  const [mounted, setMounted] = React.useState(false);
  const open = props.open ?? mounted;
  const highlight = useHighlightCheckedOnOpen(open, onItemHighlighted);

  return (
    // A controlled menu shows its content whenever it is open, including when
    // opened by the caller rather than by its trigger.
    <DropdownMenuContext.Provider value={{ mounted: open, setMounted }}>
      <Menu.Root
        {...props}
        open={open}
        onItemHighlighted={highlight}
        onOpenChange={(next, event) => {
          setMounted(next);
          props.onOpenChange?.(next, event);
        }}
      >
        {children}
      </Menu.Root>
    </DropdownMenuContext.Provider>
  );
}

const DropdownMenuTrigger = Menu.Trigger;

const DropdownMenuGroup = Menu.Group;

/**
 * A menu is never taller than the room Base UI reports beside its trigger,
 * and `MenuScrollArea` scrolls the rest, so every item can be reached however
 * long the list.
 */
const MENU_HEIGHT_CLASS_NAME = 'flex max-h-(--available-height) flex-col';

/** Whether the nested menu around is open, for its content. */
const DropdownMenuSubContext = React.createContext<boolean | null>(null);

function DropdownMenuSub({
  onOpenChange,
  ...props
}: React.ComponentPropsWithoutRef<typeof Menu.SubmenuRoot>) {
  const [open, setOpen] = React.useState(props.defaultOpen ?? false);
  return (
    <DropdownMenuSubContext.Provider value={props.open ?? open}>
      <Menu.SubmenuRoot
        {...props}
        onOpenChange={(next, event) => {
          setOpen(next);
          onOpenChange?.(next, event);
        }}
      />
    </DropdownMenuSubContext.Provider>
  );
}

const DropdownMenuRadioGroup = Menu.RadioGroup;

const DropdownMenuSubTrigger = React.forwardRef<
  React.ElementRef<typeof Menu.SubmenuTrigger>,
  React.ComponentPropsWithoutRef<typeof Menu.SubmenuTrigger> & {
    inset?: boolean;
  }
>(({ className, inset, children, ...props }, ref) => (
  <Menu.SubmenuTrigger
    ref={ref}
    className={cx(dropdownItemVariants(), inset && 'ps-8', className)}
    {...props}
  >
    {children}
    {/* Base UI opens a nested menu on the `inline-end` side, so in RTL it
        arrives on the left and the cue has to point there too. A chevron is
        its own mirror image, so a half turn is the whole flip. */}
    <ChevronRight className="ms-auto size-4 rtl:rotate-180" />
  </Menu.SubmenuTrigger>
));
DropdownMenuSubTrigger.displayName = 'DropdownMenuSubTrigger';

const DropdownMenuSubContent = React.forwardRef<
  React.ElementRef<typeof Menu.Popup>,
  Omit<React.ComponentPropsWithoutRef<typeof Menu.Popup>, 'className'> & {
    className?: string;
    sideOffset?: number;
    keepMounted?: boolean;
  }
>(
  (
    { className, sideOffset = 8, keepMounted = true, children, ...props },
    ref,
  ) => {
    const { mounted } = useDropdownMenuContext();
    const subOpen = React.useContext(DropdownMenuSubContext);
    const portalContainer = usePortalContainer();
    const [portalNode, setPortalNode] = React.useState<HTMLDivElement | null>(
      null,
    );
    useDrawnOnTopWhenOpened(subOpen ?? mounted, portalNode);

    return (
      <Menu.Portal
        ref={setPortalNode}
        container={portalContainer ?? undefined}
        keepMounted={keepMounted}
      >
        <AnimatePresence>
          {mounted && (
            <Menu.Positioner
              className="z-3000"
              sideOffset={sideOffset}
              arrowPadding={POPOVER_ARROW_PADDING}
            >
              <Menu.Popup
                ref={ref}
                render={
                  <BaseUISharedPopoverContainer
                    className={cx(MENU_HEIGHT_CLASS_NAME, className)}
                  />
                }
                {...props}
              >
                <MenuScrollArea>{children}</MenuScrollArea>
              </Menu.Popup>
            </Menu.Positioner>
          )}
        </AnimatePresence>
      </Menu.Portal>
    );
  },
);
DropdownMenuSubContent.displayName = 'DropdownMenuSubContent';

const DropdownMenuContent = React.forwardRef<
  React.ElementRef<typeof Menu.Popup>,
  Omit<React.ComponentPropsWithoutRef<typeof Menu.Popup>, 'className'> & {
    className?: string;
    sideOffset?: number;
    side?: PopupSide;
    align?: 'start' | 'center' | 'end';
    keepMounted?: boolean;
    showArrow?: boolean;
    /** Positions the menu against this element instead of its trigger, for a
     * menu opened by the caller. */
    anchor?: React.ComponentPropsWithoutRef<typeof Menu.Positioner>['anchor'];
  }
>(
  (
    {
      className,
      sideOffset = 10,
      side = 'bottom',
      align = 'center',
      keepMounted = true,
      showArrow = true,
      anchor,
      children,
      ...props
    },
    ref,
  ) => {
    const { mounted } = useDropdownMenuContext();
    const portalContainer = usePortalContainer();
    const physicalSide = usePhysicalSide(side);
    const [portalNode, setPortalNode] = React.useState<HTMLDivElement | null>(
      null,
    );
    useDrawnOnTopWhenOpened(mounted, portalNode);

    return (
      <Menu.Portal
        ref={setPortalNode}
        container={portalContainer ?? undefined}
        keepMounted={keepMounted}
      >
        <AnimatePresence>
          {mounted && (
            <Menu.Positioner
              className="z-3000"
              sideOffset={sideOffset}
              side={physicalSide}
              align={align}
              anchor={anchor}
              arrowPadding={POPOVER_ARROW_PADDING}
            >
              <Menu.Popup
                ref={ref}
                render={
                  <BaseUISharedPopoverContainer
                    className={cx(MENU_HEIGHT_CLASS_NAME, className)}
                    arrow={
                      showArrow && (
                        <Menu.Arrow className={POPOVER_ARROW_CLASS_NAME}>
                          <ArrowSvg />
                        </Menu.Arrow>
                      )
                    }
                  />
                }
                {...props}
              >
                <MenuScrollArea>{children}</MenuScrollArea>
              </Menu.Popup>
            </Menu.Positioner>
          )}
        </AnimatePresence>
      </Menu.Portal>
    );
  },
);
DropdownMenuContent.displayName = 'DropdownMenuContent';

const DropdownMenuItem = React.forwardRef<
  React.ElementRef<typeof Menu.Item>,
  React.ComponentPropsWithoutRef<typeof Menu.Item> & {
    icon?: React.ReactNode;
  }
>(({ className, icon, children, ...props }, ref) => (
  <Menu.Item
    ref={ref}
    className={cx(
      dropdownItemVariants(),
      proportionalLucideIconVariants(),
      'flex items-center gap-2 px-4',
      className,
    )}
    {...props}
  >
    {icon}
    {children}
  </Menu.Item>
));
DropdownMenuItem.displayName = 'DropdownMenuItem';

const DropdownMenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof Menu.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof Menu.CheckboxItem>
>(({ className, children, ...props }, ref) => (
  <Menu.CheckboxItem
    ref={ref}
    className={cx(dropdownItemVariants(), 'relative ps-8 pe-2', className)}
    {...props}
  >
    <span className="absolute inset-s-2 flex size-3.5 items-center justify-center">
      <Menu.CheckboxItemIndicator>
        <Check />
      </Menu.CheckboxItemIndicator>
    </span>
    {children}
  </Menu.CheckboxItem>
));
DropdownMenuCheckboxItem.displayName = 'DropdownMenuCheckboxItem';

const DropdownMenuRadioItem = React.forwardRef<
  React.ElementRef<typeof Menu.RadioItem>,
  React.ComponentPropsWithoutRef<typeof Menu.RadioItem> & {
    inset?: boolean;
    icon?: React.ReactNode;
  }
>(({ className, children, icon, ...props }, ref) => (
  <Menu.RadioItem
    ref={ref}
    className={cx(dropdownItemVariants(), 'flex items-center px-4', className)}
    {...props}
  >
    <Menu.RadioItemIndicator
      keepMounted
      className={cx(
        proportionalLucideIconVariants(),
        'flex items-center justify-center',
        // The default tick is kept mounted so every item reserves its space,
        // and only the checked item shows it. A custom icon describes its
        // option (a sort direction, a theme), so every item shows its own;
        // the checked item is marked by its highlight instead.
        icon === undefined && 'data-unchecked:invisible',
      )}
    >
      {icon === undefined ? <CheckIcon /> : icon}
    </Menu.RadioItemIndicator>
    {children}
  </Menu.RadioItem>
));
DropdownMenuRadioItem.displayName = 'DropdownMenuRadioItem';

const DropdownMenuLabel = React.forwardRef<
  React.ElementRef<typeof Menu.GroupLabel>,
  React.ComponentPropsWithoutRef<typeof Menu.GroupLabel> & {
    inset?: boolean;
  }
>(({ className, inset, ...props }, ref) => (
  <Menu.GroupLabel
    ref={ref}
    className={cx(
      'px-2 py-1.5 text-sm font-semibold',
      inset && 'ps-8',
      className,
    )}
    {...props}
  />
));
DropdownMenuLabel.displayName = 'DropdownMenuLabel';

/**
 * The line between two groups of a menu. Exported for a list that looks like
 * a menu without being one, such as the rich text editor's Insert menu at the
 * caret, which is a listbox.
 */
export const menuSeparatorClasses =
  'mx-auto my-1 h-px w-full rounded bg-current/20';

const DropdownMenuSeparator = React.forwardRef<
  React.ElementRef<typeof Menu.Separator>,
  React.ComponentPropsWithoutRef<typeof Menu.Separator>
>(({ className, ...props }, ref) => (
  <Menu.Separator
    ref={ref}
    className={cx(menuSeparatorClasses, className)}
    {...props}
  />
));
DropdownMenuSeparator.displayName = 'DropdownMenuSeparator';

const DropdownMenuShortcut = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) => {
  return (
    <span
      className={cx('ms-auto text-xs tracking-widest opacity-60', className)}
      {...props}
    />
  );
};
DropdownMenuShortcut.displayName = 'DropdownMenuShortcut';

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
};
