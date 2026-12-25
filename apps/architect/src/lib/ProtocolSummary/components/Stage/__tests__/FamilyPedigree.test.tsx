import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it } from 'vitest';

import type { ExtractedCatalog } from '@codaco/app-i18n/catalog-guards';
import {
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  stageDynamicValueContext,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import SummaryContext from '../../SummaryContext';
import { SummaryDynamicValuesContext } from '../../SummaryText';
import FamilyPedigree from '../FamilyPedigree';
import { stageWordingSites } from '../stageWordingSites';

const PERSON = testTypeId('person');
const GENDER = testVariableId('gender');
const NAME = testVariableId('name');

const protocol = {
  schemaVersion: 9,
  name: 'Pedigree protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  codebook: {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [GENDER]: {
            name: 'Gender',
            type: 'categorical',
            options: [
              {
                id: testOptionId(GENDER, 'woman'),
                value: 'woman',
                label: { en: 'Woman' },
              },
              {
                id: testOptionId(GENDER, 'transWoman'),
                value: 'transWoman',
                label: { en: 'Trans **woman**' },
              },
              {
                id: testOptionId(GENDER, 'agender'),
                value: 'agender',
                label: { en: 'Agender' },
              },
            ],
          },
        },
      }),
    },
    edge: {},
    ego: {},
  },
  assetManifest: {},
  stages: [],
} satisfies CurrentProtocol;

/**
 * The section as a stage of the summary draws it: with what the stage's text
 * can show, and how each of its texts is written (see `Stage`).
 */
const PedigreeSummary = (
  props: Omit<ComponentProps<typeof FamilyPedigree>, 'wordingSites'>,
) => {
  const stage = {
    type: 'FamilyPedigree',
    ...(props.completeness !== null && { completeness: props.completeness }),
    ...(props.wording !== null && { wording: props.wording }),
  };
  return (
    <SummaryDynamicValuesContext
      value={{
        context: stageDynamicValueContext({
          codebook: protocol.codebook,
          stage,
        }),
      }}
    >
      <FamilyPedigree {...props} wordingSites={stageWordingSites(stage)} />
    </SummaryDynamicValuesContext>
  );
};

