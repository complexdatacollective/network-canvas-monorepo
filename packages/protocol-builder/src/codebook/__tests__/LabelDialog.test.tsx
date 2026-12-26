import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import {
  CodebookDefinitionStoryHost,
  PERSON,
  PillHarness,
} from '../../testing/CodebookDefinitionStoryHost.tsx';
import { fixtureVariableId } from '../../testing/protocolFixture.ts';
import { LabelDialog } from '../LabelDialog.tsx';

const NICKNAME = testId('dynamic attribute/nickname');
const ADULT = testId('dynamic attribute/adult');
const IS_ADULT = testId('condition/adult');
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const NOTHING_READ = { conditions: {}, functions: {} };

/** Writes to the codebook made elsewhere, such as by a collaborator. */
let elsewhere: ReturnType<typeof useCodebookDynamicAttributes> | undefined;

function ElsewhereWriter() {
  elsewhere = useCodebookDynamicAttributes();
  return null;
}

/** Writes the Boolean "adult" of the Person type, true above the age `age`. */
const saveAdultElsewhere = (age: number) =>
  act(async () => {
    await elsewhere?.saveDynamicAttribute(
      { entity: 'node', type: PERSON },
      ADULT,
      {
        attribute: { name: 'adult', type: 'boolean', conditionId: IS_ADULT },
        conditions: {
          [IS_ADULT]: {
            about: 'node',
            rules: [
              {
                id: testId('rule/adult'),
                type: 'node',
                options: {
                  type: PERSON,
                  attribute: AGE,
                  operator: 'GREATER_THAN',
                  value: age,
                },
              },
            ],
          },
        },
        functions: {},
      },
    );
  });

const pill = (readOnly: boolean) => (
  <CodebookDefinitionStoryHost
    person={(person) => ({ ...person, label: { 'en-US': 'Somebody' } })}
  >
    <PillHarness
      roles={['node']}
      types={{ node: PERSON }}
      valueName={dynamicValueNameFor({ kind: 'label', role: 'node' })}
      Editor={LabelDialog}
      readOnly={readOnly}
    />
    <ElsewhereWriter />
  </CodebookDefinitionStoryHost>
);

/** Shows the pill; `loseEditing` makes its text read-only, as a takeover does. */
const renderEditablePill = () => {
  const user = userEvent.setup();
  const { rerender } = render(pill(false));
  return { user, loseEditing: () => rerender(pill(true)) };
};

const renderPill = () => renderEditablePill().user;

const stored = () => screen.getByTestId('stored');

const openPill = async (user: ReturnType<typeof userEvent.setup>) => {
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() => expect(stored()).toHaveTextContent('Somebody'));
  await user.click(screen.getByTestId('pill'));
  return screen.findByRole('dialog', { name: 'Label of person nodes' });
};

const typeInLabel = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  typed: string,
) => {
  await user.click(within(dialog).getByRole('textbox', { name: 'Label' }));
  await user.keyboard(typed);
};

describe('the dialog of a node’s label pill', () => {
  it('writes the label with Save, and keeps what was changed elsewhere', async () => {
    const user = renderPill();
    const dialog = await openPill(user);
    await typeInLabel(user, dialog, '!');
    await act(async () => {
      await elsewhere?.saveDynamicAttribute(
        { entity: 'node', type: PERSON },
        NICKNAME,
        {
          attribute: { name: 'nickname', type: 'number', value: { number: 1 } },
          ...NOTHING_READ,
        },
      );
    });
    expect(stored()).not.toHaveTextContent('!');

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(stored()).toHaveTextContent('!'));
    expect(stored()).toHaveTextContent('"name":"nickname"');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('keeps a rule of a dynamic attribute that was changed elsewhere while the label was edited', async () => {
    const user = renderPill();
    await waitFor(() => expect(stored()).toHaveTextContent('Somebody'));
    await saveAdultElsewhere(17);
    await waitFor(() => expect(stored()).toHaveTextContent('"value":17'));

    const dialog = await openPill(user);
    await typeInLabel(user, dialog, '!');
    await saveAdultElsewhere(20);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(stored()).toHaveTextContent('!'));
    expect(stored()).toHaveTextContent('"value":20');
    expect(stored()).not.toHaveTextContent('"value":17');
  });

  it('leaves the codebook as it was with Cancel, once the change is discarded', async () => {
    const user = renderPill();
    const dialog = await openPill(user);
    const before = stored().textContent;
    await typeInLabel(user, dialog, '!');

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );

    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(stored().textContent).toBe(before);
  });

  it('writes nothing with Save where nothing was changed, even after the label changed elsewhere', async () => {
    const user = renderPill();
    const dialog = await openPill(user);
    await act(async () => {
      await elsewhere?.saveLabel(
        PERSON,
        { 'en-US': 'Someone else' },
        NOTHING_READ,
      );
    });
    await waitFor(() => expect(stored()).toHaveTextContent('Someone else'));

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(stored()).toHaveTextContent('Someone else');
  });

  it('keeps what was typed when editing is lost, and refuses to save it', async () => {
    const { user, loseEditing } = renderEditablePill();
    const dialog = await openPill(user);
    await typeInLabel(user, dialog, 'ZZZ');

    loseEditing();

    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('ZZZ');
    const save = within(dialog).getByRole('button', { name: 'Save' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription(/./);
    await user.click(save);
    expect(dialog).toHaveTextContent('ZZZ');
    expect(stored()).not.toHaveTextContent('ZZZ');
  });
});
