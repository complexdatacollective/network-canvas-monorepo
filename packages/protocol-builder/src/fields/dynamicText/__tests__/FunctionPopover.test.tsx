import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import {
  type Codebook,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  dynamicValueNameFor,
  type FunctionUse,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { dynamicValueChoices } from '../../../localization/dynamicValueCatalog.ts';
import { enIntl } from '../../../testing/i18n.ts';
import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import type {
  FunctionSettingsSource,
  TextOwner,
} from '../editorEnvironment.ts';
import {
  FunctionInsertStep,
  readersOfUse,
  textValueChoices,
} from '../FunctionPopover.tsx';
import { entitiesInContext } from '../useEditorEnvironment.ts';
import { namingFor } from '../valueNaming.ts';

const PERSON = testTypeId('person');
/** The role of the node that the text is about. */
const NODE: DynamicValueRole = 'node';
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

const NODE_VARIABLES = { [NAME]: { name: 'Name', type: 'text' } } as const;

/** A reads Name; B reads A; C reads Name, as A does, but is another use. */
const FUNCTIONS: Readonly<Record<string, FunctionUse>> = {
  [A]: { function: 'initials', value: NAME_VALUE },
  [B]: { function: 'firstLetters', value: fn(A), count: 1 },
  [C]: { function: 'initials', value: NAME_VALUE },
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
const source: FunctionSettingsSource = (() => {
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

const offeredTo = (id: string, owner: TextOwner) =>
  textValueChoices(
    source,
    'node',
    readersOfUse(id, FUNCTIONS, owner, CODEBOOK),
  ).map((option) => option.value);

describe('the values that a use of a function being edited can read', () => {
  it('leaves out the use itself and every function that reads it', () => {
    const offered = offeredTo(A, { kind: 'stage' });
    expect(offered).not.toContain(fn(A));
    expect(offered).not.toContain(fn(B));
    expect(offered).toEqual(
      expect.arrayContaining([NAME_VALUE, fn(C), LABEL_VALUE, NICKNAME_VALUE]),
    );
  });

  it('offers a function that reads another use, when editing that other use', () => {
    expect(offeredTo(C, { kind: 'stage' })).toEqual(
      expect.arrayContaining([fn(A), fn(B)]),
    );
  });

  it('leaves out, for a codebook owner, the definition being edited and each one whose text shows the use', () => {
    const offered = offeredTo(A, {
      kind: 'codebook',
      entity: 'node',
      type: PERSON,
      definition: 'label',
    });
    // The Label is being edited, and contains A's pill.
    expect(offered).not.toContain(LABEL_VALUE);
    // Nickname shows B, which reads A.
    expect(offered).not.toContain(NICKNAME_VALUE);
    expect(offered).toEqual(
      expect.arrayContaining([NAME_VALUE, TITLE_VALUE, fn(C)]),
    );
  });
});

/** An outer form like the stage editor's, with the step in a portal. */
function InStageForm({
  onStageSubmit,
  children,
}: Readonly<{ onStageSubmit: () => void; children: ReactNode }>) {
  return (
    <AppI18nProvider locale="en" locales={ecosystemLocales}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onStageSubmit();
        }}
      >
        {createPortal(children, document.body)}
      </form>
    </AppI18nProvider>
  );
}

describe('the settings step of the Insert attribute menu', () => {
  const renderStep = (
    kind: 'findAttribute' | 'firstLetters' = 'findAttribute',
  ) => {
    const onStageSubmit = vi.fn();
    const onInsert = vi.fn();
    render(
      <InStageForm onStageSubmit={onStageSubmit}>
        <FunctionInsertStep
          kind={kind}
          role={NODE}
          source={source}
          onInsert={onInsert}
          onBack={() => undefined}
        />
      </InStageForm>,
    );
    return { onStageSubmit, onInsert, user: userEvent.setup() };
  };

  it('takes the keyboard on its first setting as it opens', async () => {
    renderStep();
    await waitFor(() =>
      expect(
        screen.getByRole('textbox', { name: /Text to look for/ }),
      ).toHaveFocus(),
    );
  });

  it('inserts the function with Insert, without submitting the form around the text', async () => {
    const { onStageSubmit, onInsert, user } = renderStep();
    await user.type(
      screen.getByRole('textbox', { name: /Text to look for/ }),
      'name',
    );
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    expect(onInsert).toHaveBeenCalledWith({
      function: 'findAttribute',
      about: 'node',
      search: 'name',
    });
    expect(onStageSubmit).not.toHaveBeenCalled();
  });

  it('inserts the function with Enter, without submitting the form around the text', async () => {
    const { onStageSubmit, onInsert, user } = renderStep();
    await user.type(
      screen.getByRole('textbox', { name: /Text to look for/ }),
      'name{Enter}',
    );
    expect(onInsert).toHaveBeenCalledTimes(1);
    expect(onStageSubmit).not.toHaveBeenCalled();
  });

  it('says when the text to look for is longer than the protocol allows, and inserts nothing', async () => {
    const { onInsert, user } = renderStep();
    const search = screen.getByRole('textbox', { name: /Text to look for/ });
    await user.click(search);
    await user.paste('n'.repeat(101));
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    expect(
      await screen.findByText('The text can be at most 100 characters long.'),
    ).toBeInTheDocument();
    expect(onInsert).not.toHaveBeenCalled();

    await user.click(search);
    await user.keyboard('{End}{Backspace}');
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    expect(onInsert).toHaveBeenCalledWith({
      function: 'findAttribute',
      about: 'node',
      search: 'n'.repeat(100),
    });
  });

  it('gives the range of letters that First letters may keep', async () => {
    const { onInsert, user } = renderStep('firstLetters');
    const count = screen.getByRole('spinbutton', { name: /How many letters/ });
    await user.clear(count);
    await user.type(count, '101');
    await user.click(screen.getByRole('button', { name: 'Insert' }));
    expect(
      await screen.findByText('Enter a whole number from 1 to 100.'),
    ).toBeInTheDocument();
    expect(onInsert).not.toHaveBeenCalled();
  });
});
