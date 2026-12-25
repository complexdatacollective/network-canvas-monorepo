import { describe, expect, it } from 'vitest';

import { ProtocolObjectIdSchema } from '@codaco/protocol-validation';

import { stageChangeRewrite, stageRestoreRewrite } from '../openStageChange.ts';

const P1 = ProtocolObjectIdSchema.parse('0c1d2e3f-4a5b-4c6d-8e7f-000000000001');
const P2 = ProtocolObjectIdSchema.parse('0c1d2e3f-4a5b-4c6d-8e7f-000000000002');
const P3 = ProtocolObjectIdSchema.parse('0c1d2e3f-4a5b-4c6d-8e7f-000000000003');
const MINE = ProtocolObjectIdSchema.parse(
  '0c1d2e3f-4a5b-4c6d-8e7f-000000000004',
);
const FIELD_A = ProtocolObjectIdSchema.parse(
  '0c1d2e3f-4a5b-4c6d-8e7f-00000000000a',
);
const FIELD_B = ProtocolObjectIdSchema.parse(
  '0c1d2e3f-4a5b-4c6d-8e7f-00000000000b',
);

describe('stageChangeRewrite', () => {
  const stored = () => ({
    label: { en: 'Names' },
    behaviours: { minNodes: 1 },
    prompts: [
      { id: P1, text: { en: 'Name people' } },
      { id: P2, text: { en: 'Name more' } },
    ],
    form: {
      fields: [
        { id: FIELD_A, variable: 'a' },
        { id: FIELD_B, variable: 'b' },
      ],
    },
  });

  it('writes what the change wrote and keeps what the draft holds everywhere else', () => {
    const before = stored();
    const after = {
      ...stored(),
      prompts: [
        { id: P1, text: { en: 'Name everyone' } },
        { id: P2, text: { en: 'Name more' } },
      ],
    };
    const draft = {
      ...stored(),
      label: { en: 'Unsaved label' },
      prompts: [
        { id: P1, text: { en: 'Name people' } },
        { id: P2, text: { en: 'Unsaved prompt' } },
      ],
      onlyInDraft: true,
    };
    expect(stageChangeRewrite(before, after)(draft)).toEqual({
      ...draft,
      prompts: [
        { id: P1, text: { en: 'Name everyone' } },
        { id: P2, text: { en: 'Unsaved prompt' } },
      ],
    });
  });

  it('leaves a copy that already holds the change as it is', () => {
    const before = stored();
    const after = { ...stored(), label: { en: 'Better' } };
    expect(stageChangeRewrite(before, after)(after)).toEqual(after);
  });

  it('lets the change win where the draft wrote the same place', () => {
    const before = stored();
    const after = { ...stored(), label: { en: 'From the fix' } };
    const draft = { ...stored(), label: { en: 'Unsaved' } };
    expect(stageChangeRewrite(before, after)(draft).label).toEqual({
      en: 'From the fix',
    });
  });

  it('adds and removes keys the change added and removed', () => {
    const before = stored();
    const { behaviours: _behaviours, ...rest } = stored();
    const after = { ...rest, minNodesNotice: { en: 'Name one.' } };
    const next = stageChangeRewrite(before, after)(stored());
    expect(next).not.toHaveProperty('behaviours');
    expect(next.minNodesNotice).toEqual({ en: 'Name one.' });
  });

  it('adds, removes and reorders members with ids, keeping unsaved edits to those that stay', () => {
    const before = stored();
    const after = {
      ...stored(),
      prompts: [
        { id: P3, text: { en: 'New first' } },
        { id: P2, text: { en: 'Name more' } },
      ],
    };
    const draft = {
      ...stored(),
      prompts: [
        { id: P1, text: { en: 'Name people' } },
        { id: P2, text: { en: 'Unsaved prompt' } },
        { id: MINE, text: { en: 'Added in the draft' } },
      ],
    };
    expect(stageChangeRewrite(before, after)(draft).prompts).toEqual([
      { id: P3, text: { en: 'New first' } },
      { id: P2, text: { en: 'Unsaved prompt' } },
      { id: MINE, text: { en: 'Added in the draft' } },
    ]);
  });

  it('does not bring back a member the draft has deleted', () => {
    const before = stored();
    const after = {
      ...stored(),
      prompts: [
        { id: P2, text: { en: 'Name more' } },
        { id: P1, text: { en: 'Name people' } },
      ],
    };
    const draft = {
      ...stored(),
      prompts: [{ id: P2, text: { en: 'Name more' } }],
    };
    expect(stageChangeRewrite(before, after)(draft).prompts).toEqual([
      { id: P2, text: { en: 'Name more' } },
    ]);
  });

  it('keeps an unsaved edit to one field when the change edits another, matching fields by id', () => {
    const before = {
      form: {
        fields: [
          { id: FIELD_A, variable: 'a', prompt: 'A?' },
          { id: FIELD_B, variable: 'b', prompt: 'B?' },
        ],
      },
    };
    const after = {
      form: {
        fields: [
          { id: FIELD_A, variable: 'a', prompt: 'A, now?' },
          { id: FIELD_B, variable: 'b', prompt: 'B?' },
        ],
      },
    };
    const draft = {
      form: {
        fields: [
          { id: FIELD_A, variable: 'a', prompt: 'A?' },
          { id: FIELD_B, variable: 'b', prompt: 'B, edited' },
        ],
      },
    };
    expect(stageChangeRewrite(before, after)(draft).form).toEqual({
      fields: [
        { id: FIELD_A, variable: 'a', prompt: 'A, now?' },
        { id: FIELD_B, variable: 'b', prompt: 'B, edited' },
      ],
    });
  });

  it('matches answer options by the value they stand for', () => {
    const before = {
      options: [
        { label: 'Yes', value: 1 },
        { label: 'No', value: 0 },
      ],
    };
    const after = {
      options: [
        { label: 'Yes, always', value: 1 },
        { label: 'No', value: 0 },
      ],
    };
    const draft = {
      options: [
        { label: 'Yes', value: 1 },
        { label: 'No, never', value: 0 },
      ],
    };
    expect(stageChangeRewrite(before, after)(draft).options).toEqual([
      { label: 'Yes, always', value: 1 },
      { label: 'No, never', value: 0 },
    ]);
  });

  it('does not match members of a list nothing identifies by their position', () => {
    const before = { items: [{ text: 'one' }, { text: 'two' }] };
    const after = { items: [{ text: 'ONE' }, { text: 'two' }] };
    const draft = { items: [{ text: 'one' }, { text: 'two, edited' }] };
    expect(stageChangeRewrite(before, after)(draft).items).toEqual(draft.items);
  });

  it('merges a list of plain values as a set, keeping what the draft added', () => {
    const before = { matchProperties: ['name', 'age'] };
    const after = { matchProperties: ['name', 'email'] };
    const draft = { matchProperties: ['name', 'age', 'nickname'] };
    expect(stageChangeRewrite(before, after)(draft).matchProperties).toEqual([
      'name',
      'email',
      'nickname',
    ]);
  });

  it('keeps the draft’s own list when nothing matches its members to the change', () => {
    const before = { items: [{ text: 'one' }, { text: 'two' }] };
    const after = { items: [{ text: 'ONE' }] };
    const draft = {
      items: [{ text: 'one' }, { text: 'two' }, { text: 'three' }],
    };
    expect(stageChangeRewrite(before, after)(draft).items).toEqual(draft.items);
    // A list the draft has not changed takes the change.
    expect(stageChangeRewrite(before, after)(before).items).toEqual(
      after.items,
    );
  });

  it('removes a field the change removed, keeping the rest of the form as the draft holds it', () => {
    const before = stored();
    const after = {
      ...stored(),
      form: { fields: [{ id: FIELD_A, variable: 'a' }] },
    };
    const draft = {
      ...stored(),
      form: { ...stored().form, title: 'Kept' },
    };
    expect(stageChangeRewrite(before, after)(draft).form).toEqual({
      fields: [{ id: FIELD_A, variable: 'a' }],
      title: 'Kept',
    });
  });
});

