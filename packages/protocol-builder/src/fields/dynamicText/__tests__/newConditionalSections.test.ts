import { describe, expect, it, vi } from 'vitest';

import { createNewConditionalSections } from '../newConditionalSections.ts';

const documentWith = (...metas: readonly unknown[]) => ({
  content: metas.map((meta) => ({
    attrs: { meta },
    content: [{ attrs: { key: 'otherwise', meta: null } }],
  })),
});

describe('createNewConditionalSections', () => {
  it('knows a section by the object that says what its cases depend on', () => {
    const sections = createNewConditionalSections();
    const meta = { kind: 'conditions' };
    sections.begin(meta);

    expect(sections.of(meta)).toEqual({
      phase: 'choosing',
      keyboardIn: null,
    });
    expect(sections.of({ kind: 'conditions' })).toBeUndefined();
  });

  it('keeps a section that is still in the document, wherever it is', () => {
    const sections = createNewConditionalSections();
    const meta = { kind: 'conditions' };
    sections.begin(meta);
    sections.record(meta, { phase: 'settings', keyboardIn: 'settings' });

    sections.keepOnlyIn({
      content: [{ content: [documentWith({ kind: 'conditions' }, meta)] }],
    });

    expect(sections.of(meta)?.phase).toBe('settings');
  });

  it('forgets a section that has been deleted, or left', () => {
    const sections = createNewConditionalSections();
    const deleted = { kind: 'conditions' };
    const left = { kind: 'conditions' };
    sections.begin(deleted);
    sections.begin(left);

    sections.keepOnlyIn(documentWith(left));
    expect(sections.of(deleted)).toBeUndefined();
    expect(sections.of(left)).toBeDefined();

    sections.end(left);
    expect(sections.of(left)).toBeUndefined();
  });

  it('knows a section by what its cases depended on before too, for Undo', () => {
    const sections = createNewConditionalSections();
    const chosen = { kind: 'number' };
    const first = { kind: 'conditions' };
    sections.begin(first);
    sections.replace(first, chosen);
    sections.record(first, { phase: 'settings' });
    expect(sections.of(chosen)?.phase).toBe('settings');

    sections.keepOnlyIn(documentWith(chosen));
    sections.keepOnlyIn(documentWith(first));
    expect(sections.of(first)?.phase).toBe('settings');

    sections.end(first);
    expect(sections.of(chosen)).toBeUndefined();
  });

  it('does not make a section new that is not', () => {
    const sections = createNewConditionalSections();
    const other = { kind: 'conditions' };
    sections.record(other, { phase: 'settings' });
    sections.replace(other, { kind: 'number' });
    expect(sections.of(other)).toBeUndefined();
  });

  it('says each change', () => {
    const sections = createNewConditionalSections();
    const heard = vi.fn();
    const meta = { kind: 'conditions' };
    const stop = sections.subscribe(heard);
    sections.begin(meta);
    sections.end(meta);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    sections.begin(meta);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
