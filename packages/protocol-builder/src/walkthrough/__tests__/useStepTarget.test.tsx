import { renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { useStepTarget } from '../useStepTarget.ts';

afterEach(() => {
  document.body.replaceChildren();
});

it('finds the section in the form of the open stage, not in one left in the document', () => {
  document.body.innerHTML = `
    <form id="left"><section data-section-key="prompts"></section></form>
    <form id="open"><section data-section-key="prompts"></section></form>`;
  const { result } = renderHook(() =>
    useStepTarget('prompts', undefined, undefined, 'open'),
  );
  expect(result.current).toBe(document.querySelector('#open section'));
});

it('points at the control that is on screen', () => {
  document.body.innerHTML = `
    <button data-walkthrough-control="preview">Hidden</button>
    <button data-walkthrough-control="preview">Shown</button>`;
  const [hidden, shown] = document.querySelectorAll('button');
  Object.assign(hidden ?? {}, { checkVisibility: () => false });
  const { result } = renderHook(() =>
    useStepTarget(undefined, undefined, 'preview', 'open'),
  );
  expect(result.current).toBe(shown);
});
