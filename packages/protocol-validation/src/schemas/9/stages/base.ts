import { z } from 'zod';

import { holdsLineBreak } from '@codaco/shared-consts';

import { isBlankText } from '../../../localization/blankText.ts';
import { SkipLogicSchema } from '../common/index.ts';
import { ConditionsSchema } from '../conditions.ts';
import { FunctionsSchema } from '../functions.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

/**
 * The most characters a stage's name may have. A name is shown in narrow
 * places, such as Architect's timeline and the interview's stage menu. It is
 * measured as JavaScript measures a string's length (UTF-16 code units, so
 * most emoji count as two).
 */
export const STAGE_LABEL_MAX_LENGTH = 100;

/** The rule `STAGE_LABEL_MAX_LENGTH` names, as a refused name's issue carries it. */
export const STAGE_LABEL_TOO_LONG = 'stageLabelTooLong';

/**
 * A stage's name: one plain string, the same in every language, that is not
 * blank, has no line break, and is not too long to show. `mayBeEmpty` lets it
 * be the empty string, for a stage whose name no one may need.
 */
export const stageLabel = ({ mayBeEmpty = false } = {}) =>
  (mayBeEmpty ? z.string() : z.string().min(1)).superRefine((text, ctx) => {
    if (text !== '' && isBlankText(text)) {
      ctx.addIssue({
        code: 'custom',
        message: 'A stage name cannot be blank.',
      });
    }
    if (holdsLineBreak(text)) {
      ctx.addIssue({
        code: 'custom',
        message: 'A stage name cannot contain a line break.',
      });
    }
    if (text.length > STAGE_LABEL_MAX_LENGTH) {
      ctx.addIssue({
        code: 'custom',
        message: `Stage name "${text}" is ${text.length} characters long, but a stage name may be at most ${STAGE_LABEL_MAX_LENGTH}.`,
        params: {
          rule: STAGE_LABEL_TOO_LONG,
          max: STAGE_LABEL_MAX_LENGTH,
          text,
        },
      });
    }
  });

/**
 * Base schema for all stages.
 */
export const baseStageSchema = z.strictObject({
  id: protocolObjectId('stage'),
  // `interviewScript` is authoring guidance and is never shown to a
  // participant. `label` is the stage's name, which the researcher gives it to
  // tell the stages apart. It is not translated: the places that show it, such
  // as Architect's timeline and the interview's stages menu, are for the
  // researcher and the interviewer rather than the participant. It is
  // required and must say something, so it cannot be silently dropped or left
  // blank (#663), and it is held to the length a name can be shown at
  // (`STAGE_LABEL_MAX_LENGTH`).
  interviewScript: z.string().optional(),
  label: stageLabel(),
  skipLogic: SkipLogicSchema.optional(),
  // The conditions the stage's text chooses its wording by (see
  // `conditions.ts`); text names one by `condition_<id>` (see
  // `dynamic-values.ts`).
  conditions: ConditionsSchema.optional(),
  // The uses of functions that the stage's text shows, its rules compare and
  // its sort rules sort by (see `functions.ts`); text names one by
  // `function_<id>`, and a rule or a sort rule by its id.
  functions: FunctionsSchema.optional(),
});
