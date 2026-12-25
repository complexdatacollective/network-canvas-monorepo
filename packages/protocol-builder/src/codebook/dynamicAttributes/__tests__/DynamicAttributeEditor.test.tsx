import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Codebook, Condition } from '@codaco/protocol-validation';

import type { CodebookSubject } from '../../../protocol-context.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';
import {
  attributeValue,
  dynamicAttributeCodebook,
  EGO_OWNER,
  FRIEND,
  FRIEND_OWNER,
  INTERVIEW_OWNER,
  interviewValue,
  informationStage,
  KNOWS_OWNER,
  NAME,
  NICKNAME,
  type OwnersDefinitions,
} from '../../../testing/dynamicAttributeProtocol.ts';
import { DynamicAttributeStoryHost } from '../../../testing/DynamicAttributeStoryHost.tsx';
import { testId } from '../../../testing/testId.ts';
import { DynamicAttributeEditor } from '../DynamicAttributeEditor.tsx';

const EDITED = testId('edited');
const SECOND = testId('second');

const skipLogic = (rule: unknown) => ({
  skipLogic: { action: 'SKIP', filter: { rules: [rule] } },
});

const nodeRule = (attribute: string) =>
  ({
    id: testId('rule'),
    type: 'node',
    options: { type: FRIEND, attribute, operator: 'EXACTLY', value: 'A' },
  }) as Condition['rules'][number];

function Opened({
  onSave,
  ...props
}: Readonly<{
  codebook: Codebook;
  owner: CodebookSubject;
  onSave: (id: string, result: unknown) => void;
}>) {
  // The stages of the host, which use the attribute.
  const { orderedStages } = useProtocolContext();
  if (orderedStages.length === 0) return null;
  return (
    <DynamicAttributeEditor
      open
      onClose={() => undefined}
      attributeId={EDITED}
      onSave={onSave}
      {...props}
    />
  );
}

const renderEditor = async (
  definitions: OwnersDefinitions,
  owner: CodebookSubject,
  stages = [informationStage('Welcome')],
) => {
  const onSave = vi.fn();
  render(
    <DynamicAttributeStoryHost definitions={definitions} stages={stages}>
      <Opened
        codebook={dynamicAttributeCodebook(definitions)}
        owner={owner}
        onSave={onSave}
      />
    </DynamicAttributeStoryHost>,
  );
  const dialog = within(await screen.findByRole('dialog'));
  return { user: userEvent.setup(), dialog, onSave };
};

/** An edge type and the ego with an attribute that a Text can read. */
const WITH_TEXT: OwnersDefinitions = {
  knows: { variables: { [NAME]: { name: 'notes', type: 'text' } } },
  ego: { variables: { [NAME]: { name: 'full name', type: 'text' } } },
};
const EVERY_TYPE = ['Text', 'Number', 'Boolean', 'Date', 'Categorical'];

describe('the editor of a dynamic attribute', () => {
  it.each([
    ['a node type', FRIEND_OWNER, EVERY_TYPE],
    ['an edge type', KNOWS_OWNER, EVERY_TYPE],
    ['the ego', EGO_OWNER, EVERY_TYPE],
    ['the interview', INTERVIEW_OWNER, EVERY_TYPE.slice(1)],
  ])(
    'offers %s only the types that can be given a value',
    async (_name, owner, offered) => {
      const { user, dialog } = await renderEditor(WITH_TEXT, owner);
      const type = dialog.getByRole('combobox', { name: /^Type/ });
      const types = within(type)
        .getAllByRole('option')
        .map((option) => option.textContent);
      expect(types).toEqual(['Select a type', ...offered]);

      // Rules make a Boolean, and its own options a Categorical.
      for (const name of ['Text', 'Number', 'Date']) {
        if (!types.includes(name)) continue;
        await user.selectOptions(type, name);
        await user.click(
          await dialog.findByRole('combobox', { name: /^Value/ }),
        );
        const values = within(await screen.findByRole('listbox'));
        expect(
          values
            .getAllByRole('option')
            .filter((value) => value.getAttribute('aria-disabled') !== 'true'),
        ).not.toEqual([]);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
      }
    },
  );

  it('refuses a value that reads an encrypted answer which a rule compares, and names the place', async () => {
    const { user, dialog, onSave } = await renderEditor(
      {
        friend: {
          dynamicAttributes: {
            [EDITED]: {
              name: 'known as',
              type: 'text',
              value: attributeValue('node', NICKNAME),
            },
          },
        },
      },
      FRIEND_OWNER,
      [informationStage('Known', skipLogic(nodeRule(EDITED)))],
    );
    expect(
      dialog.getByText(
        'The type cannot be changed, because this attribute is used by the stage “Known”.',
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: /^Type/ })).toHaveAttribute(
      'readonly',
    );

    const value = dialog.getByRole('combobox', { name: /^Value/ });
    await user.click(value);
    await user.click(
      await screen.findByRole('option', { name: /secret name/ }),
    );
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(
      await dialog.findByText(
        'This value uses the encrypted attribute “secret name”, but the answers to an encrypted attribute cannot be used by a rule in the stage “Known”. Choose another value, or change those first.',
      ),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    await user.click(value);
    await user.click(await screen.findByRole('option', { name: /^name/ }));
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  });

  it('lists another attribute of the interview that reads it as unavailable, with the reason', async () => {
    const { user, dialog } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: { name: 'first', type: 'number', value: { number: 1 } },
            [SECOND]: {
              name: 'second',
              type: 'number',
              value: interviewValue(EDITED),
            },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    await user.click(dialog.getByRole('combobox', { name: /^Value/ }));
    const second = await screen.findByRole('option', { name: /^second/ });
    expect(second).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('option', { name: /^household size/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('option', { name: /^first/ })).toBeNull();
    // Choosing it says why it cannot be chosen, and changes nothing.
    await user.click(second);
    expect(
      await screen.findAllByText(
        'This dynamic attribute cannot be used here, because its own value depends on the value that you are editing.',
      ),
    ).not.toHaveLength(0);
    expect(dialog.getByText('The value is 1.')).toBeInTheDocument();
  });

  it('writes nothing when nothing was changed', async () => {
    const { user, dialog, onSave } = await renderEditor(
      {
        interview: {
          dynamicAttributes: {
            [EDITED]: { name: 'first', type: 'number', value: { number: 1 } },
          },
        },
      },
      INTERVIEW_OWNER,
    );
    const name = dialog.getByRole('textbox', { name: /^Name/ });
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await user.type(name, ' one');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledWith(EDITED, {
      attribute: { name: 'first one', type: 'number', value: { number: 1 } },
      conditions: {},
      functions: {},
    });
  });
});
