import { z } from 'zod';

import { toCanonicalText } from './canonical-text.ts';
import { hasXmlIllegalCharacters } from './xml-characters.ts';

// Unicode category Cc: U+0000–U+001F and U+007F–U+009F.
const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * The rule for a name a researcher types: an entity type's name, a variable's
 * name, an option's value. Any script, spaces and punctuation are allowed.
 *
 * What it refuses is everything XML 1.0 cannot carry (`xml-characters.ts`),
 * plus every Cc control, tab and line breaks included, so a valid name is
 * written into a GraphML attribute value unchanged: a parser normalises tab
 * and line breaks in attribute values to spaces. Leading or trailing
 * whitespace and non-NFC spellings are refused rather than repaired; editors
 * apply `normalizeCodebookName` as the name is written.
 */
export const CodebookNameSchema = z
  .string()
  .min(1, { message: 'A name cannot be empty' })
  .refine((value) => value === value.trim(), {
    message: 'A name cannot start or end with whitespace',
  })
  .refine((value) => value === value.normalize('NFC'), {
    message: 'A name must be in Unicode normalization form C (NFC)',
  })
  .refine((value) => value.isWellFormed(), {
    message: 'A name cannot contain a lone surrogate',
  })
  .refine(
    // A lone surrogate has its own message above, so it is set aside here:
    // what is left of XML's set is the C0 controls, U+FFFE and U+FFFF.
    (value) =>
      !CONTROL_CHARACTER.test(value) &&
      !hasXmlIllegalCharacters(value.toWellFormed()),
    { message: 'A name cannot contain control characters, U+FFFE or U+FFFF' },
  );

/** The form a typed name is stored in: NFC, then trimmed. */
export const normalizeCodebookName = (value: string): string =>
  toCanonicalText(value).trim();
