import { z } from 'zod';

import { entityAttributeReference } from '../entity-attribute-reference.ts';
import {
  localizedString,
  nonBlankText,
  type TextHeadingLevel,
} from '../localized-string.ts';
import { protocolObjectId } from '../protocol-object-id.ts';

export const FormFieldSchema = z.strictObject({
  id: protocolObjectId('formField'),
  variable: entityAttributeReference({
    subject: 'stageSubject',
    usage: 'validatedAttribute',
  }),
  // The text captioning the field. Every translation must say something: the
  // interview has no other caption to show, because the codebook variable's
  // own label is plain text that is never translated.
  prompt: localizedString(
    nonBlankText(),
    { format: 'markdown', lines: 'single' },
    {
      dynamicValues: 'formField',
    },
  ),
  hint: localizedString(
    nonBlankText(),
    { format: 'markdown', lines: 'single' },
    {
      dynamicValues: 'formField',
    },
  ).optional(),
  showValidationHints: z.boolean().optional(),
  // The question beside the answer, in two columns, where the form is wide
  // enough; the question above the answer where it is not. Absent: above.
  inline: z.boolean().optional(),
});

export type FormField = z.infer<typeof FormFieldSchema>;

/**
 * The positions of form fields that REPEAT a variable an earlier field in the
 * same array already names — never the first occurrence, so array order alone
 * decides which field is the real one.
 *
 * Kept separate from the rule below, and taking `unknown` entries, so anything
 * that has to ask this question of unvalidated protocol data asks it in exactly
 * the terms the schema does — an answer that differed from the schema's would
 * either object to a form the schema accepts, or pass one it still rejects. A
 * field whose `variable` is not a string is never a duplicate; the schema
 * rejects it on its own terms.
 */
export const duplicateFormFieldIndices = (
  fields: readonly unknown[],
): number[] => {
  const seen = new Set<string>();
  const duplicates: number[] = [];
  fields.forEach((field, index) => {
    if (typeof field !== 'object' || field === null) return;
    const { variable } = field as { variable?: unknown };
    if (typeof variable !== 'string') return;
    if (seen.has(variable)) {
      duplicates.push(index);
      return;
    }
    seen.add(variable);
  });
  return duplicates;
};

/**
 * One form may not write the same variable twice. Every surface holding an
 * array of `FormFieldSchema` applies this one rule, the Network Composer's
 * forms included.
 *
 * Every field renders under its variable's name (the interview's
 * `useProtocolForm` passes `name: field.variable` to each Field, and the form
 * store keys its records by that name), so two fields for one variable collide
 * on a single form value while each still contributes its own initial value,
 * component and validation — the later registration silently replaces the
 * earlier's. Two fields writing one attribute is incoherent authoring whatever
 * the parameters, so reject the second occurrence outright.
 *
 * The scope is ONE form: separate forms resolve their references against
 * different subjects and are checked independently.
 */
export const uniqueFormFieldVariables = (
  fields: readonly { variable: string }[],
  ctx: z.RefinementCtx,
): void => {
  for (const index of duplicateFormFieldIndices(fields)) {
    ctx.addIssue({
      code: 'custom' as const,
      message:
        'This form asks about the same attribute more than once. Each field needs an attribute of its own.',
      path: [index, 'variable'],
    });
  }
};

/**
 * A bare array of form fields carrying the variable rule, for the surfaces
 * that hold fields without the surrounding `FormSchema` object.
 */
export const FormFieldArraySchema = z
  .array(FormFieldSchema)
  .superRefine(uniqueFormFieldVariables);

/**
 * The text of a form: one markdown document per language, which places the
 * form's fields among its paragraphs (`![](field:<id>)`, see `fieldBlock.ts`)
 * and may choose what it shows with conditional sections. A language's document may
 * place different fields from another language's. It must place at least
 * one (`findFormDocumentProblems`).
 *
 * A form shown in a container with a title of its own (`underTitle`) is
 * shown below that title, which is an `h2`: a side panel's or a dialog's.
 * Its text may contain only Heading 3 and Heading 4, so that none of its
 * headings ranks above the title. A form shown as a page may contain every
 * level.
 */
// The largest heading below a container's title, which is an `h2`.
const HEADING_BELOW_TITLE: TextHeadingLevel = 3;

const formContent = ({ underTitle }: { underTitle: boolean }) =>
  localizedString(
    nonBlankText(),
    {
      format: 'markdown',
      lines: 'multiple',
      assetBlocks: true,
      fieldBlocks: true,
      ...(underTitle && { topHeadingLevel: HEADING_BELOW_TITLE }),
    },
    { dynamicValues: 'formField' },
  );

/**
 * The form's fields: one entry for each field that a language's document
 * places, with the attribute it writes and its question and hint in each
 * language that places it.
 */
const formFields = () =>
  z.array(FormFieldSchema).min(1).superRefine(uniqueFormFieldVariables);

// Ego Form, Alter Form and Alter Edge Form, which show no heading of their
// own: each is the stage's page.
export const TitlelessFormSchema = z.strictObject({
  content: formContent({ underTitle: false }),
  fields: formFields(),
});

export type TitlelessForm = z.infer<typeof TitlelessFormSchema>;

// The Family Pedigree's questions about each family member, shown in a side
// panel whose title names the person.
export const PanelFormSchema = TitlelessFormSchema.extend({
  content: formContent({ underTitle: true }),
});

// The Name Generator's form, shown in a dialog whose heading is the form's
// one-line title.
export const FormSchema = PanelFormSchema.extend({
  title: localizedString(
    nonBlankText(),
    { format: 'plain', lines: 'single' },
    {
      dynamicValues: 'stageText',
    },
  ),
});

export type Form = z.infer<typeof FormSchema>;
