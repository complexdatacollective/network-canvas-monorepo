import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import InterfaceOption from '../InterfaceOption.tsx';

describe('new-stage interface option', () => {
  it('is a keyboard-operable, named button', () => {
    const onClick = vi.fn();

    render(<InterfaceOption type="NameGenerator" onClick={onClick} />);

    const option = screen.getByRole('button', {
      name: /Name Generator \(using forms\)/,
    });
    expect(option.tagName).toBe('BUTTON');
    fireEvent.click(option);

    expect(onClick).toHaveBeenCalledWith('NameGenerator');
  });

  it('is named by its title alone, and described by the rest of the card', () => {
    render(<InterfaceOption type="NameGenerator" onClick={vi.fn()} />);

    // Exactly the title: a button with no explicit label takes its name from
    // everything inside it, which here was the title twice (the screenshot's
    // alt, then the heading), the whole description sentence and every tag —
    // so a researcher moving through this dialog's buttons heard one
    // paragraph per card and the title of the next one only after it.
    const option = screen.getByRole('button');
    expect(option).toHaveAccessibleName('Name Generator (using forms)');

    // None of that content is lost: it moves to the description, which
    // assistive technology announces after the name and can skip.
    expect(option).toHaveAccessibleDescription(
      'A name generator interface which provides a form that participants complete when creating an alter. Create nodes Capture Node Attributes Use Roster Data',
    );
  });

  it('takes the keyboard highlight on focus and gives it up on blur', () => {
    const setHighlighted = vi.fn();
    const removeHighlighted = vi.fn();
    render(
      <InterfaceOption
        type="NameGenerator"
        onClick={vi.fn()}
        setHighlighted={setHighlighted}
        removeHighlighted={removeHighlighted}
      />,
    );

    const option = screen.getByRole('button', {
      name: /Name Generator \(using forms\)/,
    });

    fireEvent.focus(option);
    expect(setHighlighted).toHaveBeenCalledTimes(1);
    expect(removeHighlighted).not.toHaveBeenCalled();

    fireEvent.blur(option);
    expect(removeHighlighted).toHaveBeenCalledTimes(1);
  });

  it('scrolls itself into view when it becomes the highlighted option', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { rerender } = render(
      <InterfaceOption type="NameGenerator" onClick={vi.fn()} />,
    );
    expect(scrollIntoView).not.toHaveBeenCalled();

    rerender(
      <InterfaceOption type="NameGenerator" onClick={vi.fn()} highlighted />,
    );

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });
});
