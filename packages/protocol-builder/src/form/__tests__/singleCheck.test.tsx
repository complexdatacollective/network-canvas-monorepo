import {
  act,
  configure,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useLayoutEffect, useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import type {
  Command,
  SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import {
  narrativePedigreeHolding,
  receiveSection,
  SOURCE_STAGE_SECTION,
  sourcePedigreeDocument,
} from '../../editors/narrative-pedigree/__tests__/narrativePedigreeFixtures.tsx';
import SkipLogicSection from '../../sections/skip-logic/SkipLogicSection.tsx';
import type {
  StageCheck,
  StageCheckSnapshot,
  StageEditorActionContext,
  StageElsewhereStore,
  StageProblemsStore,
  StageSectionsStore,
} from '../../stage-editor-contract.ts';
import {
  type StagedCodebookStore,
  useStagedCodebookStore,
} from '../../state/stagedCodebook.ts';
import { readMessage } from '../../testing/i18n.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type RenderStageEditorOptions,
  type StageEditorHarness,
} from '../../testing/renderStageEditor.tsx';
import { testId } from '../../testing/testId.ts';
import {
  type OwnCommandsResult,
  useStageEditorForm,
} from '../stageEditorContext.ts';

/**
 * The editor's one check of the draft, as the researcher meets it: the same
 * result lists the problems, refuses the save and refuses Preview, and a draft
 * mutated to valid is accepted by all three.
 *
 * Read through a host's action slot, as Architect reads it: what Preview
 * would say (`previewState`, the reasons Architect's toolbar tells apart) and
 * the problems the draft causes outside the stage, which no section answers
 * for.
 */

const SAVE = 'Save stage';

const INFORMATION = loadFixtureStage('information-1');
const INFORMATION_SECTION = sectionId({
  kind: 'stage',
  stageId: INFORMATION.id,
});
const MISSING_FILE =
  /This document shows a file that is not one of the protocol's resources/;

const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const FAMILY_MEMBER_SECTION = sectionId({
  kind: 'codebookNode',
  typeId: FAMILY_MEMBER,
});
const GENDER_IDENTITY = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'genderIdentity',
);
const CATEGORICAL_BIN = loadFixtureStage('categorical-bin-1');

/**
 * What a host's Preview would say about a snapshot of the check, as
 * Architect's toolbar tells the reasons apart: a refusal is `listed` only when
 * the list of problems has a row to read (a field error shown, a section's or
 * the stage's problem, or a problem the draft causes elsewhere), and
 * `unlisted` otherwise, whatever the check's `reporting` says: a field left
 * empty refuses the draft and is not listed until a save or a preview is
 * refused.
 */
const previewState = ({ result }: StageCheckSnapshot, rows: number): string => {
  if (result === undefined) return 'checking';
  if (result.status === 'unchecked') return 'unchecked';
  if (!result.accepted) return rows > 0 ? 'listed' : 'unlisted';
  return result.previewable ? 'enabled' : 'standing';
};

type Held = Readonly<{
  check: StageCheck;
  apply: (commands: readonly Command[]) => OwnCommandsResult;
  staged: StagedCodebookStore | undefined;
}>;

