import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import type { FieldValue } from '@codaco/fresco-ui/form/store/types';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import { LocalizedInputField } from '../../../fields/LocalizedStringField.tsx';
import type { RowPreviewProps } from '../../../form/rowDialog.tsx';
import { useLocalizedText } from '../../../localization/ProtocolLocalization.tsx';
import {
  fixtureStageId,
  fixtureTypeId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import BuilderSection from '../../BuilderSection.tsx';
import PromptsSection from '../../PromptsSection.tsx';
import SubjectSection from '../SubjectSection.tsx';
import { replaceOnlyNodeTypeWith } from './changeSubject.ts';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');

/** Copy in the fixture protocol's only language, as schema 9 holds it. */
const en = (text: string) => ({ 'en-US': text });

/**
 * A family's own section for one nested behaviour.
 *
 * Registers the LEAF (`behaviours.removeAfterConsideration`) rather than the
 * container, which is what every real behaviours section does — the schema
 * holds several unrelated switches in one object, and a control per switch is
 * the only way to render them.
 */
function RemoveAfterConsiderationSection() {
  return (
    <BuilderSection
      sectionKey="placing-nodes"
      title="Behaviours"
      description="How this task behaves."
    >
      <Field<typeof ToggleField>
        name="behaviours.removeAfterConsideration"
        component={ToggleField}
        label="Remove alters after they have been considered"
      />
    </BuilderSection>
  );
}

/**
 * A census prompt, which is a question and the edge answering it records.
 *
 * The edge is written by a control of its own with a starting value, because
 * a census prompt that names no edge is one the schema refuses — and what
 * these tests are about is the stage being saveable again once the researcher
 * has replaced the prompts the subject change threw away.
 */
function CensusPromptEditor() {
  return (
    <>
      <Field
        name="text"
        label="Prompt text"
        component={LocalizedInputField}
        required="Enter the question this prompt asks."
      />
      <Field
        name="createEdge"
        label="Edge type"
        component={InputField}
        initialValue="knows"
      />
    </>
  );
}

function CensusPromptPreview({ item }: RowPreviewProps) {
  const localize = useLocalizedText();
  return <span>{localize(item.text).text || 'Empty prompt'}</span>;
}

const subjectAndPrompts = (
  <>
    <SubjectSection entity="node" />
    <PromptsSection
      PromptEditor={CensusPromptEditor}
      PromptPreview={CensusPromptPreview}
    />
  </>
);

/** Writes one whole question, then the edge its answers record. */
const writeAPrompt = async (
  user: ReturnType<typeof renderStageEditor>['user'],
  question: string,
) => {
  await user.click(screen.getByRole('button', { name: 'Create new prompt' }));
  await user.type(
    await screen.findByRole('textbox', { name: 'Prompt text' }),
    question,
  );
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
};

/**
 * A stage whose interface has a nested default, holding the opposite of it —
 * so a reset back to the template is visible, which the fixture's own stage
 * (already holding the default) could never be.
 */
const censusHoldingNonDefault = {
  id: fixtureStageId('one-to-many-dyad-census-1'),
  type: 'OneToManyDyadCensus' as const,
  fields: {
    label: en('One to Many Dyad Census'),
    subject: { entity: 'node', types: [PERSON] },
    behaviours: { removeAfterConsideration: false },
    prompts: [
      {
        id: testId('one-to-many-dyad-census-prompt-1'),
        text: en('Tap on all the people who this person knows'),
        createEdge: KNOWS,
      },
    ],
  },
};

describe('resetting a stage whose interface has nested defaults', () => {
  /**
   * A section registers the LEAVES of a container it configures, and the store
   * keys fields by exact name. Writing the container alone parks a value at
   * `behaviours` that never reaches the control registered at
   * `behaviours.removeAfterConsideration`, so the switch would go on showing
   * the previous type's setting while the stage claimed otherwise.
   */
  it('writes each nested default under the name its own control registered', async () => {
    const harness = renderStageEditor({
      stage: censusHoldingNonDefault,
      sections: (
        <>
          <SubjectSection entity="node" />
          <RemoveAfterConsiderationSection />
        </>
      ),
    });

    const toggle = await screen.findByRole('switch', {
      name: 'Remove alters after they have been considered',
    });
    expect(toggle).not.toBeChecked();

    await replaceOnlyNodeTypeWith(harness.user, 'person', 'family member');

    await waitFor(() => expect(toggle).toBeChecked());
  });
});

/**
 * A filter naming the type the stage collects.
 *
 * Everything about it belongs to `person`: kept across a change of subject it
 * would leave the saved stage filtering the new type by a rule written about
 * the old one.
 */
const A_PERSON_FILTER: SectionDoc = {
  rules: [
    {
      id: testId('rule-1'),
      type: 'node',
      options: { type: PERSON, operator: 'EXISTS' },
    },
  ],
};

const censusWithAFilter = {
  id: fixtureStageId('dyad-census-1'),
  type: 'DyadCensus' as const,
  fields: {
    label: en('Dyad Census'),
    subject: { entity: 'node', types: [PERSON] },
    filter: A_PERSON_FILTER,
    prompts: [
      {
        id: testId('dyad-census-prompt-1'),
        text: en('Do these two people know each other?'),
        createEdge: KNOWS,
      },
    ],
  },
};

describe('resetting a key the researcher has never looked at', () => {
  /**
   * A stage editor with no section for one of its interface's keys still
   * carries that key, and it still describes the old type. Reading only the
   * form's own values would leave it in the saved stage — a census pointed at
   * a new type, still filtered by a rule about the old one through a control
   * nothing on screen mentions.
   */
  it('throws away a key nothing on screen renders', async () => {
    const harness = renderStageEditor({
      stage: censusWithAFilter,
      sections: subjectAndPrompts,
    });
    await screen.findByText('Do these two people know each other?');
    // Nothing mounted here renders `filter`, so it is in the stage document
    // and nowhere else.
    expect(harness.ownedKeys()).not.toContain('filter');

    await replaceOnlyNodeTypeWith(harness.user, 'person', 'family member');

    // The reset took the prompts with it, so the stage needs one again before
    // the schema will let it be saved at all.
    await writeAPrompt(harness.user, 'Are these two people related?');
    const written = await harness.submit();

    expect(written?.stageDocument).toMatchObject({
      subject: { entity: 'node', types: [FAMILY_MEMBER] },
    });
    expect(written?.stageDocument).not.toHaveProperty('filter');
  });
});

/**
 * A key the form is PARKING is in neither of the two places a reset would
 * otherwise look.
 *
 * The form's own values are built from registered fields, so a control the
 * researcher answered and then unmounted contributes nothing; and the document
 * the editor opened on never held the answer at all. The submission replays
 * parked values on purpose — without that, a value hidden behind a collapsed
 * group would look identical to one deliberately thrown away — so a key that
 * escapes the reset is written into the saved stage alongside the NEW subject:
 * configuration describing a type the stage no longer collects.
 */
describe('resetting a key the form is holding parked', () => {
  /** Writes a whole filter in one go, the way a rule editor commits one. */
  function FilterPicker({
    id,
    value,
    onChange,
  }: Readonly<{
    id?: string;
    value?: FieldValue;
    onChange: (value: FieldValue) => void;
  }>) {
    return (
      <button
        type="button"
        id={id}
        onClick={() => {
          onChange(A_PERSON_FILTER);
        }}
      >
        {value === undefined ? 'Choose' : 'Choose again'}
      </button>
    );
  }

  /**
   * Stands in for any control whose presence depends on another control's
   * value — a content block editor's per-kind slots are that pattern one store
   * down.
   */
  function ParkableFilterSection() {
    const [mounted, setMounted] = useState(true);
    return (
      <BuilderSection
        sectionKey="filter-network"
        title="Who this asks about"
        description="A filter."
      >
        <button type="button" onClick={() => setMounted((on) => !on)}>
          Toggle the field
        </button>
        {mounted && (
          <Field<typeof FilterPicker>
            name="filter"
            label="Only some people"
            component={FilterPicker}
          />
        )}
      </BuilderSection>
    );
  }

  it('throws away a value whose control has since unmounted', async () => {
    const harness = renderStageEditor({
      stage: {
        ...censusWithAFilter,
        fields: withoutFilter(censusWithAFilter.fields),
      },
      sections: (
        <>
          {subjectAndPrompts}
          <ParkableFilterSection />
        </>
      ),
    });

    // 1. The researcher answers the parkable field…
    await harness.user.click(
      await screen.findByRole('button', { name: 'Only some people' }),
    );
    // 2. …and it unmounts, so the store parks what they answered.
    await harness.user.click(
      screen.getByRole('button', { name: 'Toggle the field' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Only some people' }),
      ).not.toBeInTheDocument(),
    );

    // 3. The researcher changes what the stage collects.
    await replaceOnlyNodeTypeWith(harness.user, 'person', 'family member');

    await writeAPrompt(harness.user, 'Are these two people related?');
    const written = await harness.submit();

    expect(written?.stageDocument).toMatchObject({
      subject: { entity: 'node', types: [FAMILY_MEMBER] },
    });
    expect(written?.stageDocument).not.toHaveProperty('filter');
  });
});

function withoutFilter(fields: SectionDoc): SectionDoc {
  const { filter: _filter, ...rest } = fields;
  return rest;
}
