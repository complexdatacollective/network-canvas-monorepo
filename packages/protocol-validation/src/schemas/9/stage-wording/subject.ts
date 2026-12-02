import { contextualBinding } from '../contextual-values.ts';

/**
 * The name of the node type a stage is about, as the codebook names it (such
 * as "Person"), which the words a stage shows about its nodes may show as
 * `{subject}`. Network Canvas's own wording does not show it, since a type's
 * name is the researcher's and is not translated, so no wording must show
 * it.
 */
export const NODE_TYPE_BINDING = contextualBinding({
  subject: { value: 'nodeType' },
});