/** The host's chrome: a save control, the Preview state and the rows elsewhere. */
function HostChrome({
  formId,
  check,
  elsewhere,
  sections,
  problems,
  onReady,
}: Readonly<{
  formId: string;
  check: StageCheck;
  elsewhere: StageElsewhereStore;
  sections: StageSectionsStore;
  problems: StageProblemsStore;
  onReady: (held: Held) => void;
}>) {
  const { applyOwnCommands } = useStageEditorForm();
  const staged = useStagedCodebookStore();
  useLayoutEffect(() => {
    onReady({ check, apply: applyOwnCommands, staged });
  });
  const snapshot = useSyncExternalStore(
    check.subscribe,
    check.getSnapshot,
    check.getServerSnapshot,
  );
  const rows = useSyncExternalStore(
    elsewhere.subscribe,
    elsewhere.getSnapshot,
    elsewhere.getServerSnapshot,
  );
  const sectionList = useSyncExternalStore(
    sections.subscribe,
    sections.getSnapshot,
    sections.getServerSnapshot,
  );
  const stageProblems = useSyncExternalStore(
    problems.subscribe,
    problems.getSnapshot,
    problems.getServerSnapshot,
  );
  const fieldErrors = useFormStore((state) => state.errors.fieldErrors);
  const listedRows =
    Object.keys(fieldErrors).length +
    sectionList.reduce((count, section) => count + section.problems.length, 0) +
    stageProblems.length +
    rows.length;
  return (
    <>
      <button type="submit" form={formId}>
        {SAVE}
      </button>
      <output data-testid="preview">
        {previewState(snapshot, listedRows)}
      </output>
      <ul aria-label="Problems elsewhere">
        {rows.map((row) => (
          <li key={row.key}>
            {readMessage(row.placeName)}: {row.problem}
          </li>
        ))}
      </ul>
    </>
  );
}

const open = (options: RenderStageEditorOptions) => {
  let held: Held | undefined;
  const harness = renderStageEditor({
    ...options,
    submitLabel: SAVE,
    actions: ({
      formId,
      check,
      elsewhere,
      sections,
      problems,
    }: StageEditorActionContext) => (
      <HostChrome
        formId={formId}
        check={check}
        elsewhere={elsewhere}
        sections={sections}
        problems={problems}
        onReady={(ready) => {
          held = ready;
        }}
      />
    ),
  });
  const ready = (): Held => {
    if (held === undefined) throw new Error('the host chrome is not mounted');
    return held;
  };
  return {
    harness,
    check: () => ready().check,
    staged: () => {
      const { staged } = ready();
      if (staged === undefined) throw new Error('there is no staged codebook');
      return staged;
    },
    apply: (commands: readonly Command[]): OwnCommandsResult => {
      const { apply } = ready();
      let answered: OwnCommandsResult = { draft: {}, refused: true };
      act(() => {
        answered = apply(commands);
      });
      return answered;
    },
  };
};

const preview = () => screen.getByTestId('preview').textContent;

const previewBecomes = (state: string) =>
  waitFor(() => expect(preview()).toBe(state));

/** Every row the editor lists inside the stage: the outline's and the rest. */
const rowsInTheStage = (harness: StageEditorHarness): string =>
  [...harness.outline().map(({ state }) => state), ...harness.problems()].join(
    '\n',
  );

const rowsElsewhere = (): string[] =>
  within(screen.getByRole('list', { name: 'Problems elsewhere' }))
    .queryAllByRole('listitem')
    .map((row) => row.textContent ?? '');

/** The stored section as the host holds it now, and the revision it is at. */
const stored = (harness: StageEditorHarness, id: string) => {
  const { document, revision } = harness.host.store.read(id as never);
  return { document, sequence: revision.sequence };
};

const informationWith = (content: string) => ({
  stage: {
    id: INFORMATION.id,
    type: INFORMATION.type,
    fields: { ...INFORMATION.fields, content: { 'en-US': content } },
  },
  sections: <></>,
});

