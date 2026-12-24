/**
 * The ids of the elements that the Codebook page moves to: a section, and the
 * control that opens and closes it or opens an attribute's row. Moving to a
 * place on the page scrolls to it and gives its control the focus.
 */
export const sectionElementId = (sectionKey: string) =>
  `codebook-${sectionKey}`;

export const sectionControlId = (sectionKey: string) =>
  `codebook-${sectionKey}-control`;

export const rowControlId = (sectionKey: string, attributeId: string) =>
  `codebook-${sectionKey}-attribute-${attributeId}`;
