import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '@codaco/fresco-ui/Button';
import type { RichTextInlineValueHandle } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  Codebook,
  DynamicValueRole,
  DynamicValueSiteContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { ProtocolLocalizationProvider } from '../../localization/ProtocolLocalization.tsx';
import {
  DynamicTextEnvironmentContext,
  type EditorOwner,
  EditorOwnerContext,
  type TextDefinitions,
} from './editorEnvironment.ts';
import { functionsOf } from './functionCatalog.ts';
import {
  functionIdOf,
  functionPillDataOf,
  functionValueName,
  pillDataFor,
  pillUses,
} from './functionDraft.ts';
import { FunctionPopover } from './FunctionPopover.tsx';
import { pillLeaving } from './functionProblems.ts';
import { useEditorEnvironment } from './useEditorEnvironment.ts';

const PERSON = testTypeId('person');
const FIND = testId('function/find');
const TODAY = testId('function/today');
const NODE_VARIABLES = {
  [testVariableId('first-name')]: { name: 'First name', type: 'text' },
  [testVariableId('name')]: { name: 'Name', type: 'text' },
  [testVariableId('age')]: { name: 'Age', type: 'number' },
} as const;
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({ name: 'Person', variables: NODE_VARIABLES }),
  },
};

/**
 * The environment of a text about a Person node, owned by a stage, with the
 * function's pill as the text's document carries it: its data, which the
 * popover changes, and which is written to the owner once it is valid (as
 * the text's editor does).
 */
function Environment({
  definitions,
  writeDefinitions,
  valueName,
}: Readonly<{
  definitions: TextDefinitions;
  writeDefinitions: EditorOwner['writeDefinitions'];
  valueName: string;
}>) {
  const context: DynamicValueSiteContext = {
    roles: new Set<DynamicValueRole>(['node']),
    entityTypeOf: () => PERSON,
    variablesFor: () => NODE_VARIABLES,
    functions: functionsOf(definitions.functions),
  };
  const { environment } = useEditorEnvironment({
    site: {
      context,
      conditions: {
        values: definitions.conditions,
        codebook: CODEBOOK,
        subject: { entity: 'node', type: PERSON },
        allowEgoRules: false,
      },
    },
    locale: 'en',
    readOnly: false,
  });
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState(false);
  const rootId = functionIdOf(valueName);
  const stored = functionsOf(definitions.functions);
  const [data, setData] = useState<unknown>(() =>
    rootId === undefined ? undefined : pillDataFor(rootId, stored),
  );
  const write = (next: unknown) => {
    setData(next);
    const pill = functionPillDataOf(next);
    const uses =
      rootId === undefined || pill === undefined
        ? undefined
        : pillUses(rootId, pill);
    if (uses === undefined) return;
    writeDefinitions?.((current) => ({
      ...current,
      functions: { ...current.functions, ...uses },
    }));
  };
  const handle: RichTextInlineValueHandle = {
    data: () => data,
    subscribe: () => () => undefined,
    update: write,
    closeHistory: () => undefined,
    // Parameters left incomplete go back to the owner's.
    leave: () => {
      const pill = functionPillDataOf(data);
      if (rootId === undefined || pill === undefined) return;
      const leaving = pillLeaving(rootId, pill, stored);
      if (leaving.outcome === 'revert') setData(leaving.data);
    },
  };
  return (
    <DynamicTextEnvironmentContext value={environment}>
      <Button ref={setAnchor} onClick={() => setOpen(true)}>
        {environment.naming.pillFor(valueName).name}
      </Button>
      <FunctionPopover
        anchor={anchor}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) handle.leave();
        }}
        valueName={valueName}
        onRemove={() => setRemoved(true)}
        handle={handle}
      />
      <output data-testid="removed">{removed ? 'removed' : 'kept'}</output>
    </DynamicTextEnvironmentContext>
  );
}

function PopoverHarness({ valueName }: Readonly<{ valueName: string }>) {
  const [definitions, setDefinitions] = useState<TextDefinitions>({
    conditions: {},
    functions: {
      [FIND]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'name' },
      },
      [TODAY]: { function: 'today' },
    },
  });
  const owner: EditorOwner = {
    owner: { kind: 'stage' },
    definitions,
    writeDefinitions: (update) => setDefinitions(update),
  };
  return (
    <ProtocolLocalizationProvider
      localization={{ defaultLocale: 'en', locales: ['en'] }}
    >
      <EditorOwnerContext value={owner}>
        <div className="p-8">
          <Environment
            definitions={definitions}
            writeDefinitions={owner.writeDefinitions}
            valueName={valueName}
          />
          <output data-testid="functions">
            {JSON.stringify(definitions.functions)}
          </output>
        </div>
      </EditorOwnerContext>
    </ProtocolLocalizationProvider>
  );
}