describe('a stage the protocol refuses', () => {
  it('is listed, refused for a save and for Preview, and accepted by all three once it is fixed', async () => {
    const { harness, apply } = open(
      informationWith('![A map](asset:missing-file)'),
    );
    await previewBecomes('listed');
    expect(rowsInTheStage(harness)).toMatch(MISSING_FILE);
    const before = stored(harness, INFORMATION_SECTION);

    expect(await harness.submit()).toBeNull();

    // Nothing was written, and the draft is still the researcher's.
    expect(stored(harness, INFORMATION_SECTION)).toEqual(before);
    expect(apply([]).draft.content).toEqual({
      'en-US': '![A map](asset:missing-file)',
    });

    apply([{ op: 'set', key: 'content', value: { 'en-US': 'Welcome.' } }]);
    await previewBecomes('enabled');
    expect(rowsInTheStage(harness)).not.toMatch(MISSING_FILE);
    const saved = await harness.submit();
    expect(saved?.stageDocument.content).toEqual({ 'en-US': 'Welcome.' });
  });

  it('is refused for an attribute the codebook does not have', async () => {
    const egoForm = loadFixtureStage('ego-form-1');
    const form = egoForm.fields.form as Readonly<{
      fields: readonly Readonly<Record<string, unknown>>[];
    }> &
      SectionDoc;
    const [first, ...rest] = form.fields;
    const fieldsNaming = (variable: unknown) => [
      { ...first, variable },
      ...rest,
    ];
    const { harness, apply } = open({
      stage: {
        id: egoForm.id,
        type: egoForm.type,
        fields: {
          ...egoForm.fields,
          form: { ...form, fields: fieldsNaming(testId('gone-attribute')) },
        },
      },
      sections: <></>,
    });
    await previewBecomes('listed');
    expect(rowsInTheStage(harness)).toMatch(
      /uses an attribute that is not in the codebook/,
    );
    const section = sectionId({ kind: 'stage', stageId: egoForm.id });
    const before = stored(harness, section);

    expect(await harness.submit()).toBeNull();
    expect(stored(harness, section)).toEqual(before);

    apply([
      {
        op: 'set',
        key: 'form',
        value: { ...form, fields: fieldsNaming(first?.variable) },
      },
    ]);
    await previewBecomes('enabled');
    expect(await harness.submit()).not.toBeNull();
  });

  it('is refused for a field rule only the editor has: a disease that marks nobody', async () => {
    const { harness } = open(narrativePedigreeHolding({}));
    await screen.findByText('Condition X');
    await previewBecomes('enabled');

    const { nominationPrompts: _prompts, ...recordingNothing } =
      sourcePedigreeDocument();
    receiveSection(harness, SOURCE_STAGE_SECTION, recordingNothing);

    // The row says so itself, and the stage the protocol already contains
    // lists it at once.
    expect(
      await screen.findByText('Nothing records this attribute'),
    ).toBeInTheDocument();
    await previewBecomes('listed');
    expect(await harness.submit()).toBeNull();
    await previewBecomes('listed');

    receiveSection(harness, SOURCE_STAGE_SECTION, sourcePedigreeDocument());
    await previewBecomes('enabled');
    expect(await harness.submit()).not.toBeNull();
  });
});

describe('a stage whose name is edited', () => {
  it('is saved, and can be previewed', async () => {
    const { harness } = open({
      stageId: fixtureStageId('information-1'),
      sections: <></>,
    });
    await previewBecomes('enabled');

    const name = await screen.findByRole('textbox', { name: 'Stage name' });
    await harness.user.clear(name);
    await harness.user.type(name, 'Welcome page');

    await previewBecomes('enabled');
    const saved = await harness.submit();
    expect(saved?.stageDocument.label).toEqual({ 'en-US': 'Welcome page' });
  });
});

