// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import {
  createSlottedContent,
  type InlineValueSlot,
} from '../inlineValueSlots';

const textSlot = (key: string, value: string): InlineValueSlot => ({
  key,
  label: key,
  entry: { kind: 'text', value, placeholder: 'نص' },
  menu: false,
});

const chipSlot = (key: string, name: string | null): InlineValueSlot => ({
  key,
  label: key,
  entry: {
    kind: 'chip',
    display: name === null ? null : ['span', name],
    placeholder: 'السمة',
  },
  menu: true,
  menuLabel: 'Choose an attribute',
});

const drawn = (slots: InlineValueSlot[]) => {
  const container = document.createElement('span');
  container.dir = 'rtl';
  const content = createSlottedContent(container);
  content.draw(
    slots.flatMap((slot) => ['، ', { slot: slot.key }]),
    slots,
  );
  return content;
};

/**
 * A slot is drawn as a box of its own, which the isolates in the words round
 * it cannot reach: what it shows has to take its own direction, or "Team!" in
 * a right-to-left sentence is shown as "!Team".
 */
describe('the slots of a value', () => {
  it('show words with letters in their own direction', () => {
    const content = drawn([
      textSlot('search', 'Team!'),
      chipSlot('attribute', 'Team!'),
    ]);
    const [input, chip] = content.controls();
    expect(input?.dir).toBe('auto');
    expect(chip?.dir).toBe('auto');
  });

  it('keep the direction of the sentence for an empty input, a number, and a placeholder of the interface', () => {
    const content = drawn([textSlot('empty', ''), textSlot('count', '3')]);
    const [empty, count] = content.controls();
    expect(empty?.hasAttribute('dir')).toBe(false);
    expect(count?.hasAttribute('dir')).toBe(false);
  });

  it('follow what is typed and what is chosen', () => {
    const content = drawn([
      textSlot('search', ''),
      chipSlot('attribute', null),
    ]);
    const [input, chip] = content.controls();
    if (!(input instanceof HTMLInputElement)) throw new Error('No input');
    input.value = 'Team';
    input.dispatchEvent(new Event('input'));
    expect(input.dir).toBe('auto');
    input.value = '';
    input.dispatchEvent(new Event('input'));
    expect(input.hasAttribute('dir')).toBe(false);
    // The placeholder of an empty chip has letters too: it is in the
    // interface's language, and is shown in that language's direction.
    expect(chip?.dir).toBe('auto');
    content.draw(
      ['، ', { slot: 'search' }, '، ', { slot: 'attribute' }],
      [textSlot('search', ''), chipSlot('attribute', '12')],
    );
    expect(content.controls()[1]?.hasAttribute('dir')).toBe(false);
  });
});
