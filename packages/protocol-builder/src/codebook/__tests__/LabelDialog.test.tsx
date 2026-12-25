import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { useCodebookDynamicAttributes } from '../../localization/useCodebookDynamicAttributes.ts';
import {
  CodebookDefinitionStoryHost,
  KNOWS,
  PERSON,
  PillHarness,
} from '../../testing/CodebookDefinitionStoryHost.tsx';
import { fixtureVariableId } from '../../testing/protocolFixture.ts';
import { testId } from '../../testing/testId.ts';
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

const renderPill = ({
  end = false,
  readOnly = false,
}: Readonly<{ end?: boolean; readOnly?: boolean }> = {}) => {
  const user = userEvent.setup();
  render(
    <CodebookDefinitionStoryHost
      person={(person) => ({ ...person, label: { 'en-US': 'Somebody' } })}
    >
      <PillHarness
        roles={end ? ['edge', 'edgeFrom', 'edgeTo'] : ['node']}
        types={end ? { edge: KNOWS } : { node: PERSON }}
        valueName={dynamicValueNameFor({
          kind: 'label',
          role: end ? 'edgeFrom' : 'node',
        })}
        Editor={LabelDialog}
        readOnly={readOnly}
      />
      <ElsewhereWriter />
    </CodebookDefinitionStoryHost>,
  );
  return user;
};

const stored = () => screen.getByTestId('stored');

const openPill = async (
  user: ReturnType<typeof userEvent.setup>,
  name = 'Label of person nodes',
) => {
  // Opened once the protocol has loaded, as a researcher would see it.
  await waitFor(() => expect(stored()).toHaveTextContent('Somebody'));
  await user.click(screen.getByTestId('pill'));
  return screen.findByRole('dialog', { name });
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

  it('stays open without a label, and says that one is needed', async () => {
    const user = renderPill();
    const dialog = await openPill(user);
    await typeInLabel(
      user,
      dialog,
      `${'{Backspace}'.repeat('Somebody'.length)}${'{Delete}'.repeat('Somebody'.length)}`,
    );

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Enter the label.',
    );
    expect(stored()).toHaveTextContent('Somebody');
  });

  it('only shows the label in text that cannot be changed', async () => {
    const user = renderPill({ readOnly: true });
    const dialog = await openPill(user);

    expect(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    ).toHaveAttribute('contenteditable', 'false');
    expect(within(dialog).queryByRole('button', { name: 'Save' })).toBeNull();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it('first asks which node type’s label to edit for an end of an edge', async () => {
    const user = renderPill({ end: true });
    const choice = await openPill(
      user,
      'Which node type’s label do you want to edit?',
    );

    await user.click(within(choice).getByRole('button', { name: /^person/ }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Label of person nodes',
    });
    expect(
      within(dialog).getByRole('textbox', { name: 'Label' }),
    ).toHaveTextContent('Somebody');
  });
});