describe('stageRestoreRewrite', () => {
  const base = () => ({
    label: { en: 'Names', es: 'Nombres' },
    behaviours: { minNodes: 1 },
    prompts: [
      { id: P1, text: { en: 'Name people' } },
      { id: P2, text: { en: 'Name more' } },
    ],
    items: [{ text: 'one' }],
  });

  it('keeps what the draft wrote and takes in what only they wrote', () => {
    const theirs = {
      ...base(),
      label: { en: 'Theirs', es: 'Suyos' },
      behaviours: { minNodes: 3 },
      prompts: [
        { id: P1, text: { en: 'Their prompt' } },
        { id: P2, text: { en: 'Their second prompt' } },
      ],
      items: [{ text: 'theirs' }],
    };
    const draft = {
      ...base(),
      label: { en: 'Mine', es: 'Nombres' },
      prompts: [
        { id: P1, text: { en: 'My prompt' } },
        { id: P2, text: { en: 'Name more' } },
      ],
      items: [{ text: 'mine' }],
    };
    expect(stageRestoreRewrite(base(), theirs)(draft)).toEqual({
      label: { en: 'Mine', es: 'Suyos' },
      behaviours: { minNodes: 3 },
      prompts: [
        { id: P1, text: { en: 'My prompt' } },
        { id: P2, text: { en: 'Their second prompt' } },
      ],
      items: [{ text: 'mine' }],
    });
  });

  it('makes the stored copy theirs', () => {
    const theirs = {
      ...base(),
      label: { en: 'Theirs', es: 'Nombres' },
      prompts: [{ id: P2, text: { en: 'Name more' } }],
    };
    expect(stageRestoreRewrite(base(), theirs)(base())).toEqual(theirs);
  });

  it('keeps a member that they deleted only when the draft changed it', () => {
    const theirs = { ...base(), prompts: [] };
    const draft = {
      ...base(),
      prompts: [
        { id: P1, text: { en: 'My prompt' } },
        { id: P2, text: { en: 'Name more' } },
      ],
    };
    expect(stageRestoreRewrite(base(), theirs)(draft).prompts).toEqual([
      { id: P1, text: { en: 'My prompt' } },
    ]);
    expect(stageChangeRewrite(base(), theirs)(draft).prompts).toEqual([]);
  });

  it('keeps a setting that they emptied only when the draft changed it', () => {
    const before = {
      ...base(),
      interviewScript: { en: 'Read this' },
      form: { title: { en: 'About', es: 'Sobre' }, note: 'Note' },
    };
    const { interviewScript: _script, ...theirs } = {
      ...before,
      form: { title: { en: 'About' } },
    };
    const draft = {
      ...before,
      interviewScript: { en: 'My script' },
      form: { title: { en: 'About', es: 'Mío' }, note: 'Note' },
    };
    expect(stageRestoreRewrite(before, theirs)(draft)).toEqual({
      ...theirs,
      interviewScript: { en: 'My script' },
      form: { title: { en: 'About', es: 'Mío' } },
    });
    expect(stageRestoreRewrite(before, theirs)(before)).toEqual(theirs);
    expect(stageChangeRewrite(before, theirs)(draft)).toEqual(theirs);
  });

  it('keeps a setting empty that the draft emptied and they changed', () => {
    const before = {
      ...base(),
      interviewScript: { en: 'Read this' },
      form: { title: { en: 'About', es: 'Sobre' } },
    };
    const theirs = {
      ...before,
      interviewScript: { en: 'Their script' },
      form: { title: { en: 'About', es: 'Suyo' } },
      added: 'Theirs',
    };
    const { interviewScript: _script, ...draft } = {
      ...before,
      form: { title: { en: 'About' } },
    };
    expect(stageRestoreRewrite(before, theirs)(draft)).toEqual({
      ...draft,
      added: 'Theirs',
    });
    expect(stageChangeRewrite(before, theirs)(draft)).toEqual(theirs);
  });
});