describe('a problem the draft causes in another stage', () => {
  /** The fixture's Categorical Bin, sorting family members by their gender. */
  const binOverGender = (harness: StageEditorHarness) => {
    const binSection = sectionId({
      kind: 'stage',
      stageId: CATEGORICAL_BIN.id,
    });
    const prompts = CATEGORICAL_BIN.fields.prompts as readonly SectionDoc[];
    receiveSection(harness, binSection, {
      id: CATEGORICAL_BIN.id,
      type: CATEGORICAL_BIN.type,
      ...CATEGORICAL_BIN.fields,
      subject: { entity: 'node', types: [FAMILY_MEMBER] },
      prompts: prompts.map((prompt) => ({
        ...prompt,
        variable: GENDER_IDENTITY,
      })),
    });
  };

  /** Stages the family members' gender with `count` options, as the pedigree's options editor does. */
  const stageGenderOptions = (
    staged: StagedCodebookStore,
    count: number,
  ): void => {
    act(() => {
      staged.stage(FAMILY_MEMBER_SECTION, (document) => {
        const variables = document.variables as Record<string, SectionDoc>;
        const gender = variables[GENDER_IDENTITY] ?? {};
        const held = Array.isArray(gender.options) ? gender.options : [];
        const kept = held.slice(0, count);
        return {
          ...document,
          variables: {
            ...variables,
            [GENDER_IDENTITY]: {
              ...gender,
              options: [
                ...kept,
                ...Array.from(
                  { length: Math.max(0, count - kept.length) },
                  (_, index) => ({
                    id: testId(`gender-option-${index}`),
                    value: `extra${index}`,
                    label: { 'en-US': `Extra ${index}` },
                  }),
                ),
              ],
            },
          },
        };
      });
    });
  };

  it('is listed with the stage it is in, and refuses the save and Preview until it is undone', async () => {
    const { harness, staged } = open({
      stageId: fixtureStageId('family-pedigree-1'),
      sections: <></>,
    });
    binOverGender(harness);
    await previewBecomes('enabled');
    const pedigree = sectionId({
      kind: 'stage',
      stageId: fixtureStageId('family-pedigree-1'),
    });
    const before = {
      stage: stored(harness, pedigree),
      codebook: stored(harness, FAMILY_MEMBER_SECTION),
    };

    stageGenderOptions(staged(), 11);

    await waitFor(() =>
      expect(rowsElsewhere()).toEqual([
        expect.stringMatching(/^Stage \d+: Categorical Bin: /),
      ]),
    );
    expect(preview()).toBe('listed');
    expect(await harness.submit()).toBeNull();
    // The refusal above the fields says that the changes to this stage cause
    // the problem, then names the place at the start of its own line, as the
    // place is written to be read, and the problem after it.
    expect(
      await screen.findByText(
        'Your changes to this stage would cause the following problem in another part of the protocol, so the stage was not saved.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Stage \d+: Categorical Bin — Prompt 1 /),
    ).toBeInTheDocument();
    expect({
      stage: stored(harness, pedigree),
      codebook: stored(harness, FAMILY_MEMBER_SECTION),
    }).toEqual(before);

    stageGenderOptions(staged(), 10);

    await waitFor(() => expect(rowsElsewhere()).toEqual([]));
    await previewBecomes('enabled');
    expect(await harness.submit()).not.toBeNull();
  });

  /**
   * The sentence that introduces the problems is not one of them. Drawn as
   * the first item of the list, it read as a problem of its own.
   */
  it('is refused under a sentence that introduces it, in a list of problems only', async () => {
    const { harness, staged } = open({
      stageId: fixtureStageId('family-pedigree-1'),
      sections: <></>,
    });
    binOverGender(harness);
    await previewBecomes('enabled');

    stageGenderOptions(staged(), 11);
    await waitFor(() => expect(rowsElsewhere()).toHaveLength(1));
    expect(await harness.submit()).toBeNull();

    const lead = await screen.findByText(
      'Your changes to this stage would cause the following problem in another part of the protocol, so the stage was not saved.',
    );
    const refusal = lead.closest('[role="alert"]');
    if (!(refusal instanceof HTMLElement)) {
      throw new Error(
        'the introduction is not in the refusal above the fields',
      );
    }
    expect(lead.closest('li')).toBeNull();
    const list = within(refusal).getByRole('list');
    expect(lead.compareDocumentPosition(list)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      expect.stringMatching(/^Stage \d+: Categorical Bin — Prompt 1 /),
    ]);
  });
});

describe('a stored stage that was accepted', () => {
  it('lists a problem added later, and refuses Preview for it', async () => {
    const { harness, apply } = open({
      stageId: fixtureStageId('information-1'),
      sections: <></>,
    });
    await previewBecomes('enabled');

    // As a paste would: a structural write, with no keystroke after it. The
    // check is asked again for it without anything else changing.
    apply([
      {
        op: 'set',
        key: 'content',
        value: { 'en-US': '![A map](asset:missing-file)' },
      },
    ]);

    await previewBecomes('listed');
    expect(rowsInTheStage(harness)).toMatch(MISSING_FILE);
  });
});

