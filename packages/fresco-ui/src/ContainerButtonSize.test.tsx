import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { Button, IconButton } from './Button';
import {
  ButtonSizeByAction,
  ButtonSizeByContainer,
} from './ContainerButtonSize';
import Dialog from './dialogs/Dialog';
import DialogProvider, { type WizardDialog } from './dialogs/DialogProvider';
import useDialog from './dialogs/useDialog';
import ArrayField from './form/fields/ArrayField/ArrayField';
import PasswordField from './form/fields/PasswordField';
import FormStoreProvider from './form/store/formStoreProvider';
import SubmitButton from './form/SubmitButton';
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

const byAction = (children: ReactNode) =>
  render(children, {
    wrapper: ({ children: wrapped }) => (
      <ButtonSizeByAction>
        <DialogProvider>{wrapped}</DialogProvider>
      </ButtonSizeByAction>
    ),
  });

const everyKindOfButton = (
  <Dialog
    open
    title="Dialog"
    footer={
      <>
        <Button>Cancel</Button>
        <Button color="primary">Save</Button>
      </>
    }
  >
    <Button color="destructive">Delete</Button>
    <Button color="success">Approve</Button>
    <IconButton color="destructive" aria-label="Delete row" icon={<svg />} />
    <IconButton color="primary" aria-label="Finish row" icon={<svg />} />
    <SplitButton
      color="primary"
      popover={{ content: null }}
      segment={{ 'aria-label': 'More', 'icon': <svg /> }}
    >
      Split
    </SplitButton>
    <SplitButton
      popover={{ content: null }}
      segment={{ 'aria-label': 'More of the other', 'icon': <svg /> }}
    >
      Other split
    </SplitButton>
    <FormStoreProvider>
      <SubmitButton>Submit</SubmitButton>
    </FormStoreProvider>
    <Button size="md">Explicitly medium</Button>
    <Button size="sm" color="primary">
      Explicitly small
    </Button>
    <IconButton size="md" aria-label="Medium icon" icon={<svg />} />
    <PasswordField aria-label="Key" />
    <Section title="Section of the dialog">
      <Button color="primary">In its section</Button>
    </Section>
  </Dialog>
);

const wizard: WizardDialog = {
  type: 'wizard',
  title: 'Wizard',
  steps: [
    { title: 'First', content: () => null },
    { title: 'Second', content: () => null },
  ],
};

function OpenDialogs() {
  const { openDialog, confirm } = useDialog();
  return (
    <>
      <Button
        onClick={() =>
          void confirm({
            title: 'Delete the study?',
            confirmLabel: 'Delete',
            onConfirm: () => undefined,
          })
        }
      >
        Open confirm
      </Button>
      <Button
        onClick={() =>
          void openDialog({
            type: 'form',
            title: 'Rename',
            submitLabel: 'Rename',
            children: null,
          })
        }
      >
        Open form
      </Button>
      <Button onClick={() => void openDialog(wizard)}>Open wizard</Button>
    </>
  );
}

