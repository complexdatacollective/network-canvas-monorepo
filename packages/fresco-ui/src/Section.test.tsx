import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import Dialog from './dialogs/Dialog';
import Field from './form/Field/Field';
import InputField from './form/fields/InputField';
import Form from './form/Form';
import useFormStore from './form/hooks/useFormStore';
import SubmitButton from './form/SubmitButton';
import Section, { type SectionProps } from './Section';
import Paragraph from './typography/Paragraph';
import { OrderedList } from './typography/UnorderedList';

function RegisteredFields() {
  const names = useFormStore((state) =>
    Array.from(state.fields.keys()).join(', '),
  );

  return <output aria-label="Registered fields">{names}</output>;
}

function NotifyRestoreButton() {
  const notifyRestore = useFormStore((state) => state.notifyRestore);
  return (
    <button type="button" onClick={notifyRestore}>
      Restore form configuration
    </button>
  );
}

describe('Section', () => {
  it('provides consistent spacing between sibling sections', () => {
    render(
      <div>
        <Section title="First section">First content</Section>
        <Section title="Second section">Second content</Section>
      </div>,
    );

    const firstSection = screen.getByRole('region', {
      name: 'First section',
    });
    const secondSection = screen.getByRole('region', {
      name: 'Second section',
    });

    expect(firstSection.parentElement).toHaveClass('mb-10', 'last:mb-0');
    expect(secondSection.parentElement).toHaveClass('mb-10', 'last:mb-0');
  });

  it('unregisters and resets fields when collapsed', async () => {
    const onSubmit = vi.fn(() => Promise.resolve({ success: true as const }));

    render(
      <Form onSubmit={onSubmit}>
        <Section
          title="Optional details"
          description="Add extra information when it is available."
          toggleable
          defaultOpen
        >
          <Field
            name="notes"
            label="Notes"
            component={InputField}
            initialValue="Remember this"
          />
        </Section>
        <RegisteredFields />
        <SubmitButton>Save</SubmitButton>
      </Form>,
    );

    const toggle = screen.getByRole('switch', { name: 'Optional details' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByLabelText('Notes')).toBeVisible();
    expect(
      screen.getByRole('status', { name: 'Registered fields' }),
    ).toHaveTextContent('notes');
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'Changed value' },
    });
    expect(screen.getByDisplayValue('Changed value')).toBeVisible();

    fireEvent.click(toggle);

    expect(screen.queryByLabelText('Notes')).not.toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Registered fields' }),
    ).toHaveTextContent('');
    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-checked', 'false');
    });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({}));

    fireEvent.click(toggle);

    expect(await screen.findByLabelText('Notes')).toHaveValue('');
    expect(
      screen.getByRole('status', { name: 'Registered fields' }),
    ).toHaveTextContent('notes');
  });

  it('allows an asynchronous guard to block closing without losing data', async () => {
    const onOpenChange = vi
      .fn<(open: boolean) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    render(
      <Form onSubmit={() => Promise.resolve({ success: true })}>
        <Section
          title="Guarded details"
          toggleable
          defaultOpen
          onOpenChange={onOpenChange}
        >
          <Field
            name="notes"
            label="Notes"
            component={InputField}
            initialValue="Initial value"
          />
        </Section>
      </Form>,
    );

    const toggle = screen.getByRole('switch', { name: 'Guarded details' });
    fireEvent.change(screen.getByLabelText('Notes'), {
      target: { value: 'Unsaved value' },
    });
    fireEvent.click(toggle);

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(screen.getByDisplayValue('Unsaved value')).toBeVisible();
    expect(toggle).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(toggle);
    await waitFor(() =>
      expect(screen.queryByLabelText('Notes')).not.toBeInTheDocument(),
    );
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(toggle);
    expect(await screen.findByLabelText('Notes')).toHaveValue('');
  });

  it('allows a synchronous guard to block closing', () => {
    const onOpenChange = vi.fn(() => false);

    render(
      <Form onSubmit={() => Promise.resolve({ success: true })}>
        <Section
          title="Protected details"
          toggleable
          defaultOpen
          onOpenChange={onOpenChange}
        >
          <Field name="notes" label="Notes" component={InputField} />
        </Section>
      </Form>,
    );

    const toggle = screen.getByRole('switch', { name: 'Protected details' });
    fireEvent.click(toggle);

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Notes')).toBeVisible();
  });

  it('follows a changed default when a host restores configuration', async () => {
    const { rerender } = render(
      <Form onSubmit={() => Promise.resolve({ success: true })}>
        <Section title="Restored details" toggleable defaultOpen={false}>
          <span>Restored content</span>
        </Section>
        <NotifyRestoreButton />
      </Form>,
    );

    const toggle = screen.getByRole('switch', { name: 'Restored details' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    rerender(
      <Form onSubmit={() => Promise.resolve({ success: true })}>
        <Section title="Restored details" toggleable defaultOpen>
          <span>Restored content</span>
        </Section>
        <NotifyRestoreButton />
      </Form>,
    );

    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(
      screen.getByRole('button', { name: 'Restore form configuration' }),
    );
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(screen.getByText('Restored content')).toBeVisible();
  });

  it('resets fields in nested sections when an enclosing section closes', async () => {
    render(
      <Form onSubmit={() => Promise.resolve({ success: true })}>
        <Section title="Parent settings" toggleable defaultOpen>
          <Section title="Nested settings">
            <Field
              name="nestedValue"
              label="Nested value"
              component={InputField}
              initialValue="Initial nested value"
            />
          </Section>
        </Section>
      </Form>,
    );

    fireEvent.change(screen.getByLabelText('Nested value'), {
      target: { value: 'Changed nested value' },
    });
    fireEvent.click(screen.getByRole('switch', { name: 'Parent settings' }));
    await waitFor(() =>
      expect(screen.queryByLabelText('Nested value')).not.toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Parent settings' }));
    expect(await screen.findByLabelText('Nested value')).toHaveValue('');
  });

  it('keeps non-toggleable sections open without a disclosure control', async () => {
    render(
      <Form onSubmit={() => Promise.resolve({ success: true })}>
        <Section
          title="Always visible"
          description="This section has no disclosure control."
        >
          <Field name="name" label="Name" component={InputField} />
        </Section>
      </Form>,
    );

    expect(
      screen.getByRole('region', { name: 'Always visible' }),
    ).toHaveAccessibleDescription('This section has no disclosure control.');
    expect(await screen.findByLabelText('Name')).toBeVisible();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('accepts defaultOpen only for toggleable sections', () => {
    expectTypeOf<{
      title: string;
      toggleable: true;
      defaultOpen: boolean;
    }>().toExtend<SectionProps>();
    expectTypeOf<{
      title: string;
      defaultOpen: boolean;
    }>().not.toExtend<SectionProps>();
    expectTypeOf<{
      title: string;
      toggleable: false;
      defaultOpen: boolean;
    }>().not.toExtend<SectionProps>();
    expectTypeOf<{
      title: string;
      onOpenChange: () => boolean;
    }>().not.toExtend<SectionProps>();
  });

  it('opens and closes exactly once from the keyboard', async () => {
    const user = userEvent.setup();

    render(
      <Section
        title="Keyboard settings"
        description="Operate this section without a pointer."
        toggleable
        defaultOpen={false}
      >
        <div>Keyboard content</div>
      </Section>,
    );

    const toggle = screen.getByRole('switch', { name: 'Keyboard settings' });
    toggle.focus();

    await user.keyboard(' ');

    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(await screen.findByText('Keyboard content')).toBeVisible();

    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(screen.queryByText('Keyboard content')).not.toBeInTheDocument(),
    );
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  it('prevents a disabled collapsed section from opening', () => {
    render(
      <Section
        title="Unavailable settings"
        description="Complete the preceding step first."
        toggleable
        defaultOpen={false}
        disabled
      >
        <div>Hidden settings</div>
      </Section>,
    );

    const toggle = screen.getByRole('switch', {
      name: 'Unavailable settings',
    });
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(toggle);

    expect(screen.queryByText('Hidden settings')).not.toBeInTheDocument();
  });

  it('dims and identifies the heading of a disabled section', () => {
    render(
      <Section
        title="Unavailable settings"
        description="Complete the preceding step first."
        disabled
      >
        <div>Disabled settings</div>
      </Section>,
    );

    const section = screen.getByRole('region', {
      name: 'Unavailable settings',
    });
    const heading = screen.getByRole('heading', {
      name: 'Unavailable settings',
    });

    expect(section).toHaveAttribute('aria-disabled', 'true');
    expect(heading.parentElement).toHaveClass('group-aria-disabled:opacity-50');
  });

  it('omits description markup and semantics when none is provided', () => {
    render(
      <Section title="Title only">
        <div>Section content</div>
      </Section>,
    );

    const section = screen.getByRole('region', { name: 'Title only' });

    expect(section).not.toHaveAttribute('aria-describedby');
    expect(section.querySelector('p')).not.toBeInTheDocument();
    expect(screen.getByText('Section content')).toBeVisible();
  });

  it('shows a text description as a paragraph, and one made of elements as given', () => {
    render(
      <>
        <Section title="Text" description="One paragraph of description." />
        <Section
          title="Elements"
          description={
            <>
              <Paragraph>Participants see the first of these:</Paragraph>
              <OrderedList>
                <li>Their own language.</li>
                <li>The default language.</li>
              </OrderedList>
            </>
          }
        />
      </>,
    );

    const describedBy = (name: string) => {
      const section = screen.getByRole('region', { name });
      const id = section.getAttribute('aria-describedby');
      return id === null ? null : document.getElementById(id);
    };

    expect(describedBy('Text')?.tagName).toBe('P');

    const description = describedBy('Elements');
    expect(description?.tagName).toBe('DIV');
    const steps = within(
      screen.getByRole('region', { name: 'Elements' }),
    ).getByRole('list');
    expect(steps.tagName).toBe('OL');
    expect(description).toContainElement(steps);
    expect(steps.closest('p')).toBeNull();
    expect(
      screen.getByRole('region', { name: 'Elements' }),
    ).toHaveAccessibleDescription(
      expect.stringMatching(
        /^Participants see the first of these:.*Their own language\..*The default language\.$/,
      ),
    );
  });

  it('reduces heading level and typography when nested in another section', () => {
    render(
      <Section title="Parent section">
        <Section title="Nested section">
          <div>Nested content</div>
        </Section>
      </Section>,
    );

    const parentHeading = screen.getByRole('heading', {
      name: 'Parent section',
      level: 3,
    });
    const nestedHeading = screen.getByRole('heading', {
      name: 'Nested section',
      level: 4,
    });

    expect(parentHeading).toHaveClass('text-xl');
    expect(nestedHeading).toHaveClass('text-lg');
  });

  it('draws the same surface and title at a fixed depth, wherever it is mounted', () => {
    render(
      <>
        <Section title="Alone" depth={1} />
        <Section title="Parent section">
          <Section title="Middle section">
            <Section title="Nested" depth={1} />
          </Section>
        </Section>
      </>,
    );

    const alone = screen.getByRole('region', { name: 'Alone' });
    const nested = screen.getByRole('region', { name: 'Nested' });
    expect(alone).toHaveClass('bg-surface-1');
    expect(nested.className).toBe(alone.className);
    // The size of the title is fixed with the surface; its level in the
    // outline still comes from the heading above it.
    expect(within(alone).getByRole('heading')).toHaveClass('text-lg');
    expect(
      within(nested).getByRole('heading', { name: 'Nested', level: 5 }),
    ).toHaveClass('text-lg');
  });

  /**
   * A section's level is only correct relative to the heading above it, and
   * inside a dialog that heading is the dialog's own `h2` title.
   *
   * Surface depth is the right proxy on a page — a section nested inside
   * another section is one Surface deeper — and the wrong one here:
   * `DialogPopup` restarts the ladder at depth 1 so nested surfaces derive
   * from the overlay base rather than from wherever the dialog was opened,
   * which made a first-level section in a dialog an `h4` under an `h2`. That
   * is an axe `heading-order` failure, and for anyone navigating by headings
   * it reads as a subsection that is not there.
   *
   * Only the element changes. The section keeps the type treatment its Surface
   * depth gives it, because that is about how deeply nested it looks rather
   * than where it sits in the outline — and because a section in a dialog that
   * suddenly grew is a change to every screenshot of one.
   */
  it('places its title one level below a dialog title', () => {
    render(
      <Dialog open title="Edit prompt">
        <Section title="Prompt text">
          <div>Dialog section content</div>
          <Section title="Advanced">
            <div>Nested dialog section content</div>
          </Section>
        </Section>
      </Dialog>,
    );

    screen.getByRole('heading', { name: 'Edit prompt', level: 2 });
    const heading = screen.getByRole('heading', {
      name: 'Prompt text',
      level: 3,
    });
    screen.getByRole('heading', { name: 'Advanced', level: 4 });
    // The tag moved; the typography did not.
    expect(heading).toHaveClass('text-lg');
    expect(heading).not.toHaveClass('text-xl');
  });

  it('leaves a section outside a dialog at the level its nesting gives it', () => {
    render(
      <div>
        <Section title="Page section">
          <div>Page content</div>
        </Section>
      </div>,
    );

    const heading = screen.getByRole('heading', {
      name: 'Page section',
      level: 3,
    });
    expect(heading).toHaveClass('text-xl');
  });
  it('takes a name of its own when its title would repeat another region’s', () => {
    render(
      <div>
        <Section title="Validation">Page rules</Section>
        <Section
          title="Validation"
          accessibleName="Quick add attribute validation"
        >
          Quick add rules
        </Section>
      </div>,
    );

    // Each region answers to one name, so a screen reader's list of landmarks
    // can tell them apart.
    expect(
      screen.getByRole('region', { name: 'Validation' }),
    ).toHaveTextContent('Page rules');
    const named = screen.getByRole('region', {
      name: 'Quick add attribute validation',
    });
    expect(named).toHaveTextContent('Quick add rules');
    // The title is still the heading that the region shows.
    expect(
      within(named).getByRole('heading', { name: 'Validation' }),
    ).toBeVisible();
  });
});
