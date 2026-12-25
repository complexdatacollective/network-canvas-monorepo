'use client';

import { createContext } from 'react';

import type { RichTextConditionalSections } from './conditionalSectionNode';

/*
 * In a module of its own, apart from the node views that read it
 * (`conditionalSectionViews`) and the editor that provides it: a module that draws
 * React components exports nothing else, so that React Fast Refresh can
 * update it in place, and the context keeps its identity when they change.
 */

/** What a conditional section's views are told of the field around them. */
type ConditionalSectionsField = Readonly<{
  blocks: RichTextConditionalSections | null;
  editable: boolean;
  active: boolean;
}>;

export const ConditionalSectionsContext =
  createContext<ConditionalSectionsField>({
    blocks: null,
    editable: true,
    active: false,
  });