describe('a stored stage with a required setting left empty', () => {
  it('is refused and not listed, so Preview does not send the researcher to an empty list', async () => {
    const { harness, check } = open({
      stageId: fixtureStageId('information-1'),
      sections: <SkipLogicSection />,
    });
    await previewBecomes('enabled');

    // Switched on, skip logic needs an action and rules, and has neither.
    await harness.user.click(
      screen.getByRole('switch', { name: 'Skip logic' }),
    );
    await screen.findByRole('radio', { name: 'Skip this stage' });

    await waitFor(() =>
      expect(check().getSnapshot().result?.accepted).toBe(false),
    );
    expect(check().getSnapshot().reporting).toBe(true);
    await previewBecomes('unlisted');

    // A refused Preview puts on screen what a refused save does: the empty
    // fields say so, and the list has rows to lead to them.
    await act(async () => {
      await check().settle({ reveal: true });
    });
    await previewBecomes('listed');
  });
});

describe('an editor rendered in StrictMode', () => {
  beforeEach(() => configure({ reactStrictMode: true }));
  afterEach(() => configure({ reactStrictMode: false }));

  it('checks the draft, and lists what it refuses', async () => {
    const { harness } = open(informationWith('![A map](asset:missing-file)'));
    await previewBecomes('listed');
    expect(rowsInTheStage(harness)).toMatch(MISSING_FILE);
  });
});

describe('a change the check has not run on yet', () => {
  it('is refused by a save made at once', async () => {
    const { harness, apply, check } = open({
      stageId: fixtureStageId('information-1'),
      sections: <></>,
    });
    await previewBecomes('enabled');
    const before = stored(harness, INFORMATION_SECTION);

    // As a paste would: a structural write, with no keystroke after it.
    apply([
      {
        op: 'set',
        key: 'content',
        value: { 'en-US': '![A map](asset:missing-file)' },
      },
    ]);
    // The last result is still the accepted one.
    expect(check().getSnapshot().result?.accepted).toBe(true);

    expect(await harness.submit()).toBeNull();
    expect(stored(harness, INFORMATION_SECTION)).toEqual(before);
  });

  it('is refused by Preview asked at once', async () => {
    const { apply, check } = open({
      stageId: fixtureStageId('information-1'),
      sections: <></>,
    });
    await previewBecomes('enabled');

    apply([
      {
        op: 'set',
        key: 'content',
        value: { 'en-US': '![A map](asset:missing-file)' },
      },
    ]);
    expect(check().getSnapshot().result?.accepted).toBe(true);

    let settled: Awaited<ReturnType<StageCheck['settle']>> | undefined;
    await act(async () => {
      settled = await check().settle();
    });
    expect(settled?.accepted).toBe(false);
    expect(settled?.preview).toBeUndefined();
  });

  it('is saved at once once it is fixed', async () => {
    const { harness, apply, check } = open(
      informationWith('![A map](asset:missing-file)'),
    );
    await previewBecomes('listed');

    apply([{ op: 'set', key: 'content', value: { 'en-US': 'Welcome.' } }]);
    expect(check().getSnapshot().result?.accepted).toBe(false);

    const saved = await harness.submit();
    expect(saved?.stageDocument.content).toEqual({ 'en-US': 'Welcome.' });
  });
});

describe('a stage being created', () => {
  it('lists a problem the researcher caused at once, before any save', async () => {
    const { harness } = open({
      create: {
        type: 'Information',
        position: 1,
        fields: {
          label: { 'en-US': 'A new page' },
          content: { 'en-US': '![A map](asset:missing-file)' },
        },
      },
      sections: <></>,
    });
    await previewBecomes('listed');
    expect(rowsInTheStage(harness)).toMatch(MISSING_FILE);

    expect(await harness.submit()).toBeNull();
    expect(rowsInTheStage(harness)).toMatch(MISSING_FILE);
  });

  it('lists a value not given yet only once a save is refused, and says so on Preview', async () => {
    const { harness } = open({
      create: {
        type: 'Information',
        position: 1,
        fields: { label: { 'en-US': 'A new page' } },
      },
      sections: <></>,
    });
    await previewBecomes('unlisted');
    expect(rowsInTheStage(harness)).toBe('');

    expect(await harness.submit()).toBeNull();

    await previewBecomes('listed');
  });
});
