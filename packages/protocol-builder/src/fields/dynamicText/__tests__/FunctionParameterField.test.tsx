import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  FUNCTION_DEFINITIONS,
  type FunctionKind,
  type FunctionUse,
} from '@codaco/protocol-validation';
import {
  functionName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import { dynamicValueChoices } from '../../../localization/dynamicValueCatalog.ts';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { enIntl } from '../../../testing/i18n.ts';
import type {
  FunctionParameterSource,
  TextOwner,
} from '../editorEnvironment.ts';
import type { FunctionPillData } from '../functionDraft.ts';
import { FunctionParameters } from '../FunctionParameterField.tsx';
import { parameterMenuGroups } from '../FunctionParameterMenu.tsx';
import { newPill, readsPill } from '../functionPill.ts';
import { entitiesInContext } from '../useEditorEnvironment.ts';
import { namingFor } from '../valueNaming.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const NICKNAME = testId('dynamic/nickname');
const TITLE = testId('dynamic/title');
const A = testId('function/a');
const B = testId('function/b');
const C = testId('function/c');

const NAME_VALUE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NAME,
});
const LABEL_VALUE = dynamicValueNameFor({ kind: 'label', role: 'node' });
const NICKNAME_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: NICKNAME,
});
const TITLE_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: TITLE,
});

const NODE_VARIABLES = {
  [NAME]: { name: 'Name', type: 'text' },
} as const;

/** A reads Name; B reads A; C reads Name, as A does, but is another use. */
const FUNCTIONS: Readonly<Record<string, FunctionUse>> = {
  [A]: { function: 'initials', from: { value: NAME_VALUE } },
  [B]: {
    function: 'firstLetters',
    from: { value: functionName(A) },
    count: { number: 1 },
  },
  [C]: { function: 'initials', from: { value: NAME_VALUE } },
};

/**
 * The Person type, whose Nickname is the result of B (which reads A) and whose
 * Title is Name.
 */
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      variables: NODE_VARIABLES,
      functions: FUNCTIONS,
      dynamicAttributes: {
        [NICKNAME]: {
          name: 'Nickname',
          type: 'text',
          value: { value: functionName(B) },
        },
        [TITLE]: {
          name: 'Title',
          type: 'text',
          value: { value: NAME_VALUE },
        },
      },
    }),
  },
};

/** Text about a Person node that declares the three uses, over `codebook`. */
const sourceWith = (codebook: Codebook): FunctionParameterSource => {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
    dynamicAttributesFor: () => ({
      [NICKNAME]: { name: 'Nickname', type: 'text' },
      [TITLE]: { name: 'Title', type: 'text' },
    }),
    functions: FUNCTIONS,
  };
  return {
    naming: namingFor(enIntl, { context, codebook }),
    choices: dynamicValueChoices(context),
    entities: entitiesInContext(context),
    codebook,
  };
};

const source = sourceWith(CODEBOOK);

/** The same, where the answer to Name is encrypted. */
const ENCRYPTED_NAME_SOURCE: FunctionParameterSource = {
  ...source,
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        variables: { [NAME]: { name: 'Name', type: 'text', encrypted: true } },
      }),
    },
  },
};

const LABEL_OWNER: TextOwner = {
  kind: 'codebook',
  entity: 'node',
  type: PERSON,
};

