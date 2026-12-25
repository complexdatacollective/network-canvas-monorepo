import type { Conditions } from '../conditions.ts';
import type { CodebookDynamicAttributes } from '../dynamic-attributes.ts';
import type { Functions } from '../functions.ts';
import type { LocalizedString } from '../localized-string.ts';
import type { VariableType } from '../variables/types.ts';
import type { Label } from './label.ts';

/** An option of an attribute, as a reader of values sees it. */
export type ValuesOption = Readonly<{
  /** Absent for an option of a Boolean attribute. */
  id?: string | undefined;
  label: LocalizedString;
  value: string | number | boolean;
}>;

/** An attribute, as a reader of values sees it. */
export type ValuesVariable = Readonly<{
  name: string;
  type: VariableType;
  encrypted?: boolean | undefined;
  options?: readonly ValuesOption[] | undefined;
}>;

/**
 * An owner of values, as a reader of them sees it: a node type, an edge type,
 * the participant or the interview. Only a node type has a Label, and the
 * interview has no attributes.
 */
export type ValuesOwner = Readonly<{
  name?: string | undefined;
  variables?: Readonly<Record<string, ValuesVariable>> | undefined;
  label?: Label | undefined;
  dynamicAttributes?: CodebookDynamicAttributes | undefined;
  conditions?: Conditions | undefined;
  functions?: Functions | undefined;
}>;

/**
 * What of a codebook the values in it are read from: the attributes, dynamic
 * attributes, conditions and functions of each owner, the Labels of node types,
 * and the layouts, which a rule names in the same way as an attribute. A
 * complete codebook is one, and so is a codebook that is still being written
 * (`StructuralCodebook`).
 */
export type ValuesCodebook = Readonly<{
  node?: Readonly<Record<string, ValuesOwner>> | undefined;
  edge?: Readonly<Record<string, ValuesOwner>> | undefined;
  ego?: ValuesOwner | undefined;
  interview?: ValuesOwner | undefined;
  layouts?: Readonly<Record<string, Readonly<{ name: string }>>> | undefined;
}>;
