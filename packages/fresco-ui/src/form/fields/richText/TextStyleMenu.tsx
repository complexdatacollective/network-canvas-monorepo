'use client';

import { ChevronDown } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../../../DropdownMenu';
import { headingVariants } from '../../../typography/Heading';
import { paragraphVariants } from '../../../typography/Paragraph';
import type { CaretPlace } from './caretPlace';
import { ToolbarButton } from './EditorToolbar';
import { toolbarMessages } from './toolbarMessages';
import { TOOLBAR_MENU_PLACE, useMenuOverText } from './useMenuOverText';

const messages = defineMessages({
  textStyleParagraph: {
    id: 'frescoUi.richTextEditor.textStyleParagraph',
    defaultMessage: 'Paragraph',
    description:
      'Choice in the rich text editor toolbar’s list of text styles, and what the list shows while the line the caret is in is ordinary text rather than a heading.',
  },
  textStyleHeading: {
    id: 'frescoUi.richTextEditor.textStyleHeading',
    defaultMessage: 'Heading {level}',
    description:
      'Choice in the rich text editor toolbar’s list of text styles, and what the list shows while the line the caret is in is a heading. {level} is the heading’s level, a number from 1 (the largest) to 4.',
  },
  textStyleQuestion: {
    id: 'frescoUi.richTextEditor.textStyleQuestion',
    defaultMessage: 'Question',
    description:
      'What the rich text editor toolbar’s text style control shows while the caret is in the question of a form field, whose text style cannot be changed.',
  },
  textStyleHint: {
    id: 'frescoUi.richTextEditor.textStyleHint',
    defaultMessage: 'Hint',
    description:
      'What the rich text editor toolbar’s text style control shows while the caret is in the hint of a form field, whose text style cannot be changed.',
  },
});

/** A level of heading the editor can make. */
export type HeadingLevel = 1 | 2 | 3 | 4;

/** What kind of block a line is: a paragraph, or a heading of one level. */
type TextStyle = 'paragraph' | HeadingLevel;

// Each style as the list of text styles shows it: its name set the way a line
// of that style is set in the text, so the list shows how large each one is.
// Without the space a paragraph or heading keeps around it among others.
const TEXT_STYLE_SAMPLES: Readonly<Record<TextStyle, string>> = {
  paragraph: paragraphVariants({ margin: 'none' }),
  1: headingVariants({ level: 'h1', margin: 'none' }),
  2: headingVariants({ level: 'h2', margin: 'none' }),
  3: headingVariants({ level: 'h3', margin: 'none' }),
  4: headingVariants({ level: 'h4', margin: 'none' }),
};

/**
 * What kind of block the line is: a paragraph, or a heading of one level.
 * One of several, so it is chosen from a list that also says which it is
 * now, rather than from a button for each.
 */
export function TextStyleMenu({
  levels,
  active,
  place,
  unavailable,
  onPick,
}: Readonly<{
  /** The levels of heading the field allows, besides a paragraph. */
  levels: readonly HeadingLevel[];
  /**
   * The line's heading level, or `undefined` for a paragraph. It may be a
   * level that `levels` does not offer, in text written before the field's
   * levels were limited or outside the editor.
   */
  active: HeadingLevel | undefined;
  /** Where the caret is: a question or a hint is named as what it is. */
  place: CaretPlace;
  /** Nothing can be chosen: the list is closed, and its control disabled. */
  unavailable: boolean;
  /**
   * Makes the line a heading of `level`, or a paragraph for `undefined`.
   * Answers whether it did: one asked as the field stops being editable does
   * nothing, and the list then leaves focus to go where it would have gone.
   */
  onPick: (level: HeadingLevel | undefined) => boolean;
}>) {
  const intl = useAppIntl();
  const { pick, finalFocus, ...menu } = useMenuOverText(unavailable);

  const labelOf = (style: TextStyle) =>
    style === 'paragraph'
      ? intl.formatMessage(messages.textStyleParagraph)
      : intl.formatMessage(messages.textStyleHeading, { level: style });
  const styles: readonly { value: TextStyle; label: string }[] = [
    'paragraph' as const,
    ...levels,
  ].map((value) => ({ value, label: labelOf(value) }));
  // The line's style is named even when the field no longer offers it, such
  // as a larger heading than the field allows, which validation reports: the
  // control says what the line is, not what it could be made.
  const current: TextStyle = active ?? 'paragraph';
  const isFieldText = place === 'question' || place === 'hint';
  const shown =
    place === 'question'
      ? intl.formatMessage(messages.textStyleQuestion)
      : place === 'hint'
        ? intl.formatMessage(messages.textStyleHint)
        : labelOf(current);

  return (
    <DropdownMenu {...menu}>
      <DropdownMenuTrigger
        disabled={unavailable}
        render={
          // As wide whichever style it names, so the controls after it stay
          // where they are.
          <ToolbarButton
            look="labelled"
            className="w-36 min-w-0 gap-1 px-3 [&>.lucide]:size-4"
            disabled={unavailable}
            tip={{
              name: intl.formatMessage(toolbarMessages.textStyle),
              ...(unavailable && {
                reason: intl.formatMessage(toolbarMessages.textStyleNotHere, {
                  place,
                }),
              }),
            }}
          />
        }
      >
        <span className="sr-only" lang="en">
          {'Text style:'}
        </span>{' '}
        {/* The style's name is the interface's words, as every labelled
            control's are (`ToolbarControl`). */}
        <span className="text-match-parent min-w-0 flex-1 truncate">
          {shown}
        </span>
        {!isFieldText && <ChevronDown aria-hidden />}
      </DropdownMenuTrigger>
      <DropdownMenuContent {...TOOLBAR_MENU_PLACE} finalFocus={finalFocus}>
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(value: unknown) => {
            const level = levels.find((each) => each === value);
            if (level === undefined && value !== 'paragraph') return;
            pick(() => onPick(level));
          }}
        >
          {styles.map((style) => (
            <DropdownMenuRadioItem
              key={style.value}
              value={style.value}
              // One choice, made and done with: unlike a set of switches, the
              // list has nothing more to offer once it is made.
              closeOnClick
            >
              <span className={TEXT_STYLE_SAMPLES[style.value]}>
                {style.label}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
