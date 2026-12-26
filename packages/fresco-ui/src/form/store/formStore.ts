import { isEqual } from 'es-toolkit';
import { type Draft, enableMapSet } from 'immer';
import { immer } from 'zustand/middleware/immer';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { commonMessages } from '@codaco/app-i18n/common';
import type { IntlShape } from '@codaco/app-i18n/messages';

import { resolveIntl } from '../../utils/resolveIntl';
import type { FieldValue } from '../Field/types';
import {
  createObjectPathWriter,
  formatObjectPath,
  getValue as readObjectPath,
  isSafeObjectPath,
  type ObjectPath,
  omitValue,
  parseLegacyObjectPath,
  parseObjectPath,
} from '../utils/objectPath';
import { validateFieldValue } from '../validation/helpers';
import type {
  FieldConfig,
  FieldState,
  FlattenedErrors,
  FormConfig,
  FormSubmitHandler,
} from './types';

/**
 * The one key of the throwaway object a container's seed is assembled in.
 *
 * The assembly is done through `createObjectPathWriter`, which copies every
 * container it traverses but writes the LAST segment directly — so the value
 * being built has to sit one segment down from the root for the document
 * beneath it to be copied rather than written into.
 */
const seedRootKey = 'seed';

/**
 * How the store reaches the host's formatter. The store is plain Zustand, not
 * a component, and it outlives any one render — so it takes a getter rather
 * than a formatter, and `FormStoreProvider` points that getter at whatever
 * `useAppIntl` last returned. A language switch is then already reflected the
 * next time a rule throws, without the store being rebuilt underneath a form
 * that is mid-edit.
 */
export type FormStoreOptions = {
  getIntl?: () => IntlShape | undefined;
  /**
   * The document this form is editing, for fields that carry no
   * `initialValue` of their own.
   *
   * A getter for the same reason `getIntl` is one: the store outlives any one
   * render, and a form whose document advances while it is open — a list
   * written structurally, a capability switched back on — has to seed a field
   * mounting afterwards from the document as it stands then rather than as it
   * stood when the form opened.
   */
  getInitialValues?: () => Record<string, unknown> | undefined;
};

// Enable Map/Set support in Immer
enableMapSet();

const internalPathPrefix = '\u0000fresco-path:';

const encodeObjectPath = (path: ObjectPath): string =>
  `${internalPathPrefix}${formatObjectPath(path)}`;

const parseFieldReference = (field: string): ObjectPath | null => {
  const path = field.startsWith(internalPathPrefix)
    ? parseObjectPath(field.slice(internalPathPrefix.length))
    : parseLegacyObjectPath(field);

  if (!path || !isSafeObjectPath(path)) return null;

  return [...path];
};

const resolveFieldPath = (field: string): ObjectPath => {
  const path = parseFieldReference(field);

  if (!path) {
    throw new Error(`Unsafe form field path: ${field}`);
  }

  return path;
};

const resolveFieldName = (field: string): string =>
  formatObjectPath(resolveFieldPath(field));

const resolveStoredFieldPath = (
  fieldName: string,
  field: FieldState,
): ObjectPath => field.path ?? resolveFieldPath(fieldName);

const resolveRegisteredFieldName = (
  fields: Map<string, FieldState>,
  dormantValues: Map<string, FieldState>,
  field: string,
): string => {
  if (field.startsWith(internalPathPrefix)) return resolveFieldName(field);

  const aliases = new Set<string>();
  fields.forEach((state, name) => {
    if (state.submissionErrorKey === field) aliases.add(name);
  });
  dormantValues.forEach((state, name) => {
    if (state.submissionErrorKey === field) aliases.add(name);
  });

  const alias = [...aliases][0];
  const parsedPath = parseLegacyObjectPath(field);
  if (!parsedPath || !isSafeObjectPath(parsedPath)) {
    if (aliases.size === 1 && alias) return alias;
    throw new Error(`Unsafe form field path: ${field}`);
  }

  const canonicalName = formatObjectPath(parsedPath);
  if (fields.has(canonicalName) || dormantValues.has(canonicalName)) {
    return canonicalName;
  }

  return aliases.size === 1 && alias ? alias : canonicalName;
};

/**
 * Whether `candidate` sits strictly beneath `containerPath`.
 *
 * Compared segment by segment rather than by string prefix, so a field whose
 * NAME happens to read like a nested one — an opaque `parameters.type`, a
 * single segment containing a dot — is not mistaken for a descendant of a
 * container it has nothing to do with.
 */
const isDescendantPath = (
  containerPath: ObjectPath,
  candidate: ObjectPath,
): boolean =>
  candidate.length > containerPath.length &&
  containerPath.every((segment, index) => candidate[index] === segment);

const hasDescendantField = (
  records: Map<string, FieldState>,
  containerPath: ObjectPath,
): boolean => {
  for (const [fieldName, field] of records) {
    if (
      isDescendantPath(containerPath, resolveStoredFieldPath(fieldName, field))
    ) {
      return true;
    }
  }

  return false;
};

const collectDescendantPaths = (
  records: Map<string, FieldState>,
  containerPath: ObjectPath,
): ObjectPath[] => {
  const paths: ObjectPath[] = [];
  records.forEach((field, fieldName) => {
    const path = resolveStoredFieldPath(fieldName, field);
    if (isDescendantPath(containerPath, path)) paths.push(path);
  });

  return paths;
};

/**
 * The NEAREST strict prefix of `path` registered as a field of its own, or
 * `undefined` when no field sits above it.
 *
 * Looked up by key rather than scanned, which is sound only because
 * `registerField` keys every record by `formatObjectPath` of its own path —
 * the same formatting applied to a prefix here.
 *
 * Longest prefix first, because `getFormValues` replays nested fields
 * shallowest-first: where a form registers both `parameters` and
 * `parameters.bounds`, the deeper of the two is the one whose value the
 * assembled output actually shows at a name beneath it.
 */
const findRegisteredAncestorPath = (
  fields: ReadonlyMap<string, FieldState>,
  path: ObjectPath,
): ObjectPath | undefined => {
  for (let length = path.length - 1; length >= 1; length -= 1) {
    const ancestorPath = path.slice(0, length);
    if (fields.has(formatObjectPath(ancestorPath))) return ancestorPath;
  }

  return undefined;
};

/**
 * EVERY strict prefix of `path` registered as a field of its own, nearest
 * first — not just the nearest one, which is all a clear used to reach.
 *
 * Overlapping registrations nest arbitrarily deep: `parameters`,
 * `parameters.bounds`, and `parameters.bounds.min` can all be fields. Dropping
 * a sub-path from only the nearest container leaves every container above it
 * still holding that sub-path, and nothing shows it while the inner fields are
 * mounted, because `getFormValues` replays deeper paths over shallower ones.
 * The stale value surfaces later, when those fields unmount and stop
 * overwriting it.
 */
const collectRegisteredAncestorPaths = (
  fields: Map<string, FieldState>,
  path: ObjectPath,
): ObjectPath[] => {
  const ancestorPaths: ObjectPath[] = [];
  for (let length = path.length - 1; length >= 1; length -= 1) {
    const ancestorPath = path.slice(0, length);
    if (fields.has(formatObjectPath(ancestorPath))) {
      ancestorPaths.push(ancestorPath);
    }
  }

  return ancestorPaths;
};

/** Whether any strict prefix of `path` is registered as a field of its own. */
const hasRegisteredAncestor = (
  fields: ReadonlyMap<string, FieldState>,
  path: ObjectPath,
): boolean => findRegisteredAncestorPath(fields, path) !== undefined;

/**
 * Every field a snapshot of the form holds, keyed by its canonical name: the
 * public maps can key a field by the name its consumer gave it.
 */
const byCanonicalName = (
  held: ReadonlyMap<string, FieldState>,
): Map<string, FieldState> =>
  new Map(
    [...held].map(([name, field]) => [
      formatObjectPath(resolveStoredFieldPath(name, field)),
      field,
    ]),
  );

/**
 * The values that `held`, a form's mounted fields, assemble into: the form's
 * output, for the form as it is now or for a snapshot of it
 * (`FormFieldsSnapshot`).
 *
 * Only mounted fields contribute: an unmounted field's value is not part of
 * the form's output. Dormant storage exists solely to restore a value when
 * the field remounts and to back the getFieldState fallback for cross-step
 * reads.
 */
