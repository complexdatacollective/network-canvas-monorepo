import type { SuppliedWordingCatalogues } from '@codaco/protocol-validation';

/**
 * Network Canvas's wording for a node's number ("Node {number}"), as the
 * interview's catalogues supply it in English and French: what a host passes
 * an export as `suppliedWording`.
 */
export const suppliedWording: SuppliedWordingCatalogues = {
  en: { 'interview.runtime.nodeNumberLabel': 'Node {number}' },
  fr: { 'interview.runtime.nodeNumberLabel': 'Nœud {number}' },
};
