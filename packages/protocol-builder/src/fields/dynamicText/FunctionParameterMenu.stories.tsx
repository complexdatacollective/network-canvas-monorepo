import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type DynamicValueRole,
  type DynamicValueSiteContext,
  FUNCTION_DEFINITIONS,
  type FunctionKind,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import type { FunctionParameterSource } from './editorEnvironment.ts';
import { FunctionParameterMenu } from './FunctionParameterMenu.tsx';
import type { SlotChoice } from './functionPill.ts';
import { useEditorEnvironment } from './useEditorEnvironment.ts';

const PERSON = testTypeId('person');
/** What the function is about. */
const SUBJECT: DynamicValueRole = 'node';
const PLACE = testTypeId('place');
const FRIEND = testTypeId('friend');
const ADVISES = testTypeId('advises');
const NODE_VARIABLES = {
  [testVariableId('first-name')]: { name: 'First name', type: 'text' },
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
    [PLACE]: nodeTypeFixture({ name: 'Place', variables: {} }),
  },
  edge: {
    [FRIEND]: { name: 'Friend', color: 'edge-color-seq-1' },
    [ADVISES]: {
      name: 'Asks for advice',
      color: 'edge-color-seq-3',
      directed: true,
    },
  },
};

/**
 * The menu of the parameter `parameterKey` of a use of `kind` about a
 * Person node, opened by a button as a slot or a field opens it. What was
 * chosen, and whether the menu was dismissed, is shown below the button.
 */
function MenuHarness({
  kind,
  parameterKey,
}: Readonly<{ kind: FunctionKind; parameterKey: string }>) {
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <div className="p-8">
        <Menu kind={kind} parameterKey={parameterKey} />
      </div>
    </ProtocolLocalizationProvider>
  );
}

function Menu({
  kind,
  parameterKey,
}: Readonly<{ kind: FunctionKind; parameterKey: string }>) {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>([SUBJECT]),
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
  const parameter = FUNCTION_DEFINITIONS[kind].parameters.find(
    (each) => each.key === parameterKey,
  );
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [events, setEvents] = useState<readonly (SlotChoice | 'dismissed')[]>(
    [],
  );
  if (parameter === undefined) return null;
  return (
    <>
      <Button size="sm" onClick={(event) => setAnchor(event.currentTarget)}>
        Open the menu
      </Button>
      {anchor !== null && (
        <FunctionParameterMenu
          anchor={anchor}
          kind={kind}
          parameter={parameter}
          value={undefined}
          role={SUBJECT}
          source={source}
          onChoose={(choice) => {
            setAnchor(null);
            setEvents((current) => [...current, choice]);
          }}
          onDismiss={() => {
            setAnchor(null);
            setEvents((current) => [...current, 'dismissed']);
          }}
        />
      )}
      <output data-testid="events" className="mt-4 block font-mono text-xs">
        {JSON.stringify(events)}
      </output>
    </>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Function parameter menu',
  component: MenuHarness,
  parameters: {
    docs: {
      description: {
        component:
          'The list of values for one parameter of a function, opened from a slot of the function’s pill or from the parameter’s field. It lists only the values of the type that the parameter accepts, and the functions that give one; a function chosen from it is nested in the parameter.',
      },
    },
  },
  args: { kind: 'initials', parameterKey: 'from' },
  tags: ['autodocs'],
} satisfies Meta<typeof MenuHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The attribute that Initials reads: only text attributes are listed, and
 * the one chosen is given to the parameter.
 */
export const ChooseAnAttribute: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open the menu' }),
    );
    const menu = within(
      await body.findByRole('listbox', { name: 'Choose a value' }),
    );
    // The list fades in as it opens, and until it has, an option drawn at no
    // opacity is not visible: asked again until it is.
    await waitFor(async () => {
      await expect(
        menu.getByRole('option', { name: /^First name/ }),
      ).toBeVisible();
    });
    await expect(
      menu.queryByRole('option', { name: /^Age/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(menu.getByRole('option', { name: /^Name/ }));
    await waitFor(() =>
      expect(canvas.getByTestId('events')).toHaveTextContent('"kind":"value"'),
    );
  },
};

/**
 * The node type that Number of nodes counts, chosen from the node types, each
 * drawn as a node of its type and not as an attribute.
 */
export const ChooseANodeType: Story = {
  args: { kind: 'numberOfNodes', parameterKey: 'nodeType' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open the menu' }),
    );
    const menu = within(
      await body.findByRole('listbox', { name: 'Choose a value' }),
    );
    const place = menu.getByRole('option', { name: 'Place' });
    await expect(place.querySelector('[data-node-type]')).not.toBeNull();
    await expect(place.querySelector('.variable-pill')).toBeNull();
    await userEvent.click(place);
    await waitFor(() =>
      expect(canvas.getByTestId('events')).toHaveTextContent(
        `{"kind":"entityType","type":"${PLACE}"}`,
      ),
    );
  },
};

/**
 * The edge type that Number of edges counts. “any type” is first, and is marked
 * as chosen while no type is; then the edge types, each drawn in its colour,
 * with an arrow where it is directed.
 */
export const ChooseAnEdgeType: Story = {
  args: { kind: 'numberOfEdges', parameterKey: 'edgeType' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open the menu' }),
    );
    const menu = within(
      await body.findByRole('listbox', { name: 'Choose a value' }),
    );
    await expect(
      menu.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['any type', 'Asks for advice', 'Friend']);
    await expect(
      menu.getByRole('option', { name: 'any type' }),
    ).toHaveAttribute('aria-selected', 'true');
    const friend = menu.getByRole('option', { name: 'Friend' });
    await expect(friend.querySelector('[data-edge-type]')).not.toBeNull();
    await userEvent.click(friend);
    await waitFor(() =>
      expect(canvas.getByTestId('events')).toHaveTextContent(
        `{"kind":"entityType","type":"${FRIEND}"}`,
      ),
    );
  },
};

/**
 * How many letters First letters keeps: a number that is typed is under the
 * same heading as in the list for the value of a dynamic attribute.
 */
export const EnterAValue: Story = {
  args: { kind: 'firstLetters', parameterKey: 'count' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open the menu' }),
    );
    const menu = within(
      await body.findByRole('listbox', { name: 'Choose a value' }),
    );
    const entered = menu.getByRole('group', { name: 'Value that you enter' });
    await expect(
      within(entered).getByRole('option', { name: 'Number' }),
    ).toBeInTheDocument();
  },
};

/**
 * What Find attribute looks for is always typed, so there is nothing to
 * search: a short menu of the two ways to type it, and no attributes.
 */
export const ChooseHowToTypeIt: Story = {
  args: { kind: 'findAttribute', parameterKey: 'search' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open the menu' }),
    );
    const menu = within(
      await body.findByRole('menu', { name: 'Choose a value' }),
    );
    await expect(
      menu.getAllByRole('menuitemradio').map((item) => item.textContent),
    ).toEqual(['Text', 'Regular expression']);
    await userEvent.click(
      menu.getByRole('menuitemradio', { name: 'Regular expression' }),
    );
    await waitFor(() =>
      expect(canvas.getByTestId('events')).toHaveTextContent(
        /^\[\{"kind":"literal","literal":"pattern"\}\]$/,
      ),
    );
  },
};

/** Escape closes the menu and chooses nothing. */
export const Dismissed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Open the menu' }),
    );
    await body.findByRole('listbox', { name: 'Choose a value' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(canvas.getByTestId('events')).toHaveTextContent('["dismissed"]'),
    );
  },
};