const meta = {
  title: 'Protocol Builder/Fields/Dynamic text/Function popover',
  component: PopoverHarness,
  parameters: {
    docs: {
      description: {
        component:
          'What the pill of a function opens in text: the function’s name, what it does, and its parameters, which change the pill as they are chosen, and so are undone with the text. The editor writes them to the stage once they are valid. Find attribute lists the attributes that it would find now. Today’s date has no parameters. “Remove from this wording” takes the pill out of the text.',
      },
    },
  },
  args: { valueName: functionValueName(FIND) },
  tags: ['autodocs'],
} satisfies Meta<typeof PopoverHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Find attribute: its text, the attributes it would find, and a change. */
export const FindAttribute: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Find attribute (name)' }),
    );
    const popover = within(
      await body.findByRole('dialog', { name: 'Find attribute' }),
    );
    // Above what scrolls in the popover, so that it stays in sight.
    await expect(
      popover
        .getByRole('heading', { name: 'Find attribute' })
        .closest('[data-pill-popover-heading]'),
    ).not.toBeNull();
    const search = popover.getByRole('textbox', { name: /Text to look for/ });
    await expect(search).toHaveValue('name');
    // The attribute named exactly "name" first, then the others; read once
    // the popover has finished opening.
    await waitFor(() =>
      expect(
        popover.getByText(
          'Attributes that the Find attribute function currently finds for Person nodes',
        ),
      ).toBeVisible(),
    );
    const found = popover
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    await expect(found).toEqual(['Name', 'First name']);

    await userEvent.clear(search);
    await expect(
      popover.getByText('Enter the text to look for.'),
    ).toBeVisible();
    // A missing parameter is not written to the stage.
    await expect(canvas.getByTestId('functions')).toHaveTextContent(
      '"search":{"text":"name"}',
    );
    await userEvent.type(search, 'first');
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"text":"first"}',
      ),
    );

    // The list of values starts where the label above it starts.
    const values = popover.getByRole('combobox', { name: /^Text to look for/ });
    await expect(values.getBoundingClientRect().left).toBeCloseTo(
      popover
        .getByText('Text to look for', { exact: true })
        .getBoundingClientRect().left,
      0,
    );
    // Choosing from it leaves the popover open.
    await userEvent.click(values);
    await userEvent.click(
      within(
        await body.findByRole('listbox', { name: 'Text to look for' }),
      ).getByRole('option', { name: /^Regular expression/ }),
    );
    await waitFor(() =>
      expect(canvas.getByTestId('functions')).toHaveTextContent(
        '"search":{"pattern":"first"}',
      ),
    );

    await userEvent.click(
      popover.getByRole('button', { name: 'Remove from this wording' }),
    );
    await expect(canvas.getByTestId('removed')).toHaveTextContent('removed');
  },
};

/**
 * A refused edit is not kept: closed and opened again, the popover shows
 * the parameters that the function has.
 */
export const ReopenedAfterRefusedEdit: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const pill = await canvas.findByRole('button', {
      name: 'Find attribute (name)',
    });
    await userEvent.click(pill);
    const opened = await body.findByRole('dialog', { name: 'Find attribute' });
    const search = within(opened).getByRole('textbox', {
      name: /Text to look for/,
    });
    await userEvent.clear(search);
    await expect(search).toHaveValue('');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(opened).not.toBeInTheDocument());

    await userEvent.click(pill);
    const reopened = within(
      await body.findByRole('dialog', { name: 'Find attribute' }),
    );
    await expect(
      reopened.getByRole('textbox', { name: /Text to look for/ }),
    ).toHaveValue('name');
    await expect(
      reopened.queryByText('Enter the text to look for.'),
    ).not.toBeInTheDocument();
  },
};

/** Today's date: what it shows, and no parameters. */
export const TodaysDate: Story = {
  args: { valueName: functionValueName(TODAY) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Today’s date' }),
    );
    const popover = within(
      await body.findByRole('dialog', { name: 'Today’s date' }),
    );
    // Once the popover has finished opening.
    await waitFor(() =>
      expect(
        popover.getByText(/^The date on which the interview takes place/),
      ).toBeVisible(),
    );
    await expect(
      popover.getByText('This function has no parameters.'),
    ).toBeInTheDocument();
    await expect(popover.queryByRole('textbox')).toBeNull();
  },
};
