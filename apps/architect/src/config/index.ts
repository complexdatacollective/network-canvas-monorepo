import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';

// Color palette sizes, they follow the pattern: ord-color-seq-1...ord-color-seq-n
// Node/edge sizes must not exceed the schema's Node/EdgeColorSequence (8 each):
// the picker offers `<palette>-1..N`, and anything past the sequence would fail
// protocol validation.
export const COLOR_PALETTES = {
  'ord-color-seq': 8,
  'node-color-seq': 8,
  'edge-color-seq': 8,
  'cat-color-seq': 10,
};

/**
 * The protocol schema version this build of Architect authors and edits.
 *
 * DERIVED, never written as a literal. Architect implements the
 * `@codaco/protocol-validation` contract directly (unlike Interviewer and
 * Fresco, whose compatibility comes from the `@codaco/interview` runtime they
 * embed), so the package that owns the schema is the only thing that may say
 * which version is current. A literal here could silently disagree with the
 * schemas Architect actually validates against, and every compatibility
 * decision — open, migrate, refuse — is made against this number.
 *
 * Typed as the package's own literal rather than widened to `number`, so it
 * stays assignable to `SchemaVersion` and every protocol-type derivation keeps
 * flowing through it.
 */
export const APP_SCHEMA_VERSION: typeof CURRENT_SCHEMA_VERSION =
  CURRENT_SCHEMA_VERSION;
