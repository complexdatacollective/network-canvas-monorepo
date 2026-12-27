import { afterEach, describe, expect, it } from 'vitest';

import {
  hasDirtyNestedDraft,
  nestedDrafts,
  registerStageDialogDraft,
} from '../editorDrafts.ts';

const fireBeforeUnload = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

describe('the unsaved work in the editors besides the stage', () => {
  let forget: (() => void) | undefined;

  afterEach(() => {
    forget?.();
    forget = undefined;
  });

  it('counts an editor with changes, while it is open', () => {
    let dirty = false;
    forget = nestedDrafts.register(() => dirty);
    expect(hasDirtyNestedDraft()).toBe(false);

    dirty = true;
    expect(hasDirtyNestedDraft()).toBe(true);

    forget();
    expect(hasDirtyNestedDraft()).toBe(false);
  });

  /**
   * A row being written in one of the stage editor's dialogs is work that
   * leaving would lose, but the dialog is not an open editor of its own: the
   * lock between tabs already treats the stage editor round it as open.
   */
  it('counts a stage dialog’s draft as unsaved work, not as an open editor', () => {
    let dirty = false;
    forget = registerStageDialogDraft(() => dirty);

    expect(nestedDrafts.hasOpen()).toBe(false);
    expect(hasDirtyNestedDraft()).toBe(false);
    expect(fireBeforeUnload().defaultPrevented).toBe(false);

    dirty = true;
    expect(hasDirtyNestedDraft()).toBe(true);
    expect(fireBeforeUnload().defaultPrevented).toBe(true);
    expect(nestedDrafts.hasOpen()).toBe(false);

    forget();
    expect(hasDirtyNestedDraft()).toBe(false);
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });
});
