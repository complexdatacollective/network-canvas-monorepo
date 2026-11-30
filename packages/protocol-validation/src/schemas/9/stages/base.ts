import { z } from 'zod';

import {
  findMessageSyntaxProblem,
  messageText,
} from '../../../localization/messageSyntax.ts';
import { SkipLogicSchema } from '../common/index.ts';
import { ConditionsSchema } from '../conditions.ts';
import { DynamicAttributesSchema } from '../dynamic-attributes.ts';
import { FunctionsSchema } from '../functions.ts';
import { localizedString, nonBlankText } from '../localized-string.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

/**
 * The most characters a stage's name may have in any language. A name is
 * shown in narrow places, such as Architect's timeline and the interview's
 * stage menu. What is counted is the text a reader sees, not how it is
 * stored: the name's message with its quoting removed (`messageText`, so
 * `'{'` counts as one character), measured as JavaScript measures a string's
 * length (UTF-16 code units, so most emoji count as two).
 */
export const STAGE_LABEL_MAX_LENGTH = 100;

/** The rule `STAGE_LABEL_MAX_LENGTH` names, as a refused name's issue carries it. */
export const STAGE_LABEL_TOO_LONG = 'stageLabelTooLong';

/** One translation of a stage's name: some text, and not too long to show. */
export const stageLabelText = () =>
  nonBlankText().superRefine((message, ctx) => {
    // A name that is not plain text is refused for that, and has no length a
    // reader would see.
    if (findMessageSyntaxProblem(message) !== undefined) return;
    const text = messageText(message);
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
  // participant. `label` is: the interview's stages menu lists it. It is
  // required, and every translation must say something, so it cannot be
  // silently dropped or left blank (#663): the interview has no name of its own
  // to show in its place. Every translation is held to the length a name can
  // be shown at (`STAGE_LABEL_MAX_LENGTH`).
  interviewScript: z.string().optional(),
  label: localizedString(stageLabelText(), {
    format: 'plain',
    lines: 'single',
  }),
  skipLogic: SkipLogicSchema.optional(),
  // The conditions the stage's text chooses its wording by (see
  // `conditions.ts`); text names one by `condition_<id>` (see
  // `dynamic-values.ts`).
  conditions: ConditionsSchema.optional(),
  // The uses of functions the stage's text shows and its conditions compare
  // (see `functions.ts`); text names one by `function_<id>`.
  functions: FunctionsSchema.optional(),
  // LEGACY(W3-E): the stage's own dynamic attributes (see
  // `dynamic-attributes.ts`); text names one by `dynamic_<id>`. Dynamic
  // attributes belong to codebook entity types.
  dynamicAttributes: DynamicAttributesSchema.optional(),
});
