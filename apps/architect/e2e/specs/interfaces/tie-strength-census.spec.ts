import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { protocolWithNodeType } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readProtocolJson, readStageJson } from '../../helpers/read-store.js';
import { promptNodeTypes } from '../../pageobjects/editor-sections/dyad-census-prompts.js';
import { addPrompt } from '../../pageobjects/editor-sections/prompts.js';
import {
  authorOptions,
  createAttribute,
} from '../../pageobjects/editor-sections/variables.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

// `text` and `negativeLabel` are schema `LocalizedString`s, keyed by language.
type TieStrengthPrompt = {
  id: string;
  text: Record<string, unknown>;
  nodeTypes: unknown[];
  createEdge: string;
  edgeVariable: string;
  negativeLabel: Record<string, unknown>;
};

// Narrow one element of the saved `prompts` array with a real runtime guard
// (mirroring `toStage` in timeline.spec.ts) rather than an `as` cast: the
// schema (`tieStrengthCensusPromptSchema`, a `z.strictObject`) rejects any
// extra key, and the row dialog assembles what it commits from whatever is
// mounted inside it (`documentFromSubmission`, then the prompts section's own
// `withoutAbsentValues` normalise). Asserting this exact key set is a real
// check that nothing the dialog rendered — the attribute editor's draft, an
// untouched optional group — rode into the committed row, not just that the
// stage saved successfully.
function toTieStrengthPrompt(value: unknown): TieStrengthPrompt {
  if (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'text' in value &&
    isRecord(value.text) &&
    'nodeTypes' in value &&
    Array.isArray(value.nodeTypes) &&
    'createEdge' in value &&
    typeof value.createEdge === 'string' &&
    'edgeVariable' in value &&
    typeof value.edgeVariable === 'string' &&
    'negativeLabel' in value &&
    isRecord(value.negativeLabel) &&
    Object.keys(value).length === 6
  ) {
    return {
      id: value.id,
      text: value.text,
      nodeTypes: value.nodeTypes,
      createEdge: value.createEdge,
      edgeVariable: value.edgeVariable,
      negativeLabel: value.negativeLabel,
    };
  }
  throw new Error(
    `saved TieStrengthCensus prompt has an unexpected shape: ${JSON.stringify(value)}`,
  );
}

test('creates a valid TieStrengthCensus stage from scratch', async ({
  architectPage,
  seed,
}) => {
  // As on a Dyad Census, each prompt chooses its node types from the
  // codebook, so the codebook needs one first.
  const seeded = protocolWithNodeType('person');
  await seed(seeded);
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('TieStrengthCensus');
  await editor.setStageName('How Strong Is This Tie?');

  // TieStrengthCensusPromptsSection.tsx is the heaviest prompt editor in the
  // census family. Its row dialog contains these groups:
  //
  // - "Participant prompt": the family's shared `PromptTextField`
  //   (`label: 'Prompt text'`).
  // - "Node types", as on a Dyad Census prompt. The codebook has one node
  //   type, so the first prompt starts with it.
  // - "Edge creation": the same `EdgeTypeSection` the two dyad censuses
  //   use, whose picker offers "Create new edge type", so the connection type
  //   is invented through the codebook entity editor ("Edge type name",
  //   committed by "Save entity").
  // - "Response attribute": an ordinal attribute OF that connection type. `ScaleField`
  //   renders nothing at all until `createEdge` holds a real type id
  //   (`edgeSubjectOf` answers `undefined` for anything that is not a
  //   non-empty string), so waiting for that section is a genuine check that
  //   the created edge-type id — not a pending Promise, not an object — became
  //   the form value before the attribute is created against it. The
  //   attribute itself comes from the picker's own create row, which escalates
  //   to the codebook attribute editor — titled "Create a new attribute" and
  //   opened with `allowedVariableTypes: ['ordinal']`, so its "Attribute type"
  //   select is already on Ordinal and is never touched here.
  // - "Decline response": a RichText "Decline option".
  //
  // Nothing mirrors the attribute's values onto the prompt any more, so there
  // is no draft-only key to strip; `toTieStrengthPrompt` below asserts the
  // committed row is exactly the six keys the schema names.
  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'How close are you?');
    await expect(
      promptNodeTypes(architectPage.getByRole('dialog')).getByRole('checkbox', {
        name: 'person',
        exact: true,
      }),
    ).toBeChecked();

    // Both codebook editors open as dialogs over the prompt dialog, and each
    // holds itself open until its write lands, renaming its submit while the
    // request is in flight — so the DIALOG going is the signal, not the
    // button, and everything typed into one is scoped to it.
    const edgeTypeEditor = architectPage.getByRole('dialog', {
      name: 'Create new edge type',
      exact: true,
    });
    await architectPage
      .getByRole('button', {
        name: 'Create new edge type',
        exact: true,
      })
      .click();
    await edgeTypeEditor
      .getByRole('textbox', { name: 'Edge type name', exact: true })
      .fill('close');
    await edgeTypeEditor
      .getByRole('button', { name: 'Save entity', exact: true })
      .click();
    await edgeTypeEditor.waitFor({ state: 'hidden' });

    await expect(editor.section('Response attribute')).toBeVisible();

    // The scale attribute is invented from the picker's own create row, which
    // escalates to the codebook's editor because a scale IS its list of
    // values. The edge type above still has a create button of its own — an
    // edge type is not an attribute — so only the attribute half changed.
    await createAttribute(editor.field('edgeVariable'), 'strength', {
      title: 'Create a new attribute',
      author: authorOptions([
        { label: 'Low', value: 'low' },
        { label: 'High', value: 'high' },
      ]),
    });

    await editor.fillRichText('Decline option', 'We are not close');
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  if (stage.type !== 'TieStrengthCensus') {
    throw new Error(`expected TieStrengthCensus stage, got ${stage.type}`);
  }

  const { prompts } = stage;
  if (!Array.isArray(prompts) || prompts.length !== 1) {
    throw new Error('expected exactly one saved TieStrengthCensus prompt');
  }
  const prompt = toTieStrengthPrompt(prompts[0]);
  // Authored in the seeded protocol's only language, `en`.
  expect(prompt.text).toEqual({ en: 'How close are you?' });
  expect(prompt.negativeLabel).toEqual({ en: 'We are not close' });
  expect(prompt.nodeTypes).toEqual([typeIdNamed(seeded, 'node', 'person')]);

  const protocol = await readProtocolJson(architectPage);
  expect(protocol.codebook.edge?.[prompt.createEdge]?.name).toBe('close');
  expect(Object.keys(protocol.codebook.edge ?? {})).not.toContain(
    '[object Promise]',
  );

  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'tie-strength-census-stage.json',
  );
});
