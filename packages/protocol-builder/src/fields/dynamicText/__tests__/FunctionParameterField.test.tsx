import { render, screen, within } from '@testing-library/react';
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
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { dynamicValueChoices } from '../../../localization/dynamicValueCatalog.ts';
import { ProtocolLocalizationProvider } from '../../../localization/ProtocolLocalization.tsx';
import { enIntl } from '../../../testing/i18n.ts';
import type {
  FunctionParameterSource,
  TextOwner,
} from '../editorEnvironment.ts';
import { FunctionParameters } from '../FunctionParameterField.tsx';
import { parameterMenuGroups } from '../FunctionParameterMenu.tsx';
import { type FunctionPillData, newPill, readsPill } from '../functionPill.ts';
import { entitiesInContext } from '../useEditorEnvironment.ts';
import { namingFor } from '../valueNaming.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const NICKNAME = testId('dynamic/nickname');
const TITLE = testId('dynamic/title');
const A = testId('function/a');
const B = testId('function/b');
const C = testId('function/c');

const fn = (id: string) => dynamicValueNameFor({ kind: 'function', id });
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
    from: { value: fn(A) },
    count: { number: 1 },
  },
  [C]: { function: 'initials', from: { value: NAME_VALUE } },
};

/**
 * The Person type, whose Nickname shows B (which reads A) and whose Title
 * shows only Name.
 */
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      variables: NODE_VARIABLES,
      dynamicAttributes: {
        [NICKNAME]: { name: 'Nickname', text: { en: `{${fn(B)}}` } },
        [TITLE]: { name: 'Title', text: { en: `{${NAME_VALUE}}` } },
      },
    }),
  },
};

/** Text about a Person node that declares the three uses. */
const source: FunctionParameterSource = (() => {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
    dynamicAttributesFor: () => ({
      [NICKNAME]: { name: 'Nickname' },
      [TITLE]: { name: 'Title' },
    }),
    functions: FUNCTIONS,
  };
  return {
    naming: namingFor(enIntl, { context }),
    choices: dynamicValueChoices(context),
    entities: entitiesInContext(context),
    codebook: CODEBOOK,
    readsDynamicAttributes: true,
  };
})();

const LABEL_OWNER: TextOwner = {
  kind: 'codebook',
  entity: 'node',
  type: PERSON,
  definition: 'label',
};

describe('the values that read a function’s pill', () => {
  it('are the functions that read its use, directly or through another', () => {
    const reads = readsPill(A, FUNCTIONS, { kind: 'stage' }, CODEBOOK);
    expect(reads(fn(A))).toBe(true);
    expect(reads(fn(B))).toBe(true);
    expect(reads(fn(C))).toBe(false);
    expect(reads(NAME_VALUE)).toBe(false);
  });

  it('are, for a codebook owner, the definition being edited and each one whose text shows the use', () => {
    const reads = readsPill(A, FUNCTIONS, LABEL_OWNER, CODEBOOK);
    // The Label is being edited, and contains A's pill.
    expect(reads(LABEL_VALUE)).toBe(true);
    // Nickname shows B, which reads A.
    expect(reads(NICKNAME_VALUE)).toBe(true);
    expect(reads(TITLE_VALUE)).toBe(false);
  });

  it('are not listed in the menu of a parameter of the pill', () => {
    const from = FUNCTION_DEFINITIONS.initials.parameters[0];
    const listed = parameterMenuGroups(
      enIntl,
      source,
      from,
      undefined,
      'node',
      readsPill(A, FUNCTIONS, LABEL_OWNER, CODEBOOK),
    ).flatMap((group) => group.options.map((option) => option.value));
    expect(listed).toContain(NAME_VALUE);
    expect(listed).toContain(TITLE_VALUE);
    expect(listed).not.toContain(LABEL_VALUE);
    expect(listed).not.toContain(NICKNAME_VALUE);
  });
});

/** The parameters of a new use of `kind`, read on the Person node. */
function Parameters({
  kind,
  onChange,
  onFieldBlur,
  locales = ['en'],
}: Readonly<{
  kind: FunctionKind;
  onChange?: (data: FunctionPillData) => void;
  onFieldBlur?: () => void;
  locales?: readonly ['en', ...string[]];
}>) {
  const [pill] = useState(() => newPill(kind, 'node', [PERSON]));
  const [data, setData] = useState(pill.data);
  return (
    <AppI18nProvider locale="en" locales={ecosystemLocales}>
      <ProtocolLocalizationProvider
        localization={{ defaultLocale: 'en', locales }}
      >
        <FunctionParameters
          kind={kind}
          rootId={pill.id}
          data={data}
          onChange={(next) => {
            setData(next);
            onChange?.(next);
          }}
          {...(onFieldBlur !== undefined && { onFieldBlur })}
          source={source}
        />
      </ProtocolLocalizationProvider>
    </AppI18nProvider>
  );
}

/** The first use of the last data given to `onChange`. */
const lastUse = (onChange: ReturnType<typeof vi.fn>) => {
  const data = onChange.mock.lastCall?.[0] as FunctionPillData | undefined;
  return data === undefined ? undefined : Object.values(data.uses)[0];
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
    expect(screen.queryByText('Enter the text to look for.')).toBeNull();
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
    await user.click(screen.getByRole('radio', { name: 'Regular expression' }));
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

  it('choose an attribute from the menu of values of its type, and remove it again', async () => {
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
    expect(screen.getByText('Choose an attribute.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Choose a value' }));
    const menu = await screen.findByRole('listbox', { name: 'Choose a value' });
    await user.click(within(menu).getByRole('option', { name: /Name/ }));
    expect(lastUse(onChange)?.parameters.from).toEqual({ value: NAME_VALUE });
    // A choice is one step of the text's history.
    expect(onFieldBlur).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(lastUse(onChange)?.parameters.from).toBeUndefined();
    expect(screen.getByText('Choose an attribute.')).toBeVisible();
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
});