export const formValuesOf = (
  held: ReadonlyMap<string, FieldState>,
): Record<string, FieldValue> => {
  const fields = byCanonicalName(held);
  const values: Record<string, FieldValue> = {};
  const writeValue = createObjectPathWriter(values);
  // Registration order, which is also the output's key order.
  fields.forEach((fieldState, fieldName) => {
    writeValue(resolveStoredFieldPath(fieldName, fieldState), fieldState.value);
  });

  // A form may register a field at a CONTAINER path (`mapOptions`)
  // *and* fields at leaves inside it (`mapOptions.style`). `setValue`
  // replaces whatever sits at a path, so the pass above lets whichever
  // of the two happened to mount last silently erase the other. Replay
  // just those nested fields, shallowest first, so the more specific
  // field always wins — and only they, so a form without overlapping
  // paths keeps byte-identical output.
  const nested = [...fields]
    .map(([fieldName, fieldState]) => ({
      path: resolveStoredFieldPath(fieldName, fieldState),
      value: fieldState.value,
    }))
    .filter(({ path }) => hasRegisteredAncestor(fields, path))
    .toSorted((a, b) => a.path.length - b.path.length);
  for (const { path, value } of nested) writeValue(path, value);

  return values;
};

/**
 * Helper to calculate form validity based on both field states and form-level errors.
 * A form is valid only if all fields are valid AND there are no form-level errors.
 */
const calculateFormValidity = (
  fields: Map<string, FieldState>,
  formErrors: string[],
): boolean => {
  const allFieldsValid = Array.from(fields.values()).every(
    (field) => field.meta.isValid,
  );
  return allFieldsValid && formErrors.length === 0;
};

const syncPublicFields = (
  publicFields: Map<string, FieldState>,
  fieldRecords: Map<string, FieldState>,
): void => {
  const publicNameCounts = new Map<string, number>();
  fieldRecords.forEach((field, fieldName) => {
    const publicName = field.submissionErrorKey ?? fieldName;
    publicNameCounts.set(
      publicName,
      (publicNameCounts.get(publicName) ?? 0) + 1,
    );
  });

  publicFields.clear();
  fieldRecords.forEach((field, fieldName) => {
    const publicName = field.submissionErrorKey ?? fieldName;
    const mapKey =
      publicNameCounts.get(publicName) === 1 ? publicName : fieldName;
    publicFields.set(mapKey, field);
  });
};

const updateFieldMeta = (
  fields: Map<string, FieldState>,
  fieldName: string,
  meta: Partial<FieldState['meta']>,
): FieldState | undefined => {
  const field = fields.get(fieldName);
  if (!field) return undefined;

  const updatedField = {
    ...field,
    meta: { ...field.meta, ...meta },
  };
  fields.set(fieldName, updatedField);
  return updatedField;
};

const clearFieldValidating = (fields: Map<string, FieldState>): void => {
  fields.forEach((field, fieldName) => {
    if (!field.meta.isValidating) return;
    updateFieldMeta(fields, fieldName, { isValidating: false });
  });
};

/**
 * Drop the messages the store is holding about a field, because the value they
 * were written about has just been replaced.
 *
 * An error message is a claim about one specific value. Once a new one is
 * written, the claim cannot be true or false — it is about something that no
 * longer exists — so keeping it on screen tells the researcher to correct a
 * problem they have already corrected. `useField` renders straight from this
 * map, and Architect's Issues panel reads it directly, so a survivor here is a
 * survivor in both.
 *
 * MESSAGES ONLY: `meta.isValid` is deliberately left exactly as it was.
 *
 * Nothing is lost by that, because a message already implies a `false`
 * verdict — `validateField` and `setErrors` are the only two writers of
 * `errors.fieldErrors` and both set `isValid: false` in the same update — so
 * clearing messages can never strand the pair in the "valid, yet complaining"
 * state. And the field keeps whatever verdict it had: still `false` after a
 * failed check, until something looks at the new value.
 *
 * Resetting the verdict here instead would be the single widest-reaching thing
 * this store does. `setFieldValue` is not only a host entry point:
 * `useField.handleChange` calls it on EVERY controlled change, in every
 * fresco-ui form, including the participant-facing ones in `@codaco/interview`.
 * `useField` always builds a validation function, so `!validation` is `false`
 * for every field it registers — a "back to unchecked" reset would therefore
 * mark the field, and through `calculateFormValidity` the whole form, invalid
 * on every keystroke. `SlidesForm` and `EgoForm` gate "ready to continue" on
 * the form flag and `QuickAddField` animates its add badge off the field's,
 * so that shows up on screen as a flicker per character typed.
 *
 * The write also does NOT revalidate. `useField.handleChange` owns rescheduling
 * its own (debounced) validate-on-change, and revalidating here would fight
 * that debounce on every keystroke. The consequence is part of the contract: a
 * write that introduces a NEW problem surfaces at the field's next blur or at
 * submit — `validateForm` runs every field — never between the two.
 */
const discardFieldErrors = (
  state: Pick<FormStoreState, 'errors' | 'isValid'>,
  fieldName: string,
  fields: Map<string, FieldState>,
): void => {
  if (Object.hasOwn(state.errors.fieldErrors, fieldName)) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { [fieldName]: _removed, ...remainingFieldErrors } =
      state.errors.fieldErrors;
    state.errors = {
      formErrors: state.errors.formErrors,
      fieldErrors: remainingFieldErrors,
    };
  }
  state.isValid = calculateFormValidity(fields, state.errors.formErrors);
};

const normalizeSubmissionErrors = (
  errors: FlattenedErrors,
  fields: Map<string, FieldState>,
): FlattenedErrors => {
  const aliases = new Map<string, string>();
  const ambiguousAliases = new Set<string>();

  fields.forEach((field, fieldName) => {
    if (!field.submissionErrorKey) return;

    if (aliases.has(field.submissionErrorKey)) {
      aliases.delete(field.submissionErrorKey);
      ambiguousAliases.add(field.submissionErrorKey);
      return;
    }

    if (!ambiguousAliases.has(field.submissionErrorKey)) {
      aliases.set(field.submissionErrorKey, fieldName);
    }
  });

  aliases.forEach((fieldName, alias) => {
    if (fields.has(alias) && alias !== fieldName) {
      aliases.delete(alias);
      ambiguousAliases.add(alias);
    }
  });

  const normalizedFieldErrors: FlattenedErrors['fieldErrors'] = {};
  const ambiguousFieldErrors: string[] = [];

  Object.entries(errors.fieldErrors).forEach(([errorKey, messages]) => {
    if (ambiguousAliases.has(errorKey)) {
      ambiguousFieldErrors.push(...(messages ?? []));
      return;
    }

    const alias = aliases.get(errorKey);
    const fieldName = fields.has(errorKey) || !alias ? errorKey : alias;
    const existing = Object.hasOwn(normalizedFieldErrors, fieldName)
      ? normalizedFieldErrors[fieldName]
      : undefined;
    Object.defineProperty(normalizedFieldErrors, fieldName, {
      configurable: true,
      enumerable: true,
      value: existing && messages ? [...existing, ...messages] : messages,
      writable: true,
    });
  });

  return {
    formErrors: [...errors.formErrors, ...ambiguousFieldErrors],
    fieldErrors: normalizedFieldErrors,
  };
};

/**
 * The fields with a validation in flight, other than `exclude`.
 *
 * Every authoritative state transition invalidates all in-flight validations,
 * because a field's schema may depend on any value in the form. Invalidation
 * silently DISCARDS those results, and nothing else reschedules them, so the
 * field keeps whatever error it held before its validation started —
 * indefinitely, until something else validates it. Callers must therefore
 * revalidate the fields returned here against the new snapshot.
 *
 * `exclude` is the field the transition is about: its own component owns
 * rescheduling its (possibly debounced) validation.
 */
const collectSupersededFields = (
  fields: Map<string, FieldState>,
  exclude?: string,
): ObjectPath[] => {
  const superseded: ObjectPath[] = [];
  fields.forEach((field, name) => {
    if (name !== exclude && field.meta.isValidating) {
      superseded.push(resolveStoredFieldPath(name, field));
    }
  });
  return superseded;
};

type InternalFieldConfig = Omit<FieldConfig, 'name'> & {
  name: ObjectPath;
};

type UnregisterFieldOptions = {
  /**
   * Keep the current value available for a later registration by default.
   * When false, a cleared tombstone is retained so a later registration does
   * not restore its initial value and form hosts can distinguish a deliberate
   * discard from a field that was never mounted.
   */
  preserveValue?: boolean;
};

type FieldOperations<Reference, Config> = {
  registerField: (config: Config) => void;
  unregisterField: (
    fieldName: Reference,
    options?: UnregisterFieldOptions,
  ) => void;
  setFieldValue: (fieldName: Reference, value: FieldValue) => void;
  setFieldTouched: (fieldName: Reference, touched: boolean) => void;
  setFieldBlurred: (fieldName: Reference) => void;
  getFieldState: (fieldName: Reference) => FieldState | undefined;
  getFieldErrors: (fieldName: Reference) => string[] | null;
  /** Validates one field. With `showErrors`, a field that fails shows its
   * errors at once, as it would after an attempt to submit the form. */
  validateField: (
    fieldName: Reference,
    options?: { showErrors?: boolean },
  ) => Promise<void>;
  resetField: (fieldName: Reference) => void;
  getValue: (fieldName: Reference) => FieldValue;
  hasValue: (fieldName: Reference) => boolean;
  clearValue: (fieldName: Reference) => void;
};

