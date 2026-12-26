import { createContext, useContext } from 'react';

type SectionElementIds = Readonly<{
  sectionElementId: (sectionKey: string) => string;
  sectionControlId: (sectionKey: string) => string;
  rowControlId: (sectionKey: string, attributeId: string) => string;
}>;

/**
 * The ids of the elements that the Codebook page moves to: a section, and the
 * control that opens and closes it or opens an attribute's row. Moving to a
 * place on the page scrolls to it and gives its control the focus.
 *
 * `pageId` tells them from those of another Codebook page: a router can keep a
 * page that was left in the document, with the same types and attributes.
 */
export const createSectionElementIds = (pageId: string): SectionElementIds => ({
  sectionElementId: (sectionKey) => `${pageId}-${sectionKey}`,
  sectionControlId: (sectionKey) => `${pageId}-${sectionKey}-control`,
  rowControlId: (sectionKey, attributeId) =>
    `${pageId}-${sectionKey}-attribute-${attributeId}`,
});

export const SectionElementIdsContext = createContext(
  createSectionElementIds('codebook'),
);

export const useSectionElementIds = (): SectionElementIds =>
  useContext(SectionElementIdsContext);
