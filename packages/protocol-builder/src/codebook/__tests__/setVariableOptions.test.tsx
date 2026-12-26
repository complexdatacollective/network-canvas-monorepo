import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from '@codaco/fresco-ui/Button';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  testId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';

import type { AttributeSubject } from '../../protocol-context.ts';
import { readMessage } from '../../testing/i18n.ts';
import {
  fixtureOptionId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../testing/renderStageEditor.tsx';
import { sectionIdForCodebookSubject } from '../editing.ts';
import { useSetVariableOptions } from '../useCodebookVariableEdits.ts';

const FAMILY_MEMBER_TYPE = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const GENDER_IDENTITY = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'genderIdentity',
);
const SEX_ASSIGNED_AT_BIRTH = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'sexAssignedAtBirth',
);
const CLOSENESS = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'closeness',
);

/** A family member option row as the fixture holds it, with its id. */
const familyMemberOption = (
  variableName: 'sexAssignedAtBirth' | 'genderIdentity',
  value: string,
  label: string,
) => ({
  id: fixtureOptionId(
    { entity: 'node', typeName: 'family member' },
    variableName,
    value,
  ),
  value,
  label: { 'en-US': label },
});

/** The fixture's sex assigned at birth values, exactly as it holds them. */
const SEX_ASSIGNED_AT_BIRTH_OPTIONS = [
  familyMemberOption('sexAssignedAtBirth', 'female', 'Female'),
  familyMemberOption('sexAssignedAtBirth', 'male', 'Male'),
  familyMemberOption('sexAssignedAtBirth', 'intersex', 'Intersex'),
  familyMemberOption('sexAssignedAtBirth', 'unknown', 'Don’t know'),
  familyMemberOption(
    'sexAssignedAtBirth',
    'preferNotToSay',
    'Prefer not to say',
  ),
];

/**
 * The type the family pedigree describes, whose `sexAssignedAtBirth` values
 * that interface owns: the interview branches on the exact strings, so the
 * list is not the researcher's however the attribute is reached.
 */
const FAMILY_MEMBER: AttributeSubject = {
  entity: 'node',
  type: FAMILY_MEMBER_TYPE,
};

/** The canonical set, plus one value the pedigree does not know. */
const WITH_AN_EXTRA_VALUE = [
  { value: 'female', label: { 'en-US': 'Female' } },
  { value: 'male', label: { 'en-US': 'Male' } },
  {
    value: 'intersex',
    label: { 'en-US': 'Intersex' },
  },
  { value: 'unknown', label: { 'en-US': 'Don’t know' } },
  { value: 'preferNotToSay', label: { 'en-US': 'Prefer not to say' } },
  { value: 'other', label: { 'en-US': 'Something else' } },
];

/**
 * A control that asks for one options write and shows what came back.
 *
 * The hook is what every row's save calls, and the two answers below are ones
 * no row can produce on screen: they are the belt a stale draft meets, and the
 * only place to ask for them is the hook itself.
 */
function WriteOptions({
  subject,
  variableId,
  options,
}: Readonly<{
  subject: AttributeSubject;
  variableId: string;
  options: unknown;
}>) {
  const setOptions = useSetVariableOptions();
  const [outcome, setOutcome] = useState<string>('');

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          void setOptions(subject, variableId, options).then((answer) => {
            setOutcome(
              answer.status === 'refused'
                ? // The refusal crosses a string-only contract encoded, as
                  // every codebook refusal does, so it is read back the way
                  // the surface that renders it reads it.
                  `refused: ${readMessage(answer.message)}`
                : answer.status,
            );
            return undefined;
          });
        }}
      >
        Write the values
      </Button>
      <p data-testid="outcome">{outcome}</p>
    </>
  );
}

const familyMemberSection = sectionId({
  kind: 'codebookNode',
  typeId: FAMILY_MEMBER_TYPE,
});

const write = async (
  variableId: string,
  options: unknown,
  subject: AttributeSubject = FAMILY_MEMBER,
  stageId: 'family-pedigree-1' | 'name-generator-1' = 'family-pedigree-1',
): Promise<{
  harness: ReturnType<typeof renderStageEditor>;
  outcome: () => string;
  before: unknown;
}> => {
  const harness = renderStageEditor({
    stageId,
    sections: (
      <WriteOptions
        subject={subject}
        variableId={variableId}
        options={options}
      />
    ),
  });
  const before = harness.host.store.read(sectionIdForCodebookSubject(subject));
  await harness.user.click(
    await screen.findByRole('button', { name: 'Write the values' }),
  );
  return {
    harness,
    outcome: () => screen.getByTestId('outcome').textContent ?? '',
    before,
  };
};

