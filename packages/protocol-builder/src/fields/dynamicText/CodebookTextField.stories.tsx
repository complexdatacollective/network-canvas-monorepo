import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import {
  dynamicValueNameFor,
  type LocalizedString,
} from '@codaco/protocol-validation';

import {
  CodebookDefinitionStoryHost,
  PERSON,
} from '../../codebook/codebookDefinitionStoryHost.tsx';
import { testId } from '../../testing/testId.ts';
import { CodebookTextField } from './CodebookTextField.tsx';
import type { TextDefinitions } from './editorEnvironment.ts';

const EDITED = testId('story/dynamic-attribute/edited');
const SHOWS_EDITED = testId('story/dynamic-attribute/shows-edited');
const UNRELATED = testId('story/dynamic-attribute/unrelated');

type EntityDefinition = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const recordOf = (value: unknown): Readonly<Record<string, unknown>> =>
  isRecord(value) ? value : {};

/** The text of a stored dynamic attribute, in each language. */
const textOf = (value: unknown): LocalizedString =>
  Object.fromEntries(
    Object.entries(recordOf(value)).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );

/**
 * The value of the Person node type's dynamic attribute “Edited”, edited as
 * the dynamic attribute dialog edits it. The type has two other dynamic
 * attributes: “Shows edited”, whose value shows “Edited”, and “Unrelated”.
 */
function EditedValue({ text }: Readonly<{ text: LocalizedString }>) {
  const [entityDefinition, setEntityDefinition] = useState<EntityDefinition>(
    () => ({
      name: 'person',
      label: 'default',
      dynamicAttributes: {
        [EDITED]: { name: 'Edited', text },
        [SHOWS_EDITED]: {
          name: 'Shows edited',
          text: {
            'en-US': `{${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: EDITED })}}`,
          },
        },
        [UNRELATED]: { name: 'Unrelated', text: { 'en-US': 'Hello' } },
      },
    }),
  );
  const dynamicAttributes = recordOf(entityDefinition.dynamicAttributes);
  const edited = recordOf(dynamicAttributes[EDITED]);
  return (
    <div className="max-w-xl">
      <span id="value-label" className="mb-2 block font-semibold">
        Value
      </span>
      <CodebookTextField
        id="value"
        name="value"
        ariaLabelledBy="value-label"
        subject={{ entity: 'node', type: PERSON }}
        definitionKey={EDITED}
        entityDefinition={entityDefinition}
        codebook={undefined}
        text={textOf(edited.text)}
        onTextChange={(next) =>
          setEntityDefinition((definition) => ({
            ...definition,
            dynamicAttributes: {
              ...recordOf(definition.dynamicAttributes),
              [EDITED]: { name: 'Edited', text: next },
            },
          }))
        }
        onDefinitionsChange={(
          update: (definitions: TextDefinitions) => TextDefinitions,
        ) =>
          setEntityDefinition((definition) => ({
            ...definition,
            ...update({
              conditions: recordOf(definition.conditions),
              functions: recordOf(definition.functions),
            }),
          }))
        }
      />
      <output data-testid="stored" className="mt-4 block font-mono text-xs">
        {JSON.stringify(edited.text)}
      </output>
    </div>
  );
}

function CodebookTextFieldStory({ text }: Readonly<{ text: LocalizedString }>) {
  return (
    <CodebookDefinitionStoryHost>
      <EditedValue text={text} />
    </CodebookDefinitionStoryHost>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Codebook text field',
  component: CodebookTextFieldStory,
  parameters: {
    docs: {
      description: {
        component:
          'A single line of text that belongs to the codebook: a node type’s label or the value of a dynamic attribute. It can show the attributes of its own entity, inline logic about them, and the dynamic attributes that do not show it. A dynamic attribute cannot be created from it, and text that shows itself is reported.',
      },
    },
  },
  args: { text: { 'en-US': 'Pal' } },
  tags: ['autodocs'],
} satisfies Meta<typeof CodebookTextFieldStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The Attribute menu offers “Unrelated”, but neither the dynamic attribute
 * being edited nor “Shows edited”, which would show it; and it has no
 * “Create dynamic attribute”. Typing changes the value.
 */
export const OfferedValues: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Value' });
    await userEvent.click(editor);
    await userEvent.click(canvas.getByRole('button', { name: 'Attribute' }));
    const menu = within(
      await body.findByRole('dialog', { name: 'Insert an attribute' }),
    );
    const unrelated = await menu.findByRole('option', { name: /^Unrelated/ });
    // The popup starts its opening transition at opacity 0, and a busy runner
    // can read it before the first frame of that transition.
    await waitFor(() => expect(unrelated).toBeVisible());
    await expect(
      menu.queryByRole('option', { name: /^Shows edited/ }),
    ).not.toBeInTheDocument();
    await expect(
      menu.queryByRole('option', { name: /^Edited/ }),
    ).not.toBeInTheDocument();
    await expect(
      menu.queryByText('Create dynamic attribute'),
    ).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(editor);
    await userEvent.keyboard('!');
    await waitFor(() =>
      expect(canvas.getByTestId('stored')).toHaveTextContent('!'),
    );
  },
};

/** Text that shows the dynamic attribute itself, through another. */
export const ShowsItself: Story = {
  args: {
    text: {
      'en-US': `{${dynamicValueNameFor({ kind: 'dynamicAttribute', role: 'node', id: SHOWS_EDITED })}}`,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText(
        'A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
      ),
    ).toBeVisible();
  },
};
