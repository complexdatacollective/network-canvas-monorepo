import { modIsCommand } from './sectionBlocks';

/** Each modifier as it is shown on Apple's platforms, elsewhere, and to ARIA. */
const MODIFIERS: Readonly<
  Record<string, Readonly<{ apple: string; other: string; aria: string }>>
> = {
  Shift: { apple: '⇧', other: 'Shift', aria: 'Shift' },
  Alt: { apple: '⌥', other: 'Alt', aria: 'Alt' },
};

const modifierOf = (part: string) =>
  part === 'Mod'
    ? {
        apple: '⌘',
        other: 'Ctrl',
        aria: modIsCommand() ? 'Meta' : 'Control',
      }
    : MODIFIERS[part];

/**
 * A shortcut, named as the editor's keymaps name it (`Mod-Shift-7`), as it is
 * shown to the researcher: `⌘⇧7` on Apple's platforms, `Ctrl+Shift+7`
 * elsewhere.
 */
export const shownShortcut = (shortcut: string): string => {
  const apple = modIsCommand();
  return shortcut
    .split('-')
    .map((part) => {
      const modifier = modifierOf(part);
      if (modifier === undefined) return part.toUpperCase();
      return apple ? modifier.apple : modifier.other;
    })
    .join(apple ? '' : '+');
};

/** The same shortcut as `aria-keyshortcuts` names it: `Meta+Shift+7`. */
export const ariaShortcut = (shortcut: string): string =>
  shortcut
    .split('-')
    .map((part) => modifierOf(part)?.aria ?? part.toUpperCase())
    .join('+');
