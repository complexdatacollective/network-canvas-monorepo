import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { Button, IconButton } from './Button';
import { ButtonSizeByContainer } from './ContainerButtonSize';
import Dialog from './dialogs/Dialog';
import DialogProvider from './dialogs/DialogProvider';
import ArrayField from './form/fields/ArrayField/ArrayField';
import PasswordField from './form/fields/PasswordField';
import { Popover, PopoverContent } from './Popover';
import Section from './Section';
import { SplitButton } from './SplitButton';
import { ThemedRegion } from './ThemedRegion';

const HEIGHTS = { sm: 'h-10', md: 'h-12' };

const expectSize = (name: string, size: keyof typeof HEIGHTS) => {
  const button = screen.getByRole('button', { name });
  const other = size === 'sm' ? 'md' : 'sm';
  expect(button).toHaveClass(HEIGHTS[size]);
  expect(button).not.toHaveClass(HEIGHTS[other]);
};

const optedIn = (children: ReactNode) =>
  render(<ButtonSizeByContainer>{children}</ButtonSizeByContainer>, {
    wrapper: DialogProvider,
  });

const popover = (children: ReactNode) => (
  <Popover open>
    <PopoverContent aria-label="Settings">{children}</PopoverContent>
  </Popover>
);

type Row = { name: string };
const list = (density?: 'compact') => (
  <ArrayField<Row>
    aria-label="Rows"
    addButtonLabel="Add row"
    itemTemplate={() => ({ name: '' })}
    itemComponent={() => <Button>In a row</Button>}
    value={[{ name: 'One' }]}
    onChange={() => undefined}
    {...(density && { density })}
  />
);

describe('the size of a button that is given none', () => {
  it('is medium in every container of an app that has not opted in', () => {
    render(
      <>
        <Section title="Section">
          <Button>In a section</Button>
          {list('compact')}
        </Section>
        {popover(<IconButton aria-label="In a popover" icon={<svg />} />)}
      </>,
      { wrapper: DialogProvider },
    );
    expectSize('In a section', 'md');
    expectSize('Add row', 'md');
    expectSize('In a popover', 'md');
  });

  it('is small in a section, and medium outside one', () => {
    optedIn(
      <>
        <Button>On the page</Button>
        <Section
          title="Section"
          headerAction={<IconButton aria-label="Help" icon={<svg />} />}
        >
          <Button>In a section</Button>
          <SplitButton
            popover={{ content: null }}
            segment={{ 'aria-label': 'More', 'icon': <svg /> }}
          >
            Split
          </SplitButton>
          {list()}
        </Section>
      </>,
    );
    expectSize('On the page', 'md');
    expectSize('In a section', 'sm');
    expectSize('Help', 'sm');
    expectSize('Split', 'sm');
    expectSize('More', 'sm');
    expectSize('Add row', 'sm');
  });

  it('is small in a popover', () => {
    optedIn(popover(<Button>In a popover</Button>));
    expectSize('In a popover', 'sm');
  });

  it('is small in a compact list, and follows the page in an ordinary one', () => {
    const { unmount } = optedIn(list('compact'));
    expectSize('In a row', 'sm');
    expectSize('Add row', 'sm');
    unmount();
    optedIn(list());
    expectSize('In a row', 'md');
    expectSize('Add row', 'md');
  });

  it('is medium in a dialog opened from a section, and small in a section of that dialog', () => {
    optedIn(
      <Section title="Section">
        <Dialog open title="Dialog" footer={<Button>Save</Button>}>
          <Section title="Section of the dialog">
            <Button>In its section</Button>
          </Section>
        </Dialog>
      </Section>,
    );
    expectSize('Save', 'md');
    expectSize('In its section', 'sm');
  });

  it('gives way to the size the button asks for', () => {
    optedIn(
      <Section title="Section">
        <Button size="md">Beside an input</Button>
        <IconButton size="md" aria-label="Icon beside" icon={<svg />} />
      </Section>,
    );
    expectSize('Beside an input', 'md');
    expectSize('Icon beside', 'md');
  });

  it('leaves the button inside an input as it is', () => {
    optedIn(
      <Section title="Section">
        <PasswordField aria-label="Key" />
      </Section>,
    );
    expectSize('Show password', 'md');
  });

  it('is medium in an interview shown inside the app', () => {
    optedIn(
      <Section title="Section">
        <ThemedRegion theme="interview">
          <Section title="Interview">
            <Button>Continue</Button>
          </Section>
        </ThemedRegion>
      </Section>,
    );
    expectSize('Continue', 'md');
  });
});
