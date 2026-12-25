import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
  FunctionKind,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import { FunctionParameters } from './FunctionParameterField.tsx';
import { newPill } from './functionPill.ts';
import { useEditorEnvironment } from './useEditorEnvironment.ts';

const PERSON = testTypeId('person');
const FRIEND = testTypeId('friend');
const NODE_VARIABLES = {
  [testVariableId('first-name')]: { name: 'First name', type: 'text' },
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
  edge: {
    [FRIEND]: { name: 'Friend', color: 'edge-color-seq-1' },
    [testTypeId('advises')]: {
      name: 'Asks for advice',
      color: 'edge-color-seq-3',
      directed: true,
    },
  },
};

/**
 * The parameters of a new use of `kind`, about a Person node, in a protocol
 * with the languages `locales`. The use's parameters, as they are changed,
 * are shown below the fields.
 */
function ParametersHarness({
  kind,
  locales,
}: Readonly<{
  kind: FunctionKind;
  locales: readonly ['en', ...string[]];
}>) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales }}
    >
      <div className="max-w-md p-8">
        <Parameters kind={kind} />
      </div>
    </ProtocolLocalizationProvider>
  );
}

function Parameters({ kind }: Readonly<{ kind: FunctionKind }>) {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
  };
  const { environment } = useEditorEnvironment({
    site: {
      context,
      conditions: {
        values: {},
        codebook: CODEBOOK,
        subject: { entity: 'node', type: PERSON },
        allowEgoRules: false,
      },
    },
    locale: 'en',
    readOnly: false,
  });
  const source: FunctionParameterSource = {
    naming: environment.naming,
    choices: environment.choices,
    entities: environment.entities,
    codebook: CODEBOOK,
  };
  const [pill] = useState(() => newPill(kind, 'node', [PERSON]));
  const [data, setData] = useState(pill.data);
  return (
    <>
      <FunctionParameters
        rootId={pill.id}
        data={data}
        onChange={setData}
        source={source}
      />
      <output data-testid="parameters" className="block font-mono text-xs">
        {JSON.stringify(data.uses[pill.id]?.parameters)}
      </output>
    </>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Function parameters',
  component: ParametersHarness,
  parameters: {
    docs: {
      description: {
        component:
          'The parameters of one function, as the popover of its pill and the rule editor show them: the function’s name, what it does, and a field for each parameter. The value of each parameter is chosen from the list of values of its type, as the value of a dynamic attribute is; a parameter that is typed has a box beside the list. In a protocol with more than one language, a note says that the parameters are the same in every language.',
      },
    },
  },
  args: { kind: 'findAttribute', locales: ['en'] },
  tags: ['autodocs'],
} satisfies Meta<typeof ParametersHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Find attribute: the text to look for, and the attributes that it finds
 * once some is typed.
 */
export const FindAttribute: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('Enter the text to look for.'),
    ).toBeVisible();
    await userEvent.type(
      canvas.getByRole('textbox', { name: /Text to look for/ }),
      'name',
    );
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).toHaveTextContent(
        '"search":{"text":"name"}',
      ),
    );
    await expect(
      canvas.getByText(
        'Attributes that the Find attribute function currently finds for Person nodes',
      ),
    ).toBeVisible();
    await expect(
      canvas.queryByText('Enter the text to look for.'),
    ).not.toBeInTheDocument();
  },
};

/**
 * Initials: the attribute is chosen from the list of values of its type, and
 * then another in its place.
 */
export const ChooseAnAttribute: Story = {
  args: { kind: 'initials' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await expect(await canvas.findByText('Choose a value.')).toBeVisible();
    const choose = async (name: RegExp) => {
      await userEvent.click(canvas.getByRole('combobox', { name: /^Text/ }));
      const values = within(await body.findByRole('listbox', { name: 'Text' }));
      // Only text attributes: Initials cannot read a number.
      await expect(
        values.queryByRole('option', { name: /^Age/ }),
      ).not.toBeInTheDocument();
      await userEvent.click(values.getByRole('option', { name }));
    };
    await choose(/^Name/);
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).toHaveTextContent(
        /^\{"from":\{"value":"[^"]+"\}\}$/,
      ),
    );
    await expect(canvas.queryByText('Choose a value.')).not.toBeInTheDocument();
    const name = canvas.getByTestId('parameters').textContent;

    // Another value takes its place.
    await choose(/^First name/);
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).not.toHaveTextContent(name),
    );
  },
};

/** In a protocol with more than one language, the note about languages. */
export const SeveralLanguages: Story = {
  args: { locales: ['en', 'fr'] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('The parameters are the same in every language.'),
    ).toBeVisible();
  },
};

/**
 * Add takes several values: a field for each, numbered, and a button that adds
 * one more. Those beyond the two that it needs can be deleted.
 */
export const SeveralValues: Story = {
  args: { kind: 'add' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      await canvas.findByRole('textbox', { name: /^Value 1/ }),
      '1.5',
    );
    await userEvent.type(
      canvas.getByRole('textbox', { name: /^Value 2/ }),
      '-2',
    );
    await expect(
      canvas.queryByRole('button', { name: /^Delete value/ }),
    ).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Add a value' }));
    await userEvent.type(
      canvas.getByRole('textbox', { name: /^Value 3/ }),
      '3',
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Delete value 2' }),
    );
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).toHaveTextContent(
        '{"values":[{"number":1.5},{"number":3}]}',
      ),
    );
  },
};

/** The box in which a date is typed: a date input has no role. */
const dateBox = (canvasElement: HTMLElement): HTMLElement => {
  const box = canvasElement.querySelector<HTMLElement>('input[type="date"]');
  if (box === null) throw new Error('No date box');
  return box;
};

/** Years since takes a date, typed or read from a value. */
export const ADate: Story = {
  args: { kind: 'yearsSince' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('Enter a date or choose a value.'),
    ).toBeVisible();
    await userEvent.type(dateBox(canvasElement), '1990-12-31');
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).toHaveTextContent(
        '{"date":{"date":"1990-12-31"}}',
      ),
    );
  },
};

/**
 * Number of edges counts the edges of any type until an edge type is chosen,
 * so it is complete from the start.
 */
export const AnEdgeType: Story = {
  args: { kind: 'numberOfEdges' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const box = await canvas.findByRole('combobox', { name: /^Edge type/ });
    await expect(box).toHaveTextContent('any type');
    await expect(canvas.getByTestId('parameters')).toHaveTextContent('{}');
    const choose = async (name: string) => {
      await userEvent.click(
        canvas.getByRole('combobox', { name: /^Edge type/ }),
      );
      await userEvent.click(await body.findByRole('option', { name }));
    };
    await choose('Friend');
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).toHaveTextContent(
        `{"edgeType":"${FRIEND}"}`,
      ),
    );
    await choose('any type');
    await waitFor(() =>
      expect(canvas.getByTestId('parameters')).toHaveTextContent(/^\{\}$/),
    );
  },
};

/** Node number has no parameters, and says so. */
export const NoParameters: Story = {
  args: { kind: 'nodeNumber' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText('This function has no parameters.'),
    ).toBeVisible();
  },
};
