import { z } from 'zod';

const DYNAMIC_ATTRIBUTE_REFERENCE = 'dynamicAttributeReference' as const;

/**
 * The id of a dynamic attribute, stored on its own: what a rule about the
 * interview compares. Marked, so that the walkers that find what a protocol
 * uses find it (see `schemaReferenceWalk.ts`). A rule about a node, an edge or
 * the participant names a dynamic attribute where it could name an attribute
 * (`entityAttributeReference`), and text and definitions name one by its value
 * name (`dynamicValueNameReference`).
 */
export const dynamicAttributeReference = () =>
  z.uuid().meta({ [DYNAMIC_ATTRIBUTE_REFERENCE]: true });

/** Whether this schema node is a `dynamicAttributeReference`. */
export const isDynamicAttributeReference = (schema: z.ZodType): boolean =>
  schema.meta()?.[DYNAMIC_ATTRIBUTE_REFERENCE] === true;
