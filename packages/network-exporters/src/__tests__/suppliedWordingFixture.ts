import type {
  LocalizationDeclaration,
  SuppliedWordingCatalogues,
} from '@codaco/protocol-validation';

/**
 * Network Canvas's wording of the default Label (the node's name, else its
 * label, else "Node {number}"), as the interview's catalogues supply it in
 * English and French: what a host passes an export as `suppliedWording`.
 */
export const suppliedWording: SuppliedWordingCatalogues = {
  en: {
    'interview.runtime.defaultNodeLabel':
      '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Node {number}}}}}',
  },
  fr: {
    'interview.runtime.defaultNodeLabel':
      '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nœud {number}}}}}',
  },
};

const ENGLISH: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};

/**
 * What a host passes the export of an English-only protocol of the current
 * schema besides its codebook: its languages and Network Canvas's wording.
 */
export const currentProtocolWording = {
  localization: ENGLISH,
  suppliedWording,
};