describe('Protocol Summary family pedigree', () => {
  it('lists the words each gender identity option takes, neutral where none is given', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={{
            genderIdentity: {
              attribute: GENDER,
              terms: [
                { value: 'woman', words: 'feminine' },
                { value: 'transWoman', words: 'feminine' },
              ],
            },
          }}
          edgeConfiguration={null}
          completeness={null}
          framing={null}
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Gender identity words')).toBeInTheDocument();
    expect(
      screen.getByText('Woman: Feminine words (mother, sister)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Trans woman: Feminine words (mother, sister)'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Agender: Neutral words (parent, sibling)'),
    ).toBeInTheDocument();
  });

  it('lists the attribute that records each person’s relationship to the participant', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={{
            nameAttribute: NAME,
            relationshipToParticipantAttribute: GENDER,
          }}
          edgeConfiguration={null}
          completeness={null}
          framing={null}
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(
      screen.getByText('Relationship to the participant'),
    ).toBeInTheDocument();
  });

  it('says relatives follow sex assigned at birth when gender identity is not asked', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={{ nameAttribute: NAME }}
          edgeConfiguration={null}
          completeness={null}
          framing={null}
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Gender identity')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Not asked. Words such as mother or brother follow sex assigned at birth.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Gender identity words')).toBeNull();
  });

  it('says everyday words are used when the stage stores no wording', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={{ nameAttribute: NAME }}
          edgeConfiguration={null}
          completeness={null}
          framing={null}
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Family member wording')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Everyday kinship words (mother, father, sister, brother)',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Nomination prompts')).toBeNull();
  });

  it('names the wording the stage chose', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={{ nameAttribute: NAME }}
          edgeConfiguration={null}
          completeness={null}
          framing="participantPreference"
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Let the participant choose')).toBeInTheDocument();
  });

  it('lists each nomination prompt with its attribute and any sex limit', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={null}
          edgeConfiguration={null}
          completeness={null}
          framing={null}
          wording={null}
          nominationPrompts={[
            {
              id: 'nomination-1',
              text: { en: 'Who has had **ovarian** cancer?' },
              attribute: GENDER,
              onlyForSexAssignedAtBirth: 'female',
            },
            {
              id: 'nomination-2',
              text: { en: 'Who has had diabetes?' },
              attribute: GENDER,
            },
          ]}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Nomination prompts')).toBeInTheDocument();
    expect(screen.getByText('ovarian')).toBeInTheDocument();
    expect(screen.getByText('Who has had diabetes?')).toBeInTheDocument();
    // Said once: only the first prompt carries a limit.
    expect(screen.getAllByText('Who can be selected')).toHaveLength(1);
    expect(
      screen.getByText('Anyone except people assigned male at birth'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Attribute')).toHaveLength(2);
  });

  it('shows the wording participants read, a line for each version of a set that is all of it', () => {
    const recommended = {
      scope: 'parents',
      enforcement: 'recommended',
      itemText: {
        parents: {
          listItem: {
            en: '{isYou, select, true {Add your parents} other {Parents of {name}}}',
          },
        },
        siblings: {
          listItem: { en: 'Brothers and sisters' },
          noneButton: { en: 'None' },
          question: { en: 'Any brothers or sisters?' },
        },
        children: {
          listItem: { en: 'Children' },
          noneButton: { en: 'None' },
          question: { en: 'Any children?' },
        },
        details: { listItem: { en: 'About {name}' } },
      },
      recommendedNote: { en: 'You may skip these.' },
    } as const;
    const { rerender } = render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={{
            nameField: {
              prompt: { en: 'What is their name?' },
              hint: { en: 'A nickname is fine.' },
            },
          }}
          edgeConfiguration={null}
          completeness={recommended}
          framing={null}
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('What is their name?')).toBeInTheDocument();
    expect(screen.getByText('A nickname is fine.')).toBeInTheDocument();
    // Built-in wording reads as the stage editor shows it: its logic as the
    // versions it chooses between, each with its words, never the syntax it
    // is stored in.
    const parents = [
      ...document.querySelectorAll('[data-conditional-text-version]'),
    ];
    // The slash between two versions is drawn with the last word of the
    // version before it.
    expect(parents.map((version) => version.textContent)).toEqual([
      'Add your parents/',
      'Parents of Person’s name',
    ]);
    // A contextual attribute is a pill inside the line, named as the
    // Attribute menu names it, so each line is found by the words it reads as.
    const line = (text: string) =>
      screen.getAllByText(
        (_, element) =>
          element?.textContent === text &&
          element.querySelector('data[value="Person’s name"]') !== null &&
          [...element.children].every((child) => child.tagName === 'DATA'),
      )[0];
    expect(line('About Person’s name')).toBeInTheDocument();
    expect(screen.queryByText(/isYou/)).toBeNull();
    expect(screen.getByText('You may skip these.')).toBeInTheDocument();

    rerender(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={null}
          edgeConfiguration={null}
          completeness={{ ...recommended, enforcement: 'required' }}
          framing={null}
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );
    // Participants never read the note when the list must be completed.
    expect(screen.queryByText('You may skip these.')).toBeNull();
  });

  it('calls the wording settings what the stage editor calls them', () => {
    const editor: ExtractedCatalog = JSON.parse(
      readFileSync(
        path.join(
          path.dirname(fileURLToPath(import.meta.url)),
          '../../../../../../../../packages/protocol-builder/src/locales/en.json',
        ),
        'utf8',
      ),
    );
    const words = { en: 'Words' };
    const item = { listItem: words, noneButton: words, question: words };
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={null}
          edgeConfiguration={null}
          completeness={{
            enforcement: 'recommended',
            itemText: {
              parents: { listItem: words },
              siblings: item,
              children: item,
              details: { listItem: words },
            },
            recommendedNote: words,
          }}
          framing="participantPreference"
          wording={null}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    for (const setting of [
      'framingLabel',
      'framingParticipantPreferenceLabel',
      'trackerParentsLabel',
      'trackerSiblingsLabel',
      'trackerNoSiblingsLabel',
      'trackerSiblingsQuestionLabel',
      'trackerChildrenLabel',
      'trackerNoChildrenLabel',
      'trackerChildrenQuestionLabel',
      'trackerDetailsLabel',
      'trackerRecommendedNoteLabel',
    ]) {
      const name = editor[`protocolBuilder.pedigree.${setting}`];
      if (name === undefined) throw new Error(`No message ${setting}`);
      expect(screen.getByText(name.defaultMessage)).toBeInTheDocument();
    }
  });

  it('prints each participant-facing word the stage holds, under its name in the builder', () => {
    render(
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index: [] }}
      >
        <PedigreeSummary
          personType={PERSON}
          prompt={null}
          nodeConfiguration={null}
          edgeConfiguration={null}
          completeness={null}
          framing={null}
          wording={{
            alsoParentOfLabel: { en: 'Are they also the parent of…' },
            siblingOtherBiologicalParentLabel: {
              en: 'Which of them is the sibling’s other biological parent?',
            },
          }}
          nominationPrompts={null}
        />
      </SummaryContext.Provider>,
    );

    expect(screen.getByText('Also parent of question')).toBeInTheDocument();
    expect(
      screen.getByText('Are they also the parent of…'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Sibling’s other biological parent question'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Which of them is the sibling’s other biological parent?',
      ),
    ).toBeInTheDocument();
    // A word the stage does not hold has no row.
    expect(
      screen.queryByText('Note on a question limited to one sex at birth'),
    ).toBeNull();
  });
});
