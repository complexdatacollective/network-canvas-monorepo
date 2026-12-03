'use client';

import { Popover } from '@base-ui/react/popover';
import { ALargeSmall } from 'lucide-react';
import { type Ref, useId, useMemo, useState } from 'react';

import {
  ArrowSvg,
  BaseUISharedPopoverContainer,
} from '@codaco/fresco-ui/Popover';
import {
  POPOVER_ARROW_CLASS_NAME,
  POPOVER_ARROW_PADDING,
} from '@codaco/fresco-ui/popoverArrow';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import SegmentedSwitcher from '@codaco/fresco-ui/SegmentedSwitcher';
import {
  defineToolbarChild,
  ToolbarIconButton,
} from '@codaco/fresco-ui/SegmentedToolbar';

import { useContentFormat } from '../localization/useContentFormat';

type TextSizeChoiceOptions = {
  /** The sizes to offer, as multipliers of the interview's own text size. */
  scales: readonly number[];
  value: number;
  onChange: (scale: number) => void;
};

/**
 * The choice of sizes that the navigation's text size button opens. The popup
 * is the switcher's track: one pill-shaped surface, bordered once, with the
 * sizes inside it, rather than a switcher drawn inside a padded popover. The
 * button names the choice, so the popup shows no label of its own.
 *
 * The popup is rendered outside the toolbar and reached through `handle`.
 * Inside it, the switcher would join the toolbar's own arrow-key focus
 * instead of keeping its own.
 */
export function useTextSizeChoice({
  scales,
  value,
  onChange,
}: TextSizeChoiceOptions) {
  const [handle] = useState(() => Popover.createHandle());
  const portalContainer = usePortalContainer();
  const nameId = useId();

  // Each size is named as a percentage, written as the interview's language
  // writes one ("110 %" in French).
  const { formatPercent } = useContentFormat();
  const options = useMemo(
    () =>
      scales.map((scale) => ({
        value: String(scale),
        label: formatPercent(scale),
      })),
    [formatPercent, scales],
  );

  return {
    handle,
    popover: (
      <Popover.Root handle={handle}>
        <Popover.Portal container={portalContainer ?? undefined}>
          <Popover.Positioner
            className="z-3000"
            side="top"
            align="center"
            sideOffset={10}
            collisionPadding={12}
            arrowPadding={POPOVER_ARROW_PADDING}
          >
            <Popover.Popup
              aria-labelledby={nameId}
              render={
                <BaseUISharedPopoverContainer
                  spacing="none"
                  animation="enter"
                  className="rounded-full"
                  arrow={
                    <Popover.Arrow className={POPOVER_ARROW_CLASS_NAME}>
                      <ArrowSvg />
                    </Popover.Arrow>
                  }
                />
              }
            >
              {/* The popup and the choice share an English name, marked as
                  English inside an interview in another language. */}
              <span id={nameId} hidden lang="en">
                {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                {'Text size'}
              </span>
              <SegmentedSwitcher
                variant="plain"
                aria-labelledby={nameId}
                options={options}
                value={String(value)}
                onValueChange={(next) => onChange(Number(next))}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
  };
}

type TextSizeControlProps = {
  ref?: Ref<HTMLButtonElement>;
  /** The handle from `useTextSizeChoice`, which opens its popup. */
  handle: ReturnType<typeof useTextSizeChoice>['handle'];
};

/** The navigation toolbar's text size button. */
const TextSizeControl = defineToolbarChild(function TextSizeControl({
  ref,
  handle,
}: TextSizeControlProps) {
  return (
    <Popover.Trigger
      handle={handle}
      render={
        <ToolbarIconButton
          ref={ref}
          icon={<ALargeSmall />}
          aria-label="Text size"
          tooltip={false}
          data-testid="text-size-button"
        />
      }
    />
  );
});

export default TextSizeControl;