type FieldPathOperations = FieldOperations<ObjectPath, InternalFieldConfig>;

/** What a form's fields held at one moment: see `restoreFields`. */
export type FormFieldsSnapshot = Readonly<{
  fields: ReadonlyMap<string, FieldState>;
  dormantValues: ReadonlyMap<string, FieldState>;
}>;

type FormStoreState = {
  /** Public field map keyed by the names supplied by field consumers. */
  fields: Map<string, FieldState>;
  dormantValues: Map<string, FieldState>;
  /** Increments when a configured field is deliberately discarded on unmount. */
  fieldDiscardVersion: number;
  /** Increments when a host restores an earlier form snapshot. */
  formRestoreVersion: number;
  errors: FlattenedErrors;
  isSubmitting: boolean;
  isValidating: boolean;
  isDirty: boolean;
  isValid: boolean;
  submitHandler: FormSubmitHandler | null;
  submitInvalidHandler: ((errors: FlattenedErrors) => void) | null;
  /**
   * Ticks once per blocked submission attempt. `useForm` watches it from a
   * LAYOUT effect, so the invalid-submit handler runs after React has
   * committed the render that shows the errors — the only point at which the
   * first invalid control is both in the DOM and safe from the commit's own
   * focus restoration. Hosts that validate outside the form element (the
   * interview's Next button) tick it instead of scheduling their own timer,
   * so every host orders focus against the commit the same way.
   */
  errorFocusRequest: number;

  // Form management
  registerForm: (config: FormConfig) => void;
  notifyRestore: () => void;
  /**
   * Puts back what every field held in an earlier `snapshot` of this form,
   * mounted and parked alike, in one update, and says that the form was
   * restored (`formRestoreVersion`).
   *
   * A snapshot is `fields` and `dormantValues` as the state had them: the
   * state is immutable, so keeping the two maps copies nothing.
   *
   * Which fields are on screen is React's to decide, so a field stays mounted
   * or parked as it is now, and takes only what it held then. A field shown
   * since then takes what it would have started with: the reading that
   * `document` (the form's document as it was then) has at its path, or the
   * starting value that its own component gives it.
   *
   * An error about a value that has been replaced goes with that value. A
   * field that had been left (blurred) by then is judged again, as it was
   * then.
   */
  restoreFields: (
    snapshot: FormFieldsSnapshot,
    document?: Record<string, unknown>,
  ) => void;
  reset: () => void;
  /**
   * Take `document` as every field's baseline.
   *
   * A field reads the document it is seeded from when it registers and never
   * again, so a form whose document has been STORED — the protocol taking the
   * save — goes on measuring every field on screen against the reading it
   * opened on, and reports itself dirty over work that is saved. A host
   * guarding unsaved work then asks the researcher whether to discard changes
   * they have just watched it save.
   *
   * Said by the host, and never inferred from the document it was handed
   * moving. A working document also advances for writes nobody has saved — a
   * row added to a list, a subject changed, a draft discarded — and those
   * carry the values the researcher is still typing, so a baseline taking
   * them would call the form clean with all of it still to save. Only the
   * host knows which of the two it has just done.
   *
   * Only the baseline moves. What a field HOLDS is the researcher's, saved or
   * not: an edit `document` does not have keeps its value and goes on saying
   * it is unsaved.
   */
  rebaseToDocument: (document: Record<string, unknown>) => void;

  setErrors: (errors: FlattenedErrors | null) => void;
  requestErrorFocus: () => void;

  // Getters with selective subscription
  getFormValues: () => Record<string, FieldValue>;
  getFormErrors: () => string[] | null;

  // Validation
  validateForm: () => Promise<boolean>;
  /**
   * What every registered field's rules say about its value now, by field
   * name: only the fields that fail are listed. Writes nothing — no errors,
   * no touched or validating state — so a host can ask what a submit would be
   * refused for without anything on screen changing. Judges exactly the
   * fields `validateForm` judges.
   */
  evaluateFields: () => Promise<Record<string, string[]>>;

  // Form submission
  setSubmitting: (submitting: boolean) => void;
  submitForm: () => Promise<void>;

  // Form reset
  resetForm: () => void;
};

/**
 * Values that mean "nothing here". A field registered without an
 * `initialValue` holds `undefined`; typing into it and then clearing it leaves
 * `''` (or `[]`). Those are the same state to the person editing, so treating
 * them as different would report a form dirty after an edit was undone.
 */
const isBlankFieldValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

const hasFieldChanged = (field: FieldState): boolean => {
  if (isBlankFieldValue(field.value) && isBlankFieldValue(field.initialValue)) {
    return false;
  }
  return !isEqual(field.value, field.initialValue);
};

/**
 * Whether the form currently holds values that differ from the ones its fields
 * registered with.
 *
 * A LIVE comparison, and deliberately not the `isDirty` flag beside it in this
 * same state. That flag is sticky — `setFieldValue` sets it and only `reset`
 * clears it — so it never returns to false once anything has been typed.
 * Anything guarding unsaved work on the sticky flag nags about a form the
 * person had already restored by hand, and any normalisation write at mount (a
 * markdown-to-rich-text conversion, an editor seeding itself) makes a freshly
 * opened form claim to be dirty immediately.
 *
 * `dormantValues` counts: a field that unmounts through the default lifecycle
 * parks its value there, and an edit made before it unmounted is still an
 * unsaved edit. A destructive unmount parks `undefined` instead, which is also
 * a real change when the field originally held data.
 *
 * Lives here, next to the state it reads, because more than one host needs the
 * answer and a host-local copy freezes that host's idea of "blank" — Architect
 * carried one for its nested-editor discard guard.
 */
export const selectIsFormDirty = (
  state: Pick<FormStoreState, 'fields' | 'dormantValues'>,
): boolean => {
  for (const field of state.fields.values()) {
    if (hasFieldChanged(field)) return true;
  }
  for (const field of state.dormantValues.values()) {
    if (hasFieldChanged(field)) return true;
  }
  return false;
};

export type FormStore = FormStoreState &
  FieldOperations<string, FieldConfig> & {
    pathOperations?: FieldPathOperations;
  };

/**
 * Written out instead of `Mutate<…, [['zustand/immer', never]]>`: that name
 * comes from a module augmentation that the published declarations do not
 * import, so the type would be `never` for a consumer of the package.
 */
export type FormStoreApi = Omit<StoreApi<FormStore>, 'setState'> & {
  setState: (
    next: FormStore | Partial<FormStore> | ((state: Draft<FormStore>) => void),
    replace?: false,
  ) => void;
};

/**
 * The document's own reading of a path. A caller's document is declared as a
 * map of `FieldValue`, so every node within it is itself one.
 */
const readDocumentAt = (
  document: Record<string, unknown>,
  path: ObjectPath,
): FieldValue =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  readObjectPath(document, path) as FieldValue;

