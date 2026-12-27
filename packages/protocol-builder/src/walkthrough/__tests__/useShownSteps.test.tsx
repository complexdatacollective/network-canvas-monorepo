import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { WalkthroughStep } from '../parseWalkthrough.ts';
import { useShownSteps } from '../useShownSteps.ts';
import { placeAmong } from '../walkthroughStore.ts';

const STEPS: readonly WalkthroughStep[] = [
  { title: 'What it is', blocks: [] },
  { title: 'Prompts', blocks: [], section: 'prompts' },
  { title: 'Wording', blocks: [], section: 'built-in-wording' },
  { title: 'Preview', blocks: [], control: 'preview' },
];

const FORM = 'the-stage';

/** The form of a stage, which a section is added to. */
function formOf(id: string) {
  const existing = document.getElementById(id);
  if (existing !== null) return existing;
  const form = document.createElement('form');
  form.id = id;
  document.body.append(form);
  return form;
}

function addSection(key: string, form = FORM) {
  const section = document.createElement('section');
  section.setAttribute('data-section-key', key);
  formOf(form).append(section);
  return section;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('useShownSteps', () => {
  it('leaves out a step about a section that is not on the page', () => {
    addSection('prompts');
    const { result } = renderHook(() => useShownSteps(STEPS, FORM));
    expect(result.current).toEqual([0, 1, 3]);
  });

  it('ignores the sections of another stage that is still in the document', () => {
    addSection('built-in-wording', 'another-stage');
    addSection('prompts');
    const { result } = renderHook(() => useShownSteps(STEPS, FORM));
    expect(result.current).toEqual([0, 1, 3]);
  });

  it('offers the step once its section appears, and drops it when it goes', async () => {
    addSection('prompts');
    const { result } = renderHook(() => useShownSteps(STEPS, FORM));

    let wording: HTMLElement | undefined;
    act(() => {
      wording = addSection('built-in-wording');
    });
    await waitFor(() => expect(result.current).toEqual([0, 1, 2, 3]));

    act(() => wording?.remove());
    await waitFor(() => expect(result.current).toEqual([0, 1, 3]));
  });
});

describe('placeAmong', () => {
  it('finds a step on offer', () => {
    expect(placeAmong(3, [0, 1, 3])).toBe(2);
  });

  it('moves on from a step that is no longer on offer', () => {
    expect(placeAmong(2, [0, 1, 3])).toBe(2);
  });

  it('stays on the last step when nothing later is on offer', () => {
    expect(placeAmong(9, [0, 1, 3])).toBe(2);
    expect(placeAmong(0, [])).toBe(0);
  });
});