describe('the size of a button in a dialog, by what the button does', () => {
  it('is medium for primary and destructive colors, and small for the rest', () => {
    byAction(everyKindOfButton);
    expectSize('Save', 'md');
    expectSize('Delete', 'md');
    expectSize('Submit', 'md');
    expectSize('Split', 'md');
    expectSize('More', 'md');
    expectSize('Cancel', 'sm');
    expectSize('Approve', 'sm');
    expectSize('Other split', 'sm');
    expectSize('More of the other', 'sm');
  });

  it('is always small for an icon button', () => {
    byAction(everyKindOfButton);
    expectSize('Close', 'sm');
    expectSize('Delete row', 'sm');
    expectSize('Finish row', 'sm');
  });

  it('gives way to the size the button asks for, and to a section', () => {
    byAction(everyKindOfButton);
    expectSize('Explicitly medium', 'md');
    expectSize('Explicitly small', 'sm');
    expectSize('Medium icon', 'md');
    expectSize('Show password', 'md');
    expectSize('In its section', 'sm');
  });

  it('has no primary color where its container or its kind makes it small', () => {
    const inContainers = (
      <>
        {everyKindOfButton}
        {popover(
          <>
            <Button color="primary">Apply</Button>
            <Button color="destructive">Remove</Button>
            <Button size="md" color="primary">
              Medium in a popover
            </Button>
          </>,
        )}
      </>
    );
    const hasColor = (name: string, color: string) =>
      screen
        .getByRole('button', { name, hidden: true })
        .className.includes(`--component-text:var(--${color})`);
    const isPrimary = (name: string) => hasColor(name, 'primary');
    const { unmount } = byAction(
      <ButtonSizeByContainer>{inContainers}</ButtonSizeByContainer>,
    );
    expect(
      ['In its section', 'Finish row', 'Apply'].filter(isPrimary),
    ).toStrictEqual([]);
    expect(
      ['Save', 'Split', 'Submit', 'Medium in a popover'].every(isPrimary),
    ).toBe(true);
    expect(hasColor('Remove', 'destructive')).toBe(true);
    unmount();

    optedIn(inContainers);
    expect(
      ['In its section', 'Finish row', 'Apply', 'Save'].every(isPrimary),
    ).toBe(true);
  });

  it('gives the Add button of a list no primary color', () => {
    const { unmount } = byAction(list());
    const className = () =>
      screen.getByRole('button', { name: 'Add row' }).className;
    expect(className()).not.toContain('var(--primary)');
    unmount();
    optedIn(list());
    expect(className()).toContain('var(--primary)');
  });

  it('is small in a popover of the dialog', () => {
    byAction(
      <Dialog open title="Dialog">
        {popover(<Button color="primary">Apply</Button>)}
      </Dialog>,
    );
    expectSize('Apply', 'sm');
  });

  it('changes nothing outside a dialog', () => {
    byAction(
      <>
        <Button>On the page</Button>
        <IconButton aria-label="Icon on the page" icon={<svg />} />
        <Section title="Section">
          <Button>In a section</Button>
        </Section>
      </>,
    );
    expectSize('On the page', 'md');
    expectSize('Icon on the page', 'md');
    expectSize('In a section', 'md');
  });

  it('holds in a dialog opened where buttons also follow their container', () => {
    byAction(
      <ButtonSizeByContainer>
        <Section title="Section">
          <Button color="primary">In a section</Button>
          {everyKindOfButton}
        </Section>
      </ButtonSizeByContainer>,
    );
    expect(screen.getByText('In a section').closest('button')).toHaveClass(
      HEIGHTS.sm,
    );
    expectSize('Cancel', 'sm');
    expectSize('Save', 'md');
  });

  it.each([
    ['Open confirm', 'Cancel', 'Delete'],
    ['Open form', 'Cancel', 'Rename'],
    ['Open wizard', 'Cancel', 'Continue'],
  ])(
    'holds for a dialog of the provider: %s',
    async (opener, cancel, primary) => {
      byAction(<OpenDialogs />);
      await userEvent.click(screen.getByRole('button', { name: opener }));
      await screen.findByRole('button', { name: cancel });
      expectSize(cancel, 'sm');
      expectSize(primary, 'md');
      expectSize('Close', 'sm');
    },
  );

  it('makes Back small in a wizard', async () => {
    byAction(<OpenDialogs />);
    await userEvent.click(screen.getByRole('button', { name: 'Open wizard' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Continue' }),
    );
    await screen.findByRole('button', { name: 'Back' });
    expectSize('Back', 'sm');
    expectSize('Finish', 'md');
  });

  it('centers the rows that mix the two sizes', async () => {
    byAction(<OpenDialogs />);
    await userEvent.click(screen.getByRole('button', { name: 'Open wizard' }));
    const cancel = await screen.findByRole('button', { name: 'Cancel' });
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(cancel.closest('footer')).toHaveClass('@min-[30rem]:items-center');
    expect(cancel.parentElement).toHaveClass('phone-landscape:items-center');
    expect(next.parentElement).toHaveClass('phone-landscape:items-center');
  });

  it('is medium in the dialogs of an interview shown inside the app', async () => {
    byAction(
      <ThemedRegion theme="interview">
        <DialogProvider>
          <OpenDialogs />
        </DialogProvider>
      </ThemedRegion>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Open wizard' }));
    const cancel = await screen.findByRole('button', { name: 'Cancel' });
    expectSize('Cancel', 'md');
    expectSize('Close', 'md');
    expect(cancel.closest('footer')).not.toHaveClass(
      '@min-[30rem]:items-center',
    );
  });

  it.each([
    ['nothing', (children: ReactNode) => <>{children}</>],
    [
      'buttons that follow their container',
      (children: ReactNode) => (
        <ButtonSizeByContainer>{children}</ButtonSizeByContainer>
      ),
    ],
  ])(
    'is medium in every dialog of an app that has opted in to %s',
    async (_name, wrap) => {
      render(
        wrap(
          <DialogProvider>
            <OpenDialogs />
          </DialogProvider>,
        ),
      );
      await userEvent.click(
        screen.getByRole('button', { name: 'Open wizard' }),
      );
      const cancel = await screen.findByRole('button', { name: 'Cancel' });
      expectSize('Cancel', 'md');
      expectSize('Continue', 'md');
      expectSize('Close', 'md');
      expect(cancel.closest('footer')).not.toHaveClass(
        '@min-[30rem]:items-center',
      );
      expect(cancel.parentElement).not.toHaveClass(
        'phone-landscape:items-center',
      );
    },
  );
});
