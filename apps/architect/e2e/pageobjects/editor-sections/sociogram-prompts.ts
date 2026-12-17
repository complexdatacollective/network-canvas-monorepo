import { expect } from '@playwright/test';

import { type StageEditor } from '../stage-editor.js';
import { addPrompt } from './prompts.js';
import { chooseOrCreateAttribute } from './variables.js';

// One sociogram prompt, as `@codaco/protocol-builder`'s `SociogramPromptFields`
// renders it inside the shared prompt row dialog ("Create prompt", submitted
// with "Add"). The layout is not a prompt setting: the stage's own "Layout"
// section chooses it once for every prompt (`chooseStageLayout`). Four
// sections:
// - "Configure prompt" holds the rich-text field "Prompt text" (`text`) and
//   one choice, "Task type" (`task`), between "Position nodes" (the default),
//   "Nominate nodes" and "Connect nodes". The task is not saved: the prompt's
//   `highlight` or `edges.create` says which it is. "Nominate nodes" and
//   "Connect nodes" also show the switch "Allow nodes to be repositioned"
//   (`allowPositioning`), which is on by default and saved only when it is
//   off. This page object leaves it on.
// - "Nomination configuration", shown only for "Nominate nodes", holds the
//   field "Node types" (`highlight`): one row for each node type the stage
//   shows, in the stage's order, each with a switch "Nominate nodes of type
//   <name>". A row that is switched on shows a required Boolean attribute
//   picker (`highlight.<type id>`), whose create row makes a `boolean`
//   attribute of that type. On a stage with one type, the switch starts on.
// - "Sort unplaced nodes" is a switchable section, closed unless the prompt
//   has sort rules. This page object leaves it closed.
// - "Edges" holds the tick list "Edges to display" (`edges.display`) and, for
//   "Connect nodes", the edge-type radiogroup "Edge type to create"
//   (`edges.create`). Every edge type is shown, but only those whose allowed
//   connections permit a pair of the stage's node types can be chosen; the
//   others are faded radios marked `aria-disabled`. The type chosen to create is
//   ticked and locked in "Edges to display", so a displayed-edges list that
//   names it is already satisfied — hence the guarded check rather than a
//   blind one.
export type SociogramPromptSpec = {
  text: string;
  /** Left out, the prompt keeps the default task: positioning nodes. */
  task?:
    | {
        kind: 'connect';
        edgeName: string;
        createNewEdgeType?: boolean;
        /**
         * When given, the edge types "Edge type to create" must let the
         * researcher choose, and no other.
         */
        offeredEdgeNames?: readonly string[];
        /**
         * When given, edge types that "Edge type to create" must show but not
         * let the researcher choose.
         */
        unavailableEdgeNames?: readonly string[];
      }
    | {
        kind: 'highlight';
        /**
         * The Boolean attribute that records the nomination for each node
         * type the stage shows, in the stage's order of types. `undefined`
         * leaves that type switched off, which only a stage with several
         * types allows.
         */
        variableNames: readonly (string | undefined)[];
      };
  displayEdges?: string[];
};

export async function addSociogramPrompt(
  editor: StageEditor,
  spec: SociogramPromptSpec,
): Promise<void> {
  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichTextMarkdown('Prompt text', spec.text);

    const task = spec.task;
    if (task) {
      const taskType = editor
        .field('task')
        .getByRole('listbox', { name: 'Task type', exact: true });
      if (task.kind === 'connect') {
        if (task.createNewEdgeType) {
          // The prompt dialog's "Edge type to create" control is
          // `EntityTypePickerField`, which chooses among the edge types the
          // codebook already has and offers no way to add one — the "Create a
          // new edge type" button belongs to the stage's own subject section,
          // and a sociogram's subject is a node. An edge type this prompt is
          // to draw has to exist before the prompt is written.
          throw new Error(
            `Cannot create the edge type "${task.edgeName}" from a sociogram prompt: the prompt's connection-type picker only chooses existing types. Create it first (a stage whose subject is an edge, or the codebook screen).`,
          );
        }
        await taskType.getByRole('option', { name: /^Connect nodes/ }).click();
        const created = editor.field('edges.create');
        if (task.offeredEdgeNames) {
          for (const name of task.offeredEdgeNames) {
            await expect(
              created.getByRole('radio', { name, exact: true }),
            ).toHaveCount(1);
          }
          // `disabled: false` leaves out radios marked `aria-disabled`.
          await expect(
            created.getByRole('radio', { disabled: false }),
          ).toHaveCount(task.offeredEdgeNames.length);
        }
        for (const name of task.unavailableEdgeNames ?? []) {
          await expect(
            created.getByRole('radio', { name, exact: true }),
          ).toHaveAttribute('aria-disabled', 'true');
        }
        await created
          .getByRole('radio', { name: task.edgeName, exact: true })
          // The chip's own label: the radio inside it is `sr-only`, which is
          // not something a researcher can click.
          .locator('xpath=ancestor::label[1]')
          .click();
      } else {
        await taskType.getByRole('option', { name: /^Nominate nodes/ }).click();
        const rows = editor.field('highlight').getByRole('listitem');
        await expect(rows).toHaveCount(task.variableNames.length);
        for (const [index, variableName] of task.variableNames.entries()) {
          const row = rows.nth(index);
          const nominate = row.getByRole('switch');
          if ((await nominate.isChecked()) !== (variableName !== undefined)) {
            await nominate.click();
          }
          if (variableName === undefined) continue;
          // Boolean, so this create row writes the attribute too.
          await chooseOrCreateAttribute(
            row.locator('[data-field-name^="highlight."]'),
            variableName,
          );
        }
      }
    }

    if (spec.displayEdges) {
      for (const edgeName of spec.displayEdges) {
        const checkbox = editor
          .field('edges.display')
          .getByRole('checkbox', { name: edgeName, exact: true });
        if (!(await checkbox.isChecked())) {
          await checkbox.check();
        }
      }
    }
  });
}

/**
 * Chooses the layout a sociogram or network composer stage stores positions
 * in, from the stage's `layout` field, creating it when the codebook has no
 * layout of that name. A layout is finished by its name, so the picker's create
 * row writes it with the stage's draft and no editor opens.
 */
export async function chooseStageLayout(
  editor: StageEditor,
  layoutName: string,
): Promise<void> {
  await chooseOrCreateAttribute(editor.field('layout'), layoutName);
}
