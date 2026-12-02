import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import { pedigreeWordingOf, usePedigreeFormatters } from '../pedigreeWords';

const wording = pedigreeWordingOf(
  { type: 'FamilyPedigree' },
  { defaultLocale: 'en', locales: ['en'] },
);

const wrapper = ({ children }: { children: ReactNode }) => (
  <TestProtocolLocalization>{children}</TestProtocolLocalization>
);

const hooks = () =>
  renderHook(() => usePedigreeFormatters(null), { wrapper }).result.current;

describe('the Family Pedigree’s words', () => {
  it('chooses the version of the panel’s title by whether the person is the participant', () => {
    const { text } = hooks();
    expect(
      text(wording.panelTitle, {
        relation: 'parent',
        isYou: true,
        name: 'Rob',
      }),
    ).toBe('Add your parent');
    expect(
      text(wording.panelTitle, {
        relation: 'parent',
        isYou: false,
        name: 'Rob',
      }),
    ).toBe('Add a parent of Rob');
  });

  it('marks out each person in a list of names as a value of its own', () => {
    const { piped } = hooks();
    const { parts } = piped(wording.removeConfirmDescription, {
      hasOthers: true,
      count: 2,
      names: ['Ava', 'Ben'],
    });
    expect(parts.filter((part) => typeof part !== 'string')).toEqual([
      { name: 'names', text: 'Ava' },
      { name: 'names', text: 'Ben' },
    ]);
  });

  it('takes each value as its type', () => {
    const { text } = hooks();
    // @ts-expect-error A yes-or-no is given as a Boolean, not as a case name.
    text(wording.panelTitle, { relation: 'parent', isYou: 'true' });
    // @ts-expect-error The panel's title shows no count.
    text(wording.panelTitle, { count: 2 });
  });
});
