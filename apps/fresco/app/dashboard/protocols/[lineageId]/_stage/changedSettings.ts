import { cloneDeep, get, isEqual, set, unset } from 'es-toolkit/compat';

import type { StageFormDraft } from '@codaco/protocol-builder/stageDocument';

export type ChangedSetting = Readonly<{
  /** Where the setting is in the stage, or null for all without a field. */
  name: string | null;
  /** The label of the field. Null for the name of the stage and for the rest. */
  label: string | null;
  saved: unknown;
  changed: unknown;
}>;

export type SettingBesideDraft = ChangedSetting &
  Readonly<{
    inDraft: unknown;
    /** Whether another person has changed the same setting. */
    isChangedTwice: boolean;
  }>;

type Field = Readonly<{ name: string; label: string }>;

/** An empty control holds nothing, whichever way it says so. */
const isBlank = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

const isSame = (one: unknown, other: unknown) =>
  (isBlank(one) && isBlank(other)) || isEqual(one, other);

export const isSameStage = (one: StageFormDraft, other: StageFormDraft) =>
  [...new Set([...Object.keys(one), ...Object.keys(other)])].every((key) =>
    isSame(one[key], other[key]),
  );

export const STAGE_NAME = 'label';

/**
 * What differs between a stage as it was opened and as it is in the form: one
 * entry for each field on the page, and one for everything that has no field
 * there, such as a change to the codebook.
 */
export function changedSettings({
  fields,
  saved,
  changed,
  hasOtherChanges,
}: Readonly<{
  fields: readonly Field[];
  saved: StageFormDraft;
  changed: StageFormDraft;
  hasOtherChanges: boolean;
}>): readonly ChangedSetting[] {
  const labels = new Map(fields.map(({ name, label }) => [name, label]));
  labels.delete(STAGE_NAME);
  const settings = [
    { name: STAGE_NAME, label: null },
    ...Array.from(labels, ([name, label]) => ({ name, label })),
  ].flatMap(({ name, label }) => {
    const setting = {
      name,
      label,
      saved: get(saved, name),
      changed: get(changed, name),
    };
    return isSame(setting.saved, setting.changed) ? [] : [setting];
  });

  const rest = cloneDeep(changed);
  for (const { name, saved: value } of settings) {
    if (value === undefined) unset(rest, name);
    else set(rest, name, value);
  }
  return hasOtherChanges || !isSameStage(rest, saved)
    ? [
        ...settings,
        { name: null, label: null, saved: undefined, changed: undefined },
      ]
    : settings;
}

/**
 * The changes, each with what the draft of the protocol has for the setting
 * now. `stored` is the stage in the draft, or null if it is not in there.
 * `isSharedChanged` is about the changes that the stage shares with others.
 */
export const besideDraft = (
  changes: readonly ChangedSetting[],
  stored: StageFormDraft | null,
  isSharedChanged: boolean,
): readonly SettingBesideDraft[] =>
  changes.map((change) => {
    if (change.name === null) {
      return {
        ...change,
        inDraft: change.saved,
        isChangedTwice: isSharedChanged,
      };
    }
    if (stored === null) {
      return { ...change, inDraft: change.saved, isChangedTwice: false };
    }
    const inDraft = get(stored, change.name);
    return {
      ...change,
      inDraft,
      isChangedTwice: !isSame(inDraft, change.saved),
    };
  });
