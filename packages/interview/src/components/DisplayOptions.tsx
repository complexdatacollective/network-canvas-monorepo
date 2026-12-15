'use client';

import { Popover } from '@base-ui/react/popover';
import { ALargeSmall, Languages } from 'lucide-react';
import { type Ref, useId, useMemo, useState } from 'react';

import { AppMessage } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import RadioGroupField from '@codaco/fresco-ui/form/fields/RadioGroup';
import {
  ArrowSvg,
  BaseUISharedPopoverContainer,
} from '@codaco/fresco-ui/Popover';
import {
  POPOVER_ARROW_CLASS_NAME,
  POPOVER_ARROW_PADDING,
} from '@codaco/fresco-ui/popoverArrow';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import SegmentedSwitcherField from '@codaco/fresco-ui/SegmentedSwitcherField';

import { navigationMessages as messages } from '../i18n/navigationMessages';
import { useProtocolLocale } from '../localization/ProtocolLocalizationProvider';
import { useContentFormat } from '../localization/useContentFormat';
import SessionControl from './SessionControl';

/**
 * The interview's languages, each in its own name, as the Language Chooser
 * stage offers them.
 */
function LanguageChoice() {
  const { locale, options, setLocale } = useProtocolLocale();
  return (
    <UnconnectedField
      name="language"
      label={<AppMessage message={messages.language} />}
      component={RadioGroupField}
      options={options.map((option) => ({
        value: option.locale,
        label: {
          text: option.label,
          lang: option.locale,
          dir: option.direction,
        },
      }))}
      value={locale}
      onChange={(next) => {
        if (typeof next === 'string') setLocale(next);
      }}
    />
  );
}

type TextSizeOptions = {
  /** The sizes to offer, as multipliers of the interview's own text size. */
  scales: readonly number[];
  value: number;
  onChange: (scale: number) => void;
};

type DisplayOptionsChoiceOptions = {
  /** Offer the text sizes, when the host lets the participant change it. */
  textSize?: TextSizeOptions;
  /** Offer the interview's languages, when the protocol has more than one. */
  showLanguages: boolean;
};

/**
 * The display options that the session's Display options button opens: the
 * text size, when the host lets the participant change it, and the interview
 * language, when the protocol has more than one, each as a field.
 *
 * The popup is rendered apart from its button and reached through `handle`.
 */
export function useDisplayOptions({
  textSize,
  showLanguages,
}: DisplayOptionsChoiceOptions) {
  const [handle] = useState(() => Popover.createHandle());
  const portalContainer = usePortalContainer();
  const nameId = useId();

  // Each size is named as a percentage, written as the interview's language
  // writes one ("110 %" in French).
  const { formatPercent } = useContentFormat();
  const scales = textSize?.scales;
  const sizes = useMemo(
    () =>
      scales?.map((scale) => ({
        value: String(scale),
        label: formatPercent(scale),
      })) ?? [],
    [formatPercent, scales],
  );

  const shown = !!textSize || showLanguages;

  return {
    shown,
    handle,
    // With one language, the options are the text size alone, and the button
    // says so.
    icon: showLanguages ? <Languages /> : <ALargeSmall />,
    popover: shown && (
      <Popover.Root handle={handle}>
        <Popover.Portal container={portalContainer ?? undefined}>
          <Popover.Positioner
            className="z-3000"
            side="bottom"
            align="start"
            sideOffset={10}
            collisionPadding={12}
            arrowPadding={POPOVER_ARROW_PADDING}
          >
            <Popover.Popup
              aria-labelledby={nameId}
              render={
                <BaseUISharedPopoverContainer
                  spacing="sm"
                  animation="enter"
                  className="flex w-max max-w-(--available-width) flex-col"
                  arrow={
                    <Popover.Arrow className={POPOVER_ARROW_CLASS_NAME}>
                      <ArrowSvg />
                    </Popover.Arrow>
                  }
                />
              }
            >
              {/* The popup's own name is English, marked as English inside an
                  interview in another language. */}
              <span id={nameId} hidden lang="en">
                {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                {'Display options'}
              </span>
              {textSize && (
                <UnconnectedField
                  name="textSize"
                  label={<AppMessage message={messages.textSize} />}
                  component={SegmentedSwitcherField}
                  options={sizes}
                  value={String(textSize.value)}
                  onChange={(next) => textSize.onChange(Number(next))}
                />
              )}
              {showLanguages && <LanguageChoice />}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
  };
}

type DisplayOptionsButtonProps = {
  /** The shell's element, for `AnimatePresence`. */
  ref?: Ref<HTMLDivElement>;
  options: ReturnType<typeof useDisplayOptions>;
};

/** The Display options button, a session control beside Exit. */
export default function DisplayOptionsButton({
  ref,
  options,
}: DisplayOptionsButtonProps) {
  return (
    <SessionControl ref={ref}>
      <Popover.Trigger
        handle={options.handle}
        render={
          <IconButton
            variant="text"
            icon={options.icon}
            aria-label="Display options"
            lang="en"
            data-testid="display-options-button"
          />
        }
      />
    </SessionControl>
  );
}