describe('the values that read a function’s pill', () => {
  it('are the functions that read its use, directly or through another', () => {
    const reads = readsPill(A, FUNCTIONS, { kind: 'stage' }, CODEBOOK);
    expect(reads(functionName(A))).toBe(true);
    expect(reads(functionName(B))).toBe(true);
    expect(reads(functionName(C))).toBe(false);
    expect(reads(NAME_VALUE)).toBe(false);
  });

  it('are, for a codebook owner, the dynamic attributes whose values read the use', () => {
    const reads = readsPill(A, FUNCTIONS, LABEL_OWNER, CODEBOOK);
    // Nickname is the result of B, which reads A.
    expect(reads(NICKNAME_VALUE)).toBe(true);
    expect(reads(TITLE_VALUE)).toBe(false);
  });

  it('are listed in the menu of a parameter of the pill, and cannot be chosen, with the reason', () => {
    const from = FUNCTION_DEFINITIONS.initials.parameters[0];
    const listed = new Map(
      parameterMenuGroups(enIntl, source, from, undefined, {
        role: 'node',
        refuses: readsPill(A, FUNCTIONS, LABEL_OWNER, CODEBOOK),
      }).flatMap((group) =>
        group.options.map((option) => [option.value, option.unavailableReason]),
      ),
    );
    expect(listed.has(NAME_VALUE)).toBe(true);
    expect(listed.get(NAME_VALUE)).toBeUndefined();
    expect(listed.has(TITLE_VALUE)).toBe(true);
    expect(listed.get(TITLE_VALUE)).toBeUndefined();
    expect(listed.get(NICKNAME_VALUE)).toBe(
      'This dynamic attribute cannot be used here, because its own value depends on the value that you are editing.',
    );
    // A Label is wording, never a value.
    expect(listed.has(LABEL_VALUE)).toBe(false);
  });
});

/** The parameters of a new use of `kind`, read on the Person node. */
function Parameters({
  kind,
  onChange,
  onFieldBlur,
  locales = ['en'],
  from = source,
}: Readonly<{
  kind: FunctionKind;
  onChange?: (data: FunctionPillData) => void;
  onFieldBlur?: () => void;
  locales?: readonly ['en', ...string[]];
  from?: FunctionParameterSource;
}>) {
  const [pill] = useState(() => newPill(kind, 'node', [PERSON]));
  const [data, setData] = useState(pill.data);
  return (
    <AppI18nProvider locale="en" locales={ecosystemLocales}>
      <ProtocolLocalizationProvider
        localization={{ defaultLocale: 'en', locales }}
      >
        <FunctionParameters
          rootId={pill.id}
          data={data}
          onChange={(next) => {
            setData(next);
            onChange?.(next);
          }}
          {...(onFieldBlur !== undefined && { onFieldBlur })}
          source={from}
        />
      </ProtocolLocalizationProvider>
    </AppI18nProvider>
  );
}

/** The box in which a date is typed: a date input has no role. */
const dateBox = (): HTMLInputElement => {
  const box = screen
    .getAllByLabelText(/^Date/)
    .find((each) => each instanceof HTMLInputElement);
  if (!(box instanceof HTMLInputElement)) throw new Error('No date box');
  return box;
};

/** The first use of the last data given to `onChange`. */
const lastUse = (onChange: ReturnType<typeof vi.fn>) => {
  const data = onChange.mock.lastCall?.[0] as FunctionPillData | undefined;
  return data === undefined ? undefined : Object.values(data.uses)[0];
};

/** Opens the list of values of the parameter `label`. */
const openValues = async (
  user: ReturnType<typeof userEvent.setup>,
  label: string,
) => {
  const name = new RegExp(`^${label}`, 'u');
  await user.click(screen.getByRole('combobox', { name }));
  return within(await screen.findByRole('listbox', { name }));
};

/** Chooses the value `name` for the parameter `label`. */
const chooseValue = async (
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  name: RegExp,
) => {
  const values = await openValues(user, label);
  await user.click(values.getByRole('option', { name }));
};