export const createFormStore = (
  storeOptions: FormStoreOptions = {},
): FormStoreApi => {
  // Validation tokens are unique by identity, so resetting the form can never
  // make an old request current again (an ABA race). Authoritative state
  // transitions clear all field tokens because a field schema may depend on
  // any value in the form.
  const fieldValidationTokens = new Map<string, symbol>();
  /**
   * The fields whose errors were asked for by a validation that has not
   * finished. When another field registers or changes, that validation is
   * started again, and the fields named here still show what it finds.
   */
  const fieldsToShowErrorsOf = new Set<string>();
  let formValidationToken = Symbol('form-validation');
  const fieldRecords = new Map<string, FieldState>();
  const dormantRecords = new Map<string, FieldState>();
  /**
   * How many mounted callers are holding each field. One path may be bound by
   * more than one at a time — a stage editor's title and a rename dialog over
   * it — and without a count registration is last-write-wins in both
   * directions: the second mount resets the live field, and the first unmount
   * deletes it.
   */
  const fieldHolders = new Map<string, number>();
  // The last container value handed out per container name, so `getValue` can
  // keep returning it by identity while it stays deep-equal. See `getValue`.
  const containerValues = new Map<string, FieldValue>();

  /**
   * What a field with no `initialValue` of its own starts out holding.
   *
   * The DOCUMENT is the only thing that can give a field a starting value —
   * a form handed none leaves every such field starting out holding nothing,
   * exactly as it did before a form could be handed one. What the other
   * mounted fields have assembled so far is not a starting value: seeding a
   * container out of the leaves that happen to have registered before it
   * would hand a compound control a partial copy of its siblings' keys, which
   * it then answers for and writes back.
   *
   * Given a document, two readings of the path, in the order they outrank
   * each other:
   *
   * 1. Beneath a field mounted ABOVE it, the form answers for the whole path,
   *    absence included. A compound control the person has emptied says there
   *    is nothing there, and the document must not put it back — that is a
   *    value they have just deleted reappearing under them.
   * 2. Otherwise the document at the field's own path, with what the fields
   *    INSIDE it hold written over the top — so a container mounting over
   *    leaves already on screen shows their edits, and still carries the keys
   *    beside them that nothing renders.
   *
   * Rule 2 is written key by key rather than settled either way whole. A
   * container seeded from only the leaves on screen answers for its whole
   * subtree, so every sibling key the document holds and no field renders is
   * dropped from the moment it mounts, and a form that never showed those
   * keys saves them away.
   *
   * A document holding nothing at the path is not a shortcut past rule 2. It
   * says only that the document has nothing to contribute, and the fields
   * mounted inside still do — an optional container the researcher has just
   * filled in for the first time is exactly the case, and a compound control
   * that started on the absence would answer for the path with an emptiness
   * and take their edit down with it when the leaf that made it went. With
   * nothing mounted inside, absence is all there is, and the field starts out
   * holding nothing.
   */
  const seedValueAt = (
    fieldPath: ObjectPath,
    formValues: Record<string, FieldValue>,
    document = storeOptions.getInitialValues?.(),
  ): FieldValue => {
    const beneathAMountedField = [...fieldRecords.values()].some(
      (field) =>
        field.path !== undefined &&
        field.path.length < fieldPath.length &&
        field.path.every((segment, index) => fieldPath[index] === segment),
    );
    // `getFormValues` assembles its output out of `FieldValue` leaves, and a
    // caller's document is declared as a map of them, so every node within
    // either is itself a `FieldValue`.
    if (beneathAMountedField) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every node of getFormValues' output is a FieldValue leaf or a map of them, so the node read at this path is a FieldValue
      return readObjectPath(formValues, fieldPath) as FieldValue;
    }
    if (document === undefined) return undefined;
    return documentWithFieldsInside(
      fieldPath,
      readDocumentAt(document, fieldPath),
    );
  };

  /**
   * The document's own reading of a container, with what the fields inside it
   * hold written over the top.
   *
   * Written at each field's OWN path rather than merged key by key all the way
   * down, because a field answers for everything beneath it — a compound
   * control holding `{min: 1}` where the document holds `{min: 1, max: 2}` has
   * had its `max` deleted, and merging would put it back. Shallowest first,
   * the order `getFormValues` replays overlapping registrations in, so the
   * deeper of two nested fields still wins.
   *
   * PARKED fields count, and are written before the mounted ones. A value the
   * form is holding but not showing — a control inside a collapsed group of
   * advanced options — is still the person's own most recent word on its path,
   * and the document is by then out of date about it; seeded from the document
   * alone, a container mounting afterwards would answer for that path with the
   * value they replaced, and quietly put it back. A field on screen outranks a
   * parked one, because it is the newer of the two. A field parked holding
   * nothing was thrown away on purpose, and writing that nothing over the
   * document is how it stays thrown away.
   *
   * Nothing reachable from the document is written to: the writer copies
   * every container it traverses that it does not already own, and it owns
   * only the wrapper made here — which is also what turns a `documented` of
   * `undefined` into the container the fields are written into, so an absent
   * subtree needs no special case. With no fields inside, `documented` is
   * handed straight back, absence included.
   */
  const documentWithFieldsInside = (
    containerPath: ObjectPath,
    documented: FieldValue,
  ): FieldValue => {
    const fieldsInside = (
      records: Map<string, FieldState>,
    ): { path: ObjectPath; value: FieldValue }[] => {
      const found: { path: ObjectPath; value: FieldValue }[] = [];
      records.forEach((field, fieldName) => {
        const path = resolveStoredFieldPath(fieldName, field);
        if (isDescendantPath(containerPath, path)) {
          found.push({ path, value: field.value });
        }
      });
      return found.toSorted((a, b) => a.path.length - b.path.length);
    };

    const inside = [
      ...fieldsInside(dormantRecords),
      ...fieldsInside(fieldRecords),
    ];
    if (inside.length === 0) return documented;

    const seedRoot: Record<string, FieldValue> = {};
    const writeIntoSeed = createObjectPathWriter(seedRoot);
    writeIntoSeed([seedRootKey], documented);
    for (const field of inside) {
      writeIntoSeed(
        [seedRootKey, ...field.path.slice(containerPath.length)],
        field.value,
      );
    }

    return seedRoot[seedRootKey];
  };

  const invalidateFormValidation = () => {
    formValidationToken = Symbol('form-validation');
  };

  const invalidateAllValidations = () => {
    fieldValidationTokens.clear();
    invalidateFormValidation();
  };

  const beginFieldValidation = (fieldName: string) => {
    invalidateFormValidation();
    const token = Symbol(`field-validation:${fieldName}`);
    fieldValidationTokens.set(fieldName, token);
    return token;
  };

  const beginFormValidation = () => {
    // A form validation supersedes every field validation over the previous
    // snapshot. Field validation is skipped while this token is active;
    // authoritative state transitions invalidate it instead.
    fieldValidationTokens.clear();
    const token = Symbol('form-validation');
    formValidationToken = token;
    return token;
  };

  return createStore<FormStore>()(
    immer((set, get, _store) => ({
      fields: new Map(),
      dormantValues: new Map(),
      fieldDiscardVersion: 0,
      formRestoreVersion: 0,
      errors: { formErrors: [], fieldErrors: {} },

      isSubmitting: false,
      isValidating: false,
      isDirty: false,
      isValid: true,
      errorFocusRequest: 0,

      submitHandler: null,
      submitInvalidHandler: null,

      pathOperations: {
        registerField: (config) =>
          get().registerField({
            ...config,
            name: encodeObjectPath(config.name),
          }),
        unregisterField: (fieldName, options) =>
          get().unregisterField(encodeObjectPath(fieldName), options),
        setFieldValue: (fieldName, value) =>
          get().setFieldValue(encodeObjectPath(fieldName), value),
        setFieldTouched: (fieldName, touched) =>
          get().setFieldTouched(encodeObjectPath(fieldName), touched),
        setFieldBlurred: (fieldName) =>
          get().setFieldBlurred(encodeObjectPath(fieldName)),
        getFieldState: (fieldName) =>
          get().getFieldState(encodeObjectPath(fieldName)),
        getFieldErrors: (fieldName) =>
          get().getFieldErrors(encodeObjectPath(fieldName)),
        validateField: (fieldName, options) =>
          get().validateField(encodeObjectPath(fieldName), options),
        resetField: (fieldName) =>
          get().resetField(encodeObjectPath(fieldName)),
        getValue: (fieldName) => get().getValue(encodeObjectPath(fieldName)),
        hasValue: (fieldName) => get().hasValue(encodeObjectPath(fieldName)),
        clearValue: (fieldName) =>
          get().clearValue(encodeObjectPath(fieldName)),
      },

      registerForm: (config) => {
        set((state) => {
          state.submitHandler = config.onSubmit;
          state.submitInvalidHandler = config.onSubmitInvalid ?? null;
        });
      },

      notifyRestore: () => {
        set((state) => {
          state.formRestoreVersion += 1;
        });
      },

      restoreFields: (snapshot, document) => {
        const heldThen = new Map([
          ...byCanonicalName(snapshot.dormantValues),
          ...byCanonicalName(snapshot.fields),
        ]);
        const mountedThen = byCanonicalName(snapshot.fields);
        const mountedNow = [...fieldRecords];
        const errorsNow = get().errors.fieldErrors;
        const openedOn = storeOptions.getInitialValues?.();
        // Judged again once the values are back: the fields whose validation
        // this interrupts, those still showing an error about a value that
        // stands, and those that had been left by then.
        const judgedAgain = new Set(
          collectSupersededFields(fieldRecords).map(formatObjectPath),
        );
        const keptErrors: FlattenedErrors['fieldErrors'] = {};

        invalidateAllValidations();
        fieldRecords.clear();
        dormantRecords.clear();
        const mountedNames = new Set(mountedNow.map(([name]) => name));
        heldThen.forEach((then, fieldName) => {
          if (mountedNames.has(fieldName)) return;
          dormantRecords.set(fieldName, {
            ...then,
            meta: {
              ...then.meta,
              isValidating: false,
              isTouched: true,
              isBlurred: true,
              isDirty: true,
            },
          });
        });

        const restored = new Map<string, FieldState>();
        const shownSince: [string, FieldState][] = [];
        for (const [fieldName, now] of mountedNow) {
          const then = heldThen.get(fieldName);
          if (then === undefined) {
            shownSince.push([fieldName, now]);
            continue;
          }
          if (isEqual(now.value, then.value)) {
            restored.set(fieldName, {
              ...now,
              meta: { ...now.meta, isValidating: false },
            });
            const errors = errorsNow[fieldName];
            if (errors !== undefined && errors.length > 0) {
              Object.defineProperty(keptErrors, fieldName, {
                configurable: true,
                enumerable: true,
                value: errors,
                writable: true,
              });
              judgedAgain.add(fieldName);
            }
            continue;
          }
          const wasMounted = mountedThen.has(fieldName);
          restored.set(fieldName, {
            ...now,
            initialValue: then.initialValue,
            value: then.value,
            meta: {
              ...then.meta,
              isValidating: false,
              // As a parked field is when it mounts again.
              ...(wasMounted ? {} : { isBlurred: false }),
            },
          });
          if (wasMounted && then.meta.isBlurred) judgedAgain.add(fieldName);
        }
        restored.forEach((field, fieldName) => {
          fieldRecords.set(fieldName, field);
        });

        const values = formValuesOf(fieldRecords);
        for (const [fieldName, now] of shownSince) {
          const path = resolveStoredFieldPath(fieldName, now);
          const documented = seedValueAt(path, values, document);
          // A field that started on something its document did not say was
          // given it by its own component, which would have given it the same.
          const ownStart =
            openedOn === undefined ||
            !isEqual(now.initialValue, readDocumentAt(openedOn, path));
          const value =
            documented === undefined && ownStart
              ? now.initialValue
              : documented;
          restored.set(fieldName, {
            ...now,
            initialValue: value,
            value,
            meta: {
              isValidating: false,
              isTouched: false,
              isBlurred: false,
              isDirty: false,
              isValid: !now.validation,
            },
          });
        }

        // In the order the fields registered, which is the output's key order.
        fieldRecords.clear();
        for (const [fieldName] of mountedNow) {
          const field = restored.get(fieldName);
          if (field !== undefined) fieldRecords.set(fieldName, field);
        }

        set((state) => {
          state.isValidating = false;
          state.errors = {
            formErrors: state.errors.formErrors,
            fieldErrors: keptErrors,
          };
          state.isValid = calculateFormValidity(
            fieldRecords,
            state.errors.formErrors,
          );
          state.formRestoreVersion += 1;
          syncPublicFields(state.fields, fieldRecords);
          syncPublicFields(state.dormantValues, dormantRecords);
        });

        judgedAgain.forEach((fieldName) => {
          const field = fieldRecords.get(fieldName);
          if (field === undefined) return;
          void get().pathOperations?.validateField(
            resolveStoredFieldPath(fieldName, field),
          );
        });
      },

      reset: () => {
        invalidateAllValidations();
        fieldRecords.clear();
        dormantRecords.clear();
        fieldHolders.clear();
        containerValues.clear();
        set((state) => {
          state.fields.clear();
          state.dormantValues.clear();
          state.errors = { formErrors: [], fieldErrors: {} };
          state.isSubmitting = false;
          state.isValidating = false;
          state.isDirty = false;
          state.isValid = true;
          state.submitHandler = null;
          state.submitInvalidHandler = null;
          // Deliberately monotonic: rewinding the counter here would read as a
          // fresh request to the watching layout effect and focus a field the
          // person never tried to submit.
        });
      },

      rebaseToDocument: (document) => {
        // The document's OWN reading of each path, and never the seeding one:
        // seeding writes what the fields inside a container hold over the
        // document, so a baseline taking that overlay would carry the very
        // edits it is there to measure.
        const rebased = (
          records: Map<string, FieldState>,
        ): Map<string, FieldState> | undefined => {
          const moved = new Map<string, FieldState>();
          records.forEach((field, fieldName) => {
            const path = resolveStoredFieldPath(fieldName, field);
            const documented = readDocumentAt(document, path);
            if (isEqual(field.initialValue, documented)) return;
            moved.set(fieldName, { ...field, initialValue: documented });
          });

          return moved.size === 0 ? undefined : moved;
        };

        const mounted = rebased(fieldRecords);
        const parked = rebased(dormantRecords);
        // A host may hand the form a fresh object on every render, so a
        // document that has moved nothing writes no state: the fields map is
        // rebuilt whole here, and every subscriber would be notified for it.
        if (mounted === undefined && parked === undefined) return;

        set((state) => {
          mounted?.forEach((field, fieldName) => {
            fieldRecords.set(fieldName, field);
          });
          parked?.forEach((field, fieldName) => {
            dormantRecords.set(fieldName, field);
          });
          if (mounted) syncPublicFields(state.fields, fieldRecords);
          if (parked) syncPublicFields(state.dormantValues, dormantRecords);
        });
      },

      requestErrorFocus: () => {
        set((state) => {
          state.errorFocusRequest += 1;
        });
      },

      registerField: (config) => {
        const fieldPath = resolveFieldPath(config.name);
        const fieldName = formatObjectPath(fieldPath);
        const publicFieldName = config.name.startsWith(internalPathPrefix)
          ? (config.submissionErrorKey ?? fieldName)
          : config.name;
        // Mounting a field is an authoritative transition — it adds a value to
        // the snapshot every other field's schema can see — so it invalidates
        // every in-flight validation. Reschedule the ones belonging to OTHER
        // fields; without this, a field whose validation was in flight silently
        // keeps its previous error.
        //
        // A section gated on another field's value is exactly this case: the
        // gate field's post-change revalidation is dropped by the very mount
        // that change caused, so its now-stale "required" error survives until
        // the field is blurred again.
        // Another HOLDER of a mounted field, not a fresh registration: the
        // record below carries untouched, unblurred, undirty meta, and the
        // rules that stand are the mounted field's.
        const holders = fieldHolders.get(fieldName) ?? 0;
        fieldHolders.set(fieldName, holders + 1);
        if (holders > 0 && fieldRecords.has(fieldName)) return;

        const supersededFields = collectSupersededFields(
          fieldRecords,
          fieldName,
        );
        const seeded =
          config.initialValue === undefined
            ? seedValueAt(fieldPath, get().getFormValues())
            : config.initialValue;
        invalidateAllValidations();
        set((state) => {
          state.isValidating = false;
          clearFieldValidating(fieldRecords);

          const dormant = dormantRecords.get(fieldName);
          const hasDormantValue = dormant !== undefined;
          const value = hasDormantValue ? dormant.value : seeded;
          const standingErrors = Object.hasOwn(
            state.errors.fieldErrors,
            fieldName,
          )
            ? state.errors.fieldErrors[fieldName]
            : undefined;
          const hasStandingErrors =
            Array.isArray(standingErrors) && standingErrors.length > 0;

          if (hasDormantValue) {
            dormantRecords.delete(fieldName);
          }

          const fieldState: FieldState = {
            path: dormant?.path ?? fieldPath,
            submissionErrorKey:
              dormant?.submissionErrorKey ??
              config.submissionErrorKey ??
              (publicFieldName === fieldName ? undefined : publicFieldName),
            initialValue: seeded,
            validation: config.validation,
            value,
            meta: {
              isValidating: false,
              isTouched: hasDormantValue || hasStandingErrors,
              isBlurred: hasStandingErrors,
              isDirty: hasDormantValue || hasStandingErrors,
              isValid: hasStandingErrors ? false : !config.validation,
            },
          };

          fieldRecords.set(fieldName, fieldState);
          syncPublicFields(state.fields, fieldRecords);
          syncPublicFields(state.dormantValues, dormantRecords);

          state.isValid = calculateFormValidity(
            fieldRecords,
            state.errors.formErrors,
          );
        });

        supersededFields.forEach((name) => {
          void get().pathOperations?.validateField(name);
        });
      },

      unregisterField: (fieldReference, options) => {
        // Check if field exists before updating to avoid unnecessary renders
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          fieldReference,
        );
        const holders = fieldHolders.get(fieldName) ?? 0;
        if (holders > 1) {
          // Still held, so still mounted.
          fieldHolders.set(fieldName, holders - 1);
          return;
        }
        fieldHolders.delete(fieldName);
        fieldsToShowErrorsOf.delete(fieldName);
        if (fieldRecords.has(fieldName)) {
          // Unmounting removes a value from the snapshot, so it invalidates
          // every in-flight validation for the same reason `registerField`
          // does — and the surviving fields' validations must be rescheduled.
          const supersededFields = collectSupersededFields(
            fieldRecords,
            fieldName,
          );
          invalidateAllValidations();
          set((state) => {
            state.isValidating = false;
            clearFieldValidating(fieldRecords);

            const field = fieldRecords.get(fieldName);
            if (field) {
              if (
                options?.preserveValue === false &&
                field.value !== undefined
              ) {
                state.fieldDiscardVersion += 1;
              }
              dormantRecords.set(fieldName, {
                path: resolveStoredFieldPath(fieldName, field),
                submissionErrorKey: field.submissionErrorKey,
                initialValue: field.initialValue,
                validation: field.validation,
                value:
                  options?.preserveValue === false ? undefined : field.value,
                meta: {
                  isValidating: false,
                  isTouched: true,
                  isBlurred: true,
                  isDirty: true,
                  isValid:
                    options?.preserveValue === false
                      ? !field.validation
                      : field.meta.isValid,
                },
              });
            } else {
              dormantRecords.delete(fieldName);
            }

            fieldRecords.delete(fieldName);
            syncPublicFields(state.fields, fieldRecords);
            syncPublicFields(state.dormantValues, dormantRecords);

            // Clean up any errors for this field
            if (Object.hasOwn(state.errors.fieldErrors, fieldName)) {
              // eslint-disable-next-line @typescript-eslint/no-unused-vars
              const { [fieldName]: _removed, ...remainingFieldErrors } =
                state.errors.fieldErrors;
              state.errors = {
                formErrors: state.errors.formErrors,
                fieldErrors: remainingFieldErrors,
              };
            }

            // Recalculate form validity
            state.isValid = calculateFormValidity(
              fieldRecords,
              state.errors.formErrors,
            );
          });

          supersededFields.forEach((name) => {
            void get().pathOperations?.validateField(name);
          });
        }
      },

      setErrors: (errors) => {
        invalidateAllValidations();

        if (errors === null) {
          set((state) => {
            state.isValidating = false;
            clearFieldValidating(fieldRecords);

            // setErrors marks fields named by server errors invalid. Clearing
            // those errors after a successful submission must also clear that
            // server-owned invalid state; fields without client validation are
            // otherwise never revalidated and can leave the form invalid.
            Object.keys(state.errors.fieldErrors).forEach((fieldName) => {
              updateFieldMeta(fieldRecords, fieldName, { isValid: true });
            });
            state.errors = { formErrors: [], fieldErrors: {} };
            state.isValid = calculateFormValidity(fieldRecords, []);
            syncPublicFields(state.fields, fieldRecords);
          });
          return;
        }

        const normalizedErrors = normalizeSubmissionErrors(
          errors,
          fieldRecords,
        );

        set((state) => {
          state.isValidating = false;
          clearFieldValidating(fieldRecords);

          state.errors = normalizedErrors;
          Object.entries(normalizedErrors.fieldErrors).forEach(
            ([fieldName, fieldErrors]) => {
              if (!fieldErrors || fieldErrors.length === 0) return;
              updateFieldMeta(fieldRecords, fieldName, {
                isValid: false,
                isTouched: true,
                isBlurred: true,
                isDirty: true,
              });
            },
          );
          state.isValid = calculateFormValidity(
            fieldRecords,
            normalizedErrors.formErrors,
          );
          syncPublicFields(state.fields, fieldRecords);
        });
      },

      setFieldValue: (fieldReference, value) => {
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          fieldReference,
        );
        const existingField =
          fieldRecords.get(fieldName) ?? dormantRecords.get(fieldName);
        const fieldPath = existingField
          ? resolveStoredFieldPath(fieldName, existingField)
          : resolveFieldPath(fieldReference);
        if (!fieldRecords.has(fieldName)) {
          // A host may stage a value for a field that is not currently
          // mounted (Architect's undo/redo). The write is parked in dormant
          // storage for the field's next registration: it is not validated,
          // owns no errors, and stays out of the form's output until then.
          //
          // A path nothing has held yet is measured against the document's
          // own reading of it, the baseline `rebaseToDocument` gives a parked
          // field: a host restating on opening a value the document already
          // holds has changed nothing, and measured against nothing it would
          // report a freshly opened form dirty.
          const existing = dormantRecords.get(fieldName);
          const document = storeOptions.getInitialValues?.();
          const initialValue =
            existing === undefined && document !== undefined
              ? readDocumentAt(document, fieldPath)
              : existing?.initialValue;
          set((state) => {
            dormantRecords.set(fieldName, {
              path: existing?.path ?? fieldPath,
              submissionErrorKey: existing?.submissionErrorKey,
              initialValue,
              validation: existing?.validation,
              value,
              meta: {
                isValidating: false,
                isTouched: true,
                isBlurred: true,
                isDirty: true,
                isValid: existing?.meta.isValid ?? true,
              },
            });
            // A field can hold errors from a submit and then be unmounted (a
            // collapsed section) before a host stages a new value for it. The
            // messages outlive the mount, and Architect's Issues panel reads
            // this map directly, so a row for a value that no longer exists
            // would survive with nothing on screen to correct.
            discardFieldErrors(state, fieldName, fieldRecords);
            state.isDirty = true;
            syncPublicFields(state.dormantValues, dormantRecords);
          });
          return;
        }

        // Capture the sibling fields whose in-flight validation the write
        // below invalidates, so they can be revalidated against the new
        // values. The changed field itself is excluded: its component owns
        // rescheduling its (debounced) validate-on-change.
        const supersededFields = collectSupersededFields(
          fieldRecords,
          fieldName,
        );

        fieldsToShowErrorsOf.delete(fieldName);
        invalidateAllValidations();
        set((state) => {
          state.isValidating = false;
          clearFieldValidating(fieldRecords);

          const field = fieldRecords.get(fieldName);
          if (!field) return;
          fieldRecords.set(fieldName, {
            ...field,
            value,
            meta: {
              ...field.meta,
              isDirty: true,
              isTouched: true,
            },
          });
          discardFieldErrors(state, fieldName, fieldRecords);
          state.isDirty = true;
          syncPublicFields(state.fields, fieldRecords);
        });

        supersededFields.forEach((name) => {
          void get().pathOperations?.validateField(name);
        });
      },

      setFieldTouched: (field, touched) => {
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          field,
        );
        set((state) => {
          const fieldState = updateFieldMeta(fieldRecords, fieldName, {
            isTouched: touched,
          });
          if (!fieldState) return;
          syncPublicFields(state.fields, fieldRecords);
        });
      },

      setFieldBlurred: (field) => {
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          field,
        );
        set((state) => {
          const fieldState = updateFieldMeta(fieldRecords, fieldName, {
            isBlurred: true,
          });
          if (!fieldState) return;
          syncPublicFields(state.fields, fieldRecords);
        });
      },

      getFieldState: (field) => {
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          field,
        );
        return (
          fieldRecords.get(fieldName) ??
          dormantRecords.get(fieldName) ??
          undefined
        );
      },

      /**
       * The value at `fieldName`, from whichever of three places the form
       * holds it: a field of its own, leaves registered BENEATH it, or a
       * compound field registered at an ANCESTOR of it.
       *
       * The field maps are exact-string-keyed and carry no hierarchy, so the
       * name a value is readable at and the name it is registered under come
       * apart in both directions. A form that registers `parameters.type` and
       * `parameters.min` never registers `parameters` at all; a form that
       * registers `parameters` whole never registers `parameters.type`. Both
       * names are nonetheless there in the form's own output, so a read that
       * stopped at the exact key would report `undefined` for a value every
       * other consumer can see — and a caller layering live values over
       * committed ones would take that as "not in the form" and revive the
       * committed one. A name with no field of its own therefore falls through
       * to the assembled output whenever a registered field sits beneath it or
       * above it. It is the whole-form assembly and not just the subtree,
       * because both directions resolve against the same object. A field
       * registered AT the name is still read as itself, on the terms every
       * other value read uses — that is the value its own control is showing.
       *
       * The result is returned by IDENTITY while it stays deep-equal to the
       * last one handed out, because `getFormValues` builds a fresh object
       * every call: without that, a component selecting a container would
       * re-render on every unrelated keystroke in the form, and any effect
       * depending on the value would loop. Exact-name reads never reach any of
       * this.
       *
       * REGISTERED fields above or below outrank a dormant field sitting at
       * the name itself, because `getFormValues` is built from registered
       * fields alone. `clearValue` is what makes that ordering load-bearing:
       * clearing a container parks a dormant `undefined` at its name, and
       * taking that ahead of the leaves would leave every later read of the
       * container answering `undefined` — permanently, since nothing registers
       * at a container name to displace it.
       *
       * DORMANT ancestors are excluded for the same reason dormant leaves are:
       * an unmounted field contributes nothing to `getFormValues`, so there is
       * no assembled object to read a sub-path out of.
       */
      getValue: (fieldReference) => {
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          fieldReference,
        );
        const registered = fieldRecords.get(fieldName);
        if (registered) return registered.value;

        const containerPath = parseFieldReference(fieldReference);
        if (
          containerPath &&
          (hasDescendantField(fieldRecords, containerPath) ||
            hasRegisteredAncestor(fieldRecords, containerPath))
        ) {
          // `getFormValues` assembles its output out of `FieldValue` leaves,
          // so every node within it is itself a `FieldValue`.
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          const assembled = readObjectPath(
            get().getFormValues(),
            containerPath,
          ) as FieldValue;
          const containerName = formatObjectPath(containerPath);

          if (containerValues.has(containerName)) {
            const previous = containerValues.get(containerName);
            if (isEqual(previous, assembled)) return previous;
          }

          containerValues.set(containerName, assembled);
          return assembled;
        }

        // Dormant leaves contribute nothing to `getFormValues`, so a container
        // held only by them assembles to nothing at all.
        return dormantRecords.get(fieldName)?.value;
      },

      /**
       * Whether the form holds anything at `fieldName` — a registered field, a
       * dormant one, leaves registered beneath it, or a registered field above
       * it that owns the subtree the name sits in.
       *
       * Separate from `getValue` because a value read collapses "the form owns
       * nothing here" and "the form owns `undefined` here" into the same
       * answer, and a caller merging live values over committed ones has to
       * tell those apart: before the leaves of a container register, the
       * committed value is the only one there is. A registered ANCESTOR
       * answers `true` whatever the assembled sub-path currently reads as —
       * the form owns that subtree, so a sub-path missing from it is a value
       * the person has emptied, not one the form has yet to hold.
       *
       * DORMANT ancestors are excluded, matching `getValue`: an unmounted
       * field is not part of the form's output, so it owns no subtree here.
       */
      hasValue: (fieldReference) => {
        if (get().getFieldState(fieldReference) !== undefined) return true;

        const containerPath = parseFieldReference(fieldReference);
        if (!containerPath) return false;

        return (
          hasDescendantField(fieldRecords, containerPath) ||
          hasDescendantField(dormantRecords, containerPath) ||
          hasRegisteredAncestor(fieldRecords, containerPath)
        );
      },

      /**
       * Clear `fieldName` everywhere the form holds it — the same three places
       * `getValue` reads it from, resolved in the same order: a field of its
       * own, the leaves registered BENEATH it, and the compound field
       * registered at an ANCESTOR of it.
       *
       * The name resolves to a FIELD before it is read structurally, exactly
       * as every other operation on this store resolves one. An opaque name is
       * a single segment that happens to contain a dot (`favorite.color`, what
       * `Field nameMode="opaque"` registers and publishes), so interpreting it
       * structurally parks an `undefined` at a nested name nothing is
       * registered under and leaves the field it actually names holding its
       * value — readable through the alias, and still submitted.
       *
       * `setFieldValue(name, undefined)` clears nothing when the value is held
       * as a tree of leaves rather than as one field, and DORMANT descendants
       * have to go too: an unmounted field's parked value outranks
       * `initialValue` when it next registers, so a leaf left behind here comes
       * straight back the moment anything re-registers it.
       *
       * A name a registered ANCESTOR supplies is cleared INSIDE that
       * ancestor's value — a fresh copy of it with the sub-path dropped,
       * written through `setFieldValue` like any other value, so subscribers
       * and dirty tracking see it as the change it is. Parking an `undefined`
       * at the name alone would clear nothing at all, because the read takes
       * the registered ancestor over a dormant field sitting at the name. An
       * ancestor holding nothing at the sub-path — a string where the name
       * expects an object, a key it never carried — is left exactly as it is
       * rather than rebuilt around a value it never had.
       *
       * A REGISTERED field at the name gets this same ancestor write, not just
       * its own value cleared: while it stays mounted, `getFormValues` replays
       * it OVER its ancestor, so the ancestor's stale value is invisible either
       * way. But the leaf can unmount later — a conditional field whose
       * governing value just changed, which is exactly when clearing one
       * matters — and an unmounted field contributes nothing to
       * `getFormValues`. Skipping the ancestor write here would leave its
       * stale sub-path to resurface the moment the leaf goes dormant, silently
       * reviving data the person just cleared.
       */
      clearValue: (fieldReference) => {
        const pathOperations = get().pathOperations;
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          fieldReference,
        );
        const existingField =
          fieldRecords.get(fieldName) ?? dormantRecords.get(fieldName);
        // A field of its own answers for its own name, whatever that name
        // reads like structurally.
        const containerPath = existingField
          ? resolveStoredFieldPath(fieldName, existingField)
          : parseFieldReference(fieldReference);

        if (!containerPath || !pathOperations) {
          get().setFieldValue(fieldReference, undefined);
          return;
        }

        // A path can only be registered or dormant, never both, so the two
        // passes cannot name the same field twice.
        const descendants = [
          ...collectDescendantPaths(fieldRecords, containerPath),
          ...collectDescendantPaths(dormantRecords, containerPath),
        ];
        const ancestorPaths = collectRegisteredAncestorPaths(
          fieldRecords,
          containerPath,
        );

        get().setFieldValue(fieldReference, undefined);
        descendants.forEach((path) => {
          pathOperations.setFieldValue(path, undefined);
        });

        ancestorPaths.forEach((ancestorPath) => {
          const ancestor = fieldRecords.get(formatObjectPath(ancestorPath));
          if (!ancestor) return;

          // A copy of a `FieldValue` with one sub-path dropped out of it is
          // itself a `FieldValue`: `omitValue` only ever removes a key from a
          // container it has already copied.
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          const clearedAncestorValue = omitValue(
            ancestor.value,
            containerPath.slice(ancestorPath.length),
          ) as FieldValue;
          // Identity is `omitValue`'s report that the value held nothing at
          // the sub-path. Writing anyway would mark a field dirty over a value
          // the person never had.
          if (clearedAncestorValue === ancestor.value) return;

          pathOperations.setFieldValue(ancestorPath, clearedAncestorValue);
        });
      },

      getFormValues: () => formValuesOf(fieldRecords),

      getFormErrors: () => {
        const state = get();
        if (!state.errors) return null;

        // Return form-level errors from flattened structure
        const formErrors = state.errors.formErrors;
        return formErrors.length > 0 ? formErrors : null;
      },

      getFieldErrors: (field) => {
        const state = get();
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          field,
        );
        if (!state.errors) return null;

        // Return field errors from flattened structure
        // Return null if no errors or empty array (consistent API)
        const fieldErrors = Object.hasOwn(state.errors.fieldErrors, fieldName)
          ? state.errors.fieldErrors[fieldName]
          : undefined;
        return fieldErrors && fieldErrors.length > 0 ? fieldErrors : null;
      },
      validateField: async (fieldReference, options) => {
        const state = get();
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          fieldReference,
        );
        const field = fieldRecords.get(fieldName);
        // Whole-form validation owns the current snapshot. A delayed
        // validate-on-change callback is redundant and must not cancel a
        // submission that is already validating the same values.
        if (!field?.validation || state.isValidating) return;
        const validationToken = beginFieldValidation(fieldName);
        if (options?.showErrors === true) fieldsToShowErrorsOf.add(fieldName);
        if (options?.showErrors === false) {
          fieldsToShowErrorsOf.delete(fieldName);
        }
        const isCurrentValidation = () =>
          fieldValidationTokens.get(fieldName) === validationToken;

        set((draft) => {
          const form = draft;
          form.isValidating = false;
          const currentField = updateFieldMeta(fieldRecords, fieldName, {
            isValidating: true,
          });
          if (currentField) {
            syncPublicFields(form.fields, fieldRecords);
          }
        });

        try {
          const result = await validateFieldValue(
            field.value,
            field.validation,
            state.getFormValues(),
          );

          if (!isCurrentValidation()) return;
          const showErrors = fieldsToShowErrorsOf.delete(fieldName);

          if (!result.success) {
            set((draft) => {
              const form = draft;
              const draftField = updateFieldMeta(fieldRecords, fieldName, {
                isValidating: false,
                isValid: false,
                ...(showErrors
                  ? { isTouched: true, isBlurred: true, isDirty: true }
                  : {}),
              });
              if (draftField) {
                const prevFormErrors = form.errors ?? {
                  formErrors: [],
                  fieldErrors: {},
                };

                form.errors = {
                  formErrors: prevFormErrors.formErrors,
                  fieldErrors: {
                    ...prevFormErrors.fieldErrors,
                    [fieldName]: result.error.issues.map(
                      (issue) => issue.message,
                    ),
                  },
                };

                // Update form-level isValid (considers both field and form-level errors)
                form.isValid = calculateFormValidity(
                  fieldRecords,
                  form.errors.formErrors,
                );
                syncPublicFields(form.fields, fieldRecords);
              }
            });
          } else {
            set((draft) => {
              const form = draft;
              const currentField = updateFieldMeta(fieldRecords, fieldName, {
                isValidating: false,
                isValid: true,
              });
              if (currentField) {
                // Remove errors for this field when validation succeeds
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { [fieldName]: _removed, ...remainingFieldErrors } =
                  form.errors.fieldErrors;
                form.errors = {
                  formErrors: form.errors.formErrors,
                  fieldErrors: remainingFieldErrors,
                };

                // Update form-level isValid (considers both field and form-level errors)
                form.isValid = calculateFormValidity(
                  fieldRecords,
                  form.errors.formErrors,
                );
                syncPublicFields(form.fields, fieldRecords);
              }
            });
          }
        } catch {
          if (!isCurrentValidation()) return;
          const showErrors = fieldsToShowErrorsOf.delete(fieldName);
          set((draft) => {
            const form = draft;
            const currentField = updateFieldMeta(fieldRecords, fieldName, {
              isValid: false,
              isValidating: false,
              ...(showErrors
                ? { isTouched: true, isBlurred: true, isDirty: true }
                : {}),
            });
            if (currentField) {
              // Add error to the unified error store
              form.errors = {
                formErrors: form.errors.formErrors,
                fieldErrors: {
                  ...form.errors.fieldErrors,
                  [fieldName]: [
                    resolveIntl(storeOptions.getIntl?.()).formatMessage(
                      commonMessages.genericError,
                    ),
                  ],
                },
              };

              // Update form-level isValid (considers both field and form-level errors)
              form.isValid = calculateFormValidity(
                fieldRecords,
                form.errors.formErrors,
              );
              syncPublicFields(form.fields, fieldRecords);
            }
          });
        }
      },

      evaluateFields: async () => {
        const formValues = get().getFormValues();
        const verdicts = await Promise.all(
          Array.from(fieldRecords.entries()).map(
            async ([fieldName, fieldState]): Promise<
              readonly [string, string[]]
            > => {
              if (!fieldState?.validation) return [fieldName, []];
              try {
                const result = await validateFieldValue(
                  fieldState.value,
                  fieldState.validation,
                  formValues,
                );
                return [
                  fieldName,
                  result.success
                    ? []
                    : result.error.issues.map((issue) => issue.message),
                ];
              } catch {
                // As `validateField` reports a rule that throws.
                return [
                  fieldName,
                  [
                    resolveIntl(storeOptions.getIntl?.()).formatMessage(
                      commonMessages.genericError,
                    ),
                  ],
                ];
              }
            },
          ),
        );
        const failing: Record<string, string[]> = {};
        for (const [fieldName, messages] of verdicts) {
          if (messages.length === 0) continue;
          Object.defineProperty(failing, fieldName, {
            configurable: true,
            enumerable: true,
            value: messages,
            writable: true,
          });
        }
        return failing;
      },

      validateForm: async () => {
        const state = get();
        const fields = fieldRecords;
        const formValues = state.getFormValues();
        const validationToken = beginFormValidation();
        const isCurrentValidation = () =>
          formValidationToken === validationToken;
        const fieldErrors: Record<string, string[]> = {};

        set((draft) => {
          draft.isValidating = true;
          clearFieldValidating(fieldRecords);
          syncPublicFields(draft.fields, fieldRecords);
        });

        // Collect field meta updates to apply in a single batch
        const fieldMetaUpdates = new Map<
          string,
          { isValid: boolean; markAsTouched?: boolean }
        >();

        // First validate all fields
        const fieldValidationPromises = Array.from(fields.entries()).map(
          async ([fieldName, fieldState]) => {
            if (!fieldState?.validation) return { fieldName, success: true };

            const result = await validateFieldValue(
              fieldState.value,
              fieldState.validation,
              formValues,
            );

            return { fieldName, result };
          },
        );
        type FieldValidationResult = Awaited<
          (typeof fieldValidationPromises)[number]
        >;
        let fieldResults: FieldValidationResult[];

        try {
          fieldResults = await Promise.all(fieldValidationPromises);
        } catch (error) {
          if (!isCurrentValidation()) return false;
          set((draft) => {
            draft.isValidating = false;
          });
          throw error;
        }

        if (!isCurrentValidation()) return false;

        // Process validation results and collect errors and meta updates
        fieldResults.forEach(({ fieldName, result }) => {
          if (!result) {
            // A field without client validation is intrinsically valid at this
            // stage. This also clears any invalid flag previously owned by a
            // server response before a subsequent successful submission.
            fieldMetaUpdates.set(fieldName, { isValid: true });
          } else if (!result.success) {
            // Each result is already scoped to one registered field. Preserve
            // every issue regardless of its nested object/array path.
            const combinedErrors = result.error.issues.map(
              (issue) => issue.message,
            );

            if (combinedErrors.length > 0) {
              Object.defineProperty(fieldErrors, fieldName, {
                configurable: true,
                enumerable: true,
                value: combinedErrors,
                writable: true,
              });
            }

            // Mark for update: touched, blurred, dirty, and invalid
            fieldMetaUpdates.set(fieldName, {
              isValid: false,
              markAsTouched: true,
            });
          } else {
            // Field is valid
            fieldMetaUpdates.set(fieldName, { isValid: true });
          }
        });

        // Apply all updates in a single batch
        set((draft) => {
          draft.isValidating = false;

          // Apply field meta updates
          fieldMetaUpdates.forEach(({ isValid, markAsTouched }, fieldName) => {
            updateFieldMeta(fieldRecords, fieldName, {
              isValid,
              ...(markAsTouched
                ? {
                    isTouched: true,
                    isBlurred: true,
                    isDirty: true,
                  }
                : {}),
            });
          });

          // Update the unified error store, preserving any existing form-level errors
          const existingFormErrors = draft.errors.formErrors;

          if (Object.keys(fieldErrors).length > 0) {
            draft.errors = {
              formErrors: existingFormErrors,
              fieldErrors,
            };
            draft.isValid = false;
          } else {
            draft.errors = {
              formErrors: existingFormErrors,
              fieldErrors: {},
            };
            // Only mark as valid if there are no form-level errors either
            draft.isValid = existingFormErrors.length === 0;
          }
          syncPublicFields(draft.fields, fieldRecords);
        });

        return Object.keys(fieldErrors).length === 0;
      },

      setSubmitting: (submitting) => {
        set((state) => {
          const form = state;
          if (!form) return;

          form.isSubmitting = submitting;
        });
      },

      submitForm: async () => {
        const state = get();

        if (!state.submitHandler) {
          // eslint-disable-next-line no-console
          console.warn('No submit handler registered');
          return;
        }

        const values = state.getFormValues();
        await state.submitHandler(values);
      },

      resetForm: () => {
        fieldsToShowErrorsOf.clear();
        invalidateAllValidations();
        set((state) => {
          // Reset all fields to their initial values (inline to avoid nested set calls)
          fieldRecords.forEach((fieldState, fieldName) => {
            fieldRecords.set(fieldName, {
              ...fieldState,
              value: fieldState.initialValue,
              meta: {
                isValidating: false,
                isTouched: false,
                isBlurred: false,
                isDirty: false,
                // Fields without validation are valid by default
                isValid: !fieldState.validation,
              },
            });
          });

          // Reset form-level state
          state.errors = { formErrors: [], fieldErrors: {} };
          state.isSubmitting = false;
          state.isValidating = false;
          state.isDirty = false;
          syncPublicFields(state.fields, fieldRecords);
          state.isValid = calculateFormValidity(fieldRecords, []);
        });
      },

      resetField: (fieldReference) => {
        const fieldName = resolveRegisteredFieldName(
          fieldRecords,
          dormantRecords,
          fieldReference,
        );
        if (!fieldRecords.has(fieldName)) return;

        fieldsToShowErrorsOf.delete(fieldName);
        invalidateAllValidations();
        set((state) => {
          state.isValidating = false;
          clearFieldValidating(fieldRecords);

          const fieldConfig = fieldRecords.get(fieldName);
          if (!fieldConfig) return;

          const initialValue = fieldConfig.initialValue;

          fieldRecords.set(fieldName, {
            ...fieldConfig,
            value: initialValue,
            meta: {
              isValidating: false,
              isTouched: false,
              isBlurred: false,
              isDirty: false,
              // Fields without validation are valid by default
              isValid: !fieldConfig.validation,
            },
          });
          syncPublicFields(state.fields, fieldRecords);

          // Remove errors for this field from the unified error store
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { [fieldName]: _removed, ...remainingFieldErrors } =
            state.errors.fieldErrors;

          state.errors = {
            formErrors: state.errors.formErrors,
            fieldErrors: remainingFieldErrors,
          };

          // Update form-level isValid (considers both field and form-level errors)
          state.isValid = calculateFormValidity(
            fieldRecords,
            state.errors.formErrors,
          );
        });
      },
    })),
  );
};
