import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  BlockSettingsPopover,
  keepsSettingsOpen,
} from '../BlockSettingsPopover.tsx';

/**
 * A page with a block's settings open: their popup (a dialog) with the
 * panel inside it, the block's view with its settings button and one of its
 * own controls, a dialog that a setting opened over them, and a button that
 * belongs to none of these.
 */
const page = () => {
  document.body.innerHTML = `
    <div data-node-view-wrapper>
      <button id="settings-button">Image settings</button>
      <div data-asset-block-controls><button id="own-control">Resize</button></div>
    </div>
    <div role="dialog" id="settings"><div id="panel"><input id="in-settings" /></div></div>
    <div role="dialog" id="over"><button id="in-dialog-over">Finish and Close</button></div>
    <div role="listbox" id="list"><div role="option" id="in-list">Text</div></div>
    <button id="elsewhere">Elsewhere</button>
  `;
  const byId = (id: string) => {
    const element = document.getElementById(id);
    if (element === null) throw new Error(`No #${id} on the page.`);
    return element;
  };
  return {
    panel: byId('panel'),
    button: byId('settings-button'),
    byId,
  };
};

const focusOut = (from: Element, to: Element | null) => {
  const event = new FocusEvent('focusout', { relatedTarget: to });
  from.dispatchEvent(event);
  return event;
};

const pressOn = (target: Element) => {
  const event = new MouseEvent('pointerdown', { bubbles: true });
  target.dispatchEvent(event);
  return event;
};

const escapeIn = (target: Element) => {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
  target.dispatchEvent(event);
  return event;
};

describe('keepsSettingsOpen', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('keeps them open when focus moves into a dialog that they opened', () => {
    const { panel, button, byId } = page();
    expect(
      keepsSettingsOpen(
        'focus-out',
        focusOut(byId('in-settings'), byId('in-dialog-over')),
        panel,
        button,
        false,
      ),
    ).toBe(true);
  });

  it('closes them when focus moves to the page or to anything outside a dialog', () => {
    const { panel, button, byId } = page();
    expect(
      keepsSettingsOpen(
        'focus-out',
        focusOut(byId('in-settings'), document.body),
        panel,
        button,
        false,
      ),
    ).toBe(false);
    expect(
      keepsSettingsOpen(
        'focus-out',
        focusOut(byId('in-settings'), byId('elsewhere')),
        panel,
        button,
        false,
      ),
    ).toBe(false);
  });

  it('keeps them open for a press on the block’s own controls or in a dialog over them, and closes them for any other press', () => {
    const { panel, button, byId } = page();
    const pressed = (id: string) =>
      keepsSettingsOpen(
        'outside-press',
        pressOn(byId(id)),
        panel,
        button,
        false,
      );
    expect(pressed('own-control')).toBe(true);
    expect(pressed('in-dialog-over')).toBe(true);
    expect(pressed('elsewhere')).toBe(false);
  });

  it('closes them for Escape in them, and keeps them for Escape in a list that they opened', () => {
    const { panel, button, byId } = page();
    const escaped = (target: Element) =>
      keepsSettingsOpen('escape-key', escapeIn(target), panel, button, false);
    expect(escaped(byId('in-settings'))).toBe(false);
    expect(escaped(button)).toBe(false);
    // Focus on nothing in particular: the page's own Escape.
    expect(escaped(document.body)).toBe(false);
    expect(escaped(byId('in-list'))).toBe(true);
  });

  it('keeps them open for anything while something that they opened is shown over them', () => {
    const { panel, button, byId } = page();
    expect(
      keepsSettingsOpen(
        'outside-press',
        pressOn(byId('elsewhere')),
        panel,
        button,
        true,
      ),
    ).toBe(true);
    expect(
      keepsSettingsOpen(
        'focus-out',
        focusOut(byId('in-settings'), document.body),
        panel,
        button,
        true,
      ),
    ).toBe(true);
  });

  it('passes on every other close', () => {
    const { panel, button } = page();
    expect(
      keepsSettingsOpen('trigger-press', undefined, panel, button, false),
    ).toBe(false);
  });
});

function WithTrigger() {
  const [open, setOpen] = useState(false);
  return (
    <BlockSettingsPopover
      name="Input control"
      open={open}
      onOpenChange={setOpen}
      select={() => undefined}
      trigger={<button type="button">Text Input</button>}
    >
      <label>
        Placeholder
        <input />
      </label>
    </BlockSettingsPopover>
  );
}

describe('a block’s settings opened from a trigger of their own', () => {
  it('opens them from the trigger in place of the settings button', async () => {
    const user = userEvent.setup();
    render(<WithTrigger />);

    expect(screen.queryByRole('button', { name: 'Input control' })).toBeNull();
    const trigger = screen.getByRole('button', { name: 'Text Input' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');

    await user.click(trigger);

    const settings = await screen.findByRole('dialog', {
      name: 'Input control',
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: 'Placeholder' }),
      ).toHaveFocus(),
    );
    expect(settings).toContainElement(
      screen.getByRole('textbox', { name: 'Placeholder' }),
    );
  });
});