describe('writing the answers an attribute offers', () => {
  /**
   * The refusal the package has carried since the pedigree family landed and
   * nothing called: a list an interface owns is not written, whatever asks.
   */
  it('refuses a list an interface owns, and writes nothing', async () => {
    const { harness, outcome, before } = await write(
      SEX_ASSIGNED_AT_BIRTH,
      WITH_AN_EXTRA_VALUE,
    );

    await waitFor(() =>
      expect(outcome()).toBe(
        'refused: These options are set by the interface that uses this attribute and cannot be changed here. Reopen this row to start from the current options.',
      ),
    );
    expect(harness.host.store.read(familyMemberSection)).toEqual(before);
  });

  it('refuses a value whose export column is a position column of a layout', async () => {
    const person: AttributeSubject = {
      entity: 'node',
      type: fixtureTypeId('node', 'person'),
    };
    const harness = renderStageEditor({
      stageId: 'name-generator-1',
      sections: (
        <WriteOptions
          subject={person}
          variableId={fixtureVariableId(
            { entity: 'node', typeName: 'person' },
            'contactType',
          )}
          options={[
            {
              id: testId('option/contactType/ing_x'),
              value: 'ing_x',
              label: { 'en-US': 'Ing' },
            },
            {
              id: testId('option/contactType/row'),
              value: 'row',
              label: { 'en-US': 'Row' },
            },
          ]}
        />
      ),
    });
    harness.receiveCodebookUpdate({
      layouts: {
        [testVariableId('contactType_ing layout')]: { name: 'contactType_ing' },
      },
    });
    const before = harness.host.store.read(sectionIdForCodebookSubject(person));

    await harness.user.click(
      await screen.findByRole('button', { name: 'Write the values' }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('outcome')).toHaveTextContent(
        'refused: Option “ing_x” of “contactType” would be exported to a column called “contactType_ing_x”, but the export already has a column called “contactType_ing_x” for the positions in the layout “contactType_ing”. Change the option value or the attribute name.',
      ),
    );
    expect(
      harness.host.store.read(sectionIdForCodebookSubject(person)),
    ).toEqual(before);
  });

  /** An unchanged list is not a revision anybody has to merge. */
  it('writes nothing when the list already matches', async () => {
    const { harness, outcome, before } = await write(
      SEX_ASSIGNED_AT_BIRTH,
      SEX_ASSIGNED_AT_BIRTH_OPTIONS,
    );

    await waitFor(() => expect(outcome()).toBe('unchanged'));
    expect(harness.host.store.read(familyMemberSection)).toEqual(before);
  });

  /** And an attribute a collaborator deleted is said to be gone. */
  it('refuses an attribute the codebook no longer holds', async () => {
    const { harness, outcome, before } = await write('neverExisted', [
      { value: 'one', label: { 'en-US': 'One' } },
      { value: 'two', label: { 'en-US': 'Two' } },
    ]);

    await waitFor(() =>
      expect(outcome()).toBe(
        'refused: This attribute is no longer in the codebook. Choose another one.',
      ),
    );
    expect(harness.host.store.read(familyMemberSection)).toEqual(before);
  });

  it('says a list of one value is too short to hold, and writes nothing', async () => {
    const knows: AttributeSubject = { entity: 'edge', type: KNOWS };
    const { harness, outcome, before } = await write(
      CLOSENESS,
      [{ value: 1, label: { 'en-US': 'Some' } }],
      knows,
    );

    await waitFor(() =>
      expect(outcome()).toBe(
        'refused: Requires a minimum of two options. If you need fewer options, consider using a boolean attribute.',
      ),
    );
    expect(harness.host.store.read(sectionIdForCodebookSubject(knows))).toEqual(
      before,
    );
  });

  /**
   * The pedigree manages the gender identity options, because the words each
   * takes live on the stage. Another stage's editor may not write them, and a
   * refused write changes nothing.
   */
  describe('a list a stage manages', () => {
    const WITH_A_NEW_OPTION = [
      familyMemberOption('genderIdentity', 'woman', 'Woman'),
      familyMemberOption('genderIdentity', 'man', 'Man'),
      {
        id: testId('option/genderIdentity/agender'),
        value: 'agender',
        label: { 'en-US': 'Agender' },
      },
    ];

    it('is refused from another stage’s editor, naming the stage that manages it', async () => {
      const { harness, outcome, before } = await write(
        GENDER_IDENTITY,
        WITH_A_NEW_OPTION,
        FAMILY_MEMBER,
        'name-generator-1',
      );

      await waitFor(() =>
        expect(outcome()).toBe(
          'refused: These options are managed by the "Family Pedigree" stage, which decides the kinship words each one takes. Edit them there.',
        ),
      );
      expect(harness.host.store.read(familyMemberSection)).toEqual(before);
    });

    it('is written from the editor of the stage that manages it', async () => {
      const { harness, outcome } = await write(
        GENDER_IDENTITY,
        WITH_A_NEW_OPTION,
      );

      await waitFor(() => expect(outcome()).toBe('written'));
      // Written into the stage's draft, like everything changed inside a
      // stage editor: the editor reads it at once and the protocol holds it
      // only once the stage is saved.
      expect(
        Reflect.get(
          harness.editorCodebook().node?.[FAMILY_MEMBER_TYPE]?.variables?.[
            GENDER_IDENTITY
          ] ?? {},
          'options',
        ),
      ).toEqual(WITH_A_NEW_OPTION);
      expect(
        Reflect.get(
          harness.hostCodebook().node?.[FAMILY_MEMBER_TYPE]?.variables?.[
            GENDER_IDENTITY
          ] ?? {},
          'options',
        ),
      ).not.toEqual(WITH_A_NEW_OPTION);
    });

    it('leaves another attribute of the same type editable', async () => {
      const { outcome } = await write(
        SEX_ASSIGNED_AT_BIRTH,
        SEX_ASSIGNED_AT_BIRTH_OPTIONS,
        FAMILY_MEMBER,
        'name-generator-1',
      );

      // Not managed by the stage (it has its own interface-owned set), so the
      // managed-options refusal is not the answer: this list is unchanged.
      await waitFor(() => expect(outcome()).toBe('unchanged'));
    });
  });
});
