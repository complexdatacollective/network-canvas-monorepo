import { describe, expect, it } from 'vitest';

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
});