describe('the parameters of a function', () => {
  it('change the pill’s data as text to look for is typed, and list the attributes that it finds', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Parameters kind="findAttribute" onChange={onChange} />);
    expect(screen.getByText('Enter the text to look for.')).toBeVisible();
    await user.type(
      screen.getByRole('textbox', { name: /Text to look for/ }),
      'name',
    );
    expect(lastUse(onChange)?.parameters.search).toEqual({ text: 'name' });
    expect(
      screen.getByText(
        'Attributes that the Find attribute function currently finds for Person nodes',
      ),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByText('Enter the text to look for.')).toBeNull(),
    );
  });

  it('say a problem in a live region that is there before the problem is', async () => {
    const user = userEvent.setup();
    render(<Parameters kind="findAttribute" />);
    const search = screen.getByRole('textbox', { name: /Text to look for/ });
    await user.type(search, 'name');
    // The region that `FieldErrors` draws, directly in the field.
    const region = screen
      .getByRole('group', { name: 'Text to look for' })
      .querySelector('[data-field-name] > [aria-live]');
    await waitFor(() => expect(region).toBeEmptyDOMElement());
    expect(search).not.toHaveAccessibleDescription();

    await user.clear(search);
    expect(region).toBeInTheDocument();
    expect(region).toHaveTextContent('Enter the text to look for.');
    expect(search).toHaveAccessibleDescription('Enter the text to look for.');
  });

  it('say when the text to look for is longer than the protocol allows', async () => {
    const user = userEvent.setup();
    render(<Parameters kind="findAttribute" />);
    await user.click(screen.getByRole('textbox', { name: /Text to look for/ }));
    await user.paste('n'.repeat(101));
    expect(
      screen.getByText('The text can be at most 100 characters long.'),
    ).toBeVisible();
  });

  it('read the text as a regular expression once that is chosen, keeping what was typed', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Parameters kind="findAttribute" onChange={onChange} />);
    await user.type(
      screen.getByRole('textbox', { name: /Text to look for/ }),
      '^na[[',
    );
    await chooseValue(user, 'Text to look for', /^Regular expression/);
    expect(lastUse(onChange)?.parameters.search).toEqual({ pattern: '^na[' });
    expect(
      screen.getByText('This regular expression is not valid.'),
    ).toBeVisible();
  });

  it('give the range of letters that First letters may keep', async () => {
    const user = userEvent.setup();
    render(<Parameters kind="firstLetters" />);
    const count = screen.getByRole('textbox', { name: /How many letters/ });
    await user.clear(count);
    await user.type(count, '101');
    expect(
      screen.getByText('Enter a whole number from 1 to 100.'),
    ).toBeVisible();
  });

  it('choose an attribute from the list of values of its type, and another in its place', async () => {
    const onChange = vi.fn();
    const onFieldBlur = vi.fn();
    const user = userEvent.setup();
    render(
      <Parameters
        kind="initials"
        onChange={onChange}
        onFieldBlur={onFieldBlur}
      />,
    );
    expect(screen.getByText('Choose a value.')).toBeVisible();
    await chooseValue(user, 'Text', /^Name/);
    expect(lastUse(onChange)?.parameters.from).toEqual({ value: NAME_VALUE });
    // A choice is one step of the text's history.
    expect(onFieldBlur).toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.queryByText('Choose a value.')).toBeNull(),
    );

    await chooseValue(user, 'Text', /^Title/);
    expect(lastUse(onChange)?.parameters.from).toEqual({ value: TITLE_VALUE });
  });

  it('have a field for each value of a list, one more with each “Add a value”, and never fewer than the function needs', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Parameters kind="add" onChange={onChange} />);
    const values = () => screen.getAllByRole('textbox', { name: /^Value \d/ });
    expect(values()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Delete value/ })).toBeNull();

    await user.type(values()[0]!, '1.5');
    await user.type(values()[1]!, '-2');
    await user.click(screen.getByRole('button', { name: 'Add a value' }));
    await user.type(values()[2]!, '3');
    expect(lastUse(onChange)?.parameters.values).toEqual([
      { number: 1.5 },
      { number: -2 },
      { number: 3 },
    ]);

    await user.click(screen.getByRole('button', { name: 'Delete value 2' }));
    expect(lastUse(onChange)?.parameters.values).toEqual([
      { number: 1.5 },
      { number: 3 },
    ]);
    expect(values()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /^Delete value/ })).toBeNull();
    // The button that was pressed is gone: the keyboard stays in the fields.
    expect(screen.getByRole('button', { name: 'Add a value' })).toHaveFocus();
  });

  it('nest a function in one value of a list, with its fields beneath it', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Parameters kind="add" onChange={onChange} />);
    await chooseValue(user, 'Value 2', /^Years since/);

    const data = onChange.mock.lastCall?.[0] as FunctionPillData;
    const uses = Object.entries(data.uses);
    const nested = uses.find(([, use]) => use.function === 'yearsSince');
    expect(lastUse(onChange)?.parameters.values).toEqual([
      expect.anything(),
      { value: functionName(nested![0]) },
    ]);
    expect(screen.getByText('Enter a date or choose a value.')).toBeVisible();
  });

  it('take a date', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Parameters kind="yearsSince" onChange={onChange} />);
    expect(screen.getByText('Enter a date or choose a value.')).toBeVisible();
    fireEvent.change(dateBox(), {
      target: { value: '1990-12-31' },
    });
    expect(lastUse(onChange)?.parameters.date).toEqual({ date: '1990-12-31' });
    await waitFor(() =>
      expect(screen.queryByText('Enter a date or choose a value.')).toBeNull(),
    );

    const values = await openValues(user, 'Date');
    expect(
      values.getByRole('option', { name: /^Today’s date/ }),
    ).toBeInTheDocument();
  });

  it('refuse an encrypted attribute for the text to look for, also through a function nested in it', async () => {
    const user = userEvent.setup();
    // Initials on its own can show the first letters of an encrypted answer.
    const { unmount } = render(
      <Parameters kind="initials" from={ENCRYPTED_NAME_SOURCE} />,
    );
    const initials = await openValues(user, 'Text');
    expect(initials.getByRole('option', { name: /^Name/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    unmount();

    render(<Parameters kind="findAttribute" from={ENCRYPTED_NAME_SOURCE} />);
    const search = await openValues(user, 'Text to look for');
    expect(search.getByRole('option', { name: /^Name/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(search.getByRole('option', { name: /^Initials/ }));
    const nested = await openValues(user, 'Text(?! to look for)');
    expect(nested.getByRole('option', { name: /^Name/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('refuse to divide by 0', async () => {
    const user = userEvent.setup();
    render(<Parameters kind="divide" />);
    await user.type(screen.getByRole('textbox', { name: /^Divide by/ }), '0');
    expect(screen.getByText('A number cannot be divided by 0.')).toBeVisible();
  });

  it('say that they are the same in every language, in a protocol of more than one', () => {
    const { unmount } = render(<Parameters kind="findAttribute" />);
    expect(
      screen.queryByText('The parameters are the same in every language.'),
    ).toBeNull();
    unmount();
    render(<Parameters kind="findAttribute" locales={['en', 'fr']} />);
    expect(
      screen.getByText('The parameters are the same in every language.'),
    ).toBeVisible();
  });

  it('say that a function with none has no parameters', () => {
    render(<Parameters kind="nodeNumber" />);
    expect(screen.getByText('This function has no parameters.')).toBeVisible();
  });

  // The schema accepts an empty name, which would leave a gap in the sentence.
  it.each([
    ['its name', { [PERSON]: nodeTypeFixture({ name: 'Person' }) }, 'Person'],
    [
      'its id where it has no name',
      { [PERSON]: nodeTypeFixture({ name: '' }) },
      PERSON,
    ],
  ])('describe Node number with the node type by %s', (_, node, nodeType) => {
    render(<Parameters kind="nodeNumber" from={sourceWith({ node })} />);
    expect(
      screen.getByText(`among the ${nodeType} nodes`, { exact: false }),
    ).toBeVisible();
  });

  it('describe Node number without a node type where the codebook has none of it', () => {
    render(<Parameters kind="nodeNumber" from={sourceWith({ node: {} })} />);
    expect(
      screen.getByText('among the nodes of its type', { exact: false }),
    ).toBeVisible();
  });
});
