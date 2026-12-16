import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSONContent } from '@tiptap/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { RichTextCommands } from '../richText/insertTools';
import RichTextEditorField, { RichTextOutsideHistory } from '../RichTextEditor';

const paragraph = (text: string): JSONContent => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

type HostProps = Readonly<{
  /** The rule the host holds outside the document as it opens. */
  rule?: string;
  /** The rule that the history of an editor opened again starts from. */
  savedRule?: string;
  onChange?: (value: JSONContent | undefined) => void;
}>;

/**
 * A field whose text goes with a rule that the host keeps outside its
 * document, as the conditions that a text's logic tests are kept: buttons
 * outside the field change the rule, alone or in the same event as an edit
 * of the text.
 */
const Host = ({
  rule: initialRule = 'Sam',
  savedRule,
  onChange,
}: HostProps) => {
  const [value, setValue] = useState<JSONContent | undefined>(
    paragraph('Hello'),
  );
  const [rule, setRule] = useState(initialRule);
  const ruleRef = useRef(rule);
  useLayoutEffect(() => {
    ruleRef.current = rule;
  });
  const commands = useRef<RichTextCommands>(null);
  const history = useMemo(
    () =>
      new RichTextOutsideHistory({
        write: (next) => {
          if (typeof next === 'string') setRule(next);
        },
        historyStart: () =>
          savedRule === undefined || savedRule === initialRule
            ? undefined
            : { from: savedRule, to: initialRule },
      }),
    [initialRule, savedRule],
  );
  const changeRule = (next: string) => history.change(ruleRef.current, next);
  return (
    <>
      <p data-testid="rule">{rule}</p>
      <button type="button" onClick={() => changeRule('Alex')}>
        Change the rule
      </button>
      <button
        type="button"
        onClick={() => {
          commands.current?.insertContent({ type: 'text', text: '!' });
        }}
      >
        Edit the text
      </button>
      <button
        type="button"
        onClick={() => {
          commands.current?.insertContent({ type: 'text', text: ' there' });
          changeRule('Alex');
        }}
      >
        Edit the text, then change the rule
      </button>
      <button
        type="button"
        onClick={() => {
          changeRule('Alex');
          commands.current?.insertContent({ type: 'text', text: ' there' });
        }}
      >
        Change the rule, then edit the text
      </button>
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        changeMode="input"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
        commandsRef={commands}
        historyStart={savedRule === undefined ? undefined : value}
        outsideHistory={history}
      />
    </>
  );
};

const ruleShown = () => screen.getByTestId('rule');
const undo = () => screen.getByRole('button', { name: 'Undo' });
const redo = () => screen.getByRole('button', { name: 'Redo' });

const renderHost = async (props: HostProps = {}) => {
  const user = userEvent.setup();
  render(<Host {...props} />);
  const editor = await screen.findByRole('textbox', { name: 'Greeting' });
  return { user, editor };
};

describe('a value kept outside the document (RichTextOutsideHistory)', () => {
  it('has a change made from outside taken back by Undo and made again by Redo, reporting no change of the text', async () => {
    const onChange = vi.fn();
    const { user, editor } = await renderHost({ onChange });

    await user.click(screen.getByRole('button', { name: 'Change the rule' }));
    expect(ruleShown()).toHaveTextContent('Alex');
    await waitFor(() =>
      expect(undo()).toHaveAttribute('aria-disabled', 'false'),
    );

    await user.click(undo());
    expect(ruleShown()).toHaveTextContent('Sam');
    expect(editor).toHaveTextContent('Hello');
    await user.click(redo());
    expect(ruleShown()).toHaveTextContent('Alex');
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    'Edit the text, then change the rule',
    'Change the rule, then edit the text',
  ])(
    'takes back a change made in the same event as an edit of the text in one step with it (%s)',
    async (name) => {
      const { user, editor } = await renderHost();

      await user.click(screen.getByRole('button', { name }));
      await waitFor(() => expect(editor).toHaveTextContent('Hello there'));
      expect(ruleShown()).toHaveTextContent('Alex');

      await user.click(undo());
      expect(editor).toHaveTextContent(/^Hello$/);
      expect(ruleShown()).toHaveTextContent('Sam');
      expect(undo()).toHaveAttribute('aria-disabled', 'true');
    },
  );

  it('makes a change in a later event a step of its own', async () => {
    const { user, editor } = await renderHost();
    await user.click(screen.getByRole('button', { name: 'Edit the text' }));
    await waitFor(() => expect(editor).toHaveTextContent('Hello!'));
    await user.click(screen.getByRole('button', { name: 'Change the rule' }));
    await waitFor(() =>
      expect(undo()).toHaveAttribute('aria-disabled', 'false'),
    );

    await user.click(undo());
    expect(ruleShown()).toHaveTextContent('Sam');
    expect(editor).toHaveTextContent('Hello!');
    await user.click(undo());
    expect(editor).toHaveTextContent(/^Hello$/);
  });

  it('starts the history of an editor opened on an unsaved change from the value saved', async () => {
    const { user } = await renderHost({ rule: 'Alex', savedRule: 'Sam' });
    await waitFor(() =>
      expect(undo()).toHaveAttribute('aria-disabled', 'false'),
    );

    await user.click(undo());
    expect(ruleShown()).toHaveTextContent('Sam');
    expect(undo()).toHaveAttribute('aria-disabled', 'true');
  });
});
