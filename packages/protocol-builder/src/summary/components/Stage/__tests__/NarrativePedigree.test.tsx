import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { familyPedigreeWordingIn } from '@codaco/interview/supplied-wording';
import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import SummaryContext from '../../SummaryContext.tsx';
import NarrativePedigree from '../NarrativePedigree.tsx';

const PERSON = testTypeId('person');
const HAS_CONDITION = testVariableId('has_condition');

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
          [HAS_CONDITION]: {
            name: 'has_condition',
            type: 'boolean',
          },
        },
      }),
    },
    edge: {},
    ego: {},
  },
  assetManifest: {},
  stages: [
    {
      id: 'family',
      type: 'FamilyPedigree',
      wording: familyPedigreeWordingIn(),
      label: 'Your family',
      subject: { entity: 'node', types: [PERSON] },
      prompt: { en: 'Draw your family.' },
      nodeConfiguration: {
        nameAttribute: testVariableId('name'),
        sexAssignedAtBirthAttribute: testVariableId('sex'),
        egoAttribute: testVariableId('is_ego'),
      },
      edgeConfiguration: {
        type: testTypeId('family'),
        kindAttribute: testVariableId('kind'),
        gestationalCarrierAttribute: testVariableId('carrier'),
        currentPartnerAttribute: testVariableId('current'),
      },
    },
  ],
} as unknown as CurrentProtocol;

const index = [
  {
    id: HAS_CONDITION,
    name: 'has_condition',
    type: 'boolean',
    stages: [],
  },
];

const renderSummary = (
  props: Partial<Parameters<typeof NarrativePedigree>[0]> = {},
) =>
  render(
    <SummaryContext.Provider
      value={{ protocol, protocolName: protocol.name, index } as never}
    >
      <NarrativePedigree
        sourceStageId="family"
        showAtRiskStatuses={false}
        diseases={[
          {
            id: 'condition',
            label: { en: 'This condition' },
            color: 'node-color-seq-3',
            attribute: HAS_CONDITION,
            inheritancePattern: 'xLinkedRecessive',
          },
        ]}
        {...props}
      />
    </SummaryContext.Provider>,
  );

describe('Protocol Summary narrative pedigree', () => {
  it('names the Family Pedigree it draws, linked to that stage', () => {
    renderSummary();

    const source = screen.getByRole('link', { name: 'Your family' });
    expect(source).toHaveAttribute('href', '#stage-family');
  });

  it('says whether the possible statuses are shown', () => {
    const { unmount } = renderSummary();
    expect(screen.getByText('Not shown')).toBeInTheDocument();
    unmount();

    renderSummary({ showAtRiskStatuses: true });
    expect(screen.getByText('Shown')).toBeInTheDocument();
  });

  it('lists each disease with the attribute that records it and how it is inherited', () => {
    renderSummary();

    const disease = screen.getByText('This condition').closest('li');
    if (!(disease instanceof HTMLElement)) throw new Error('No disease item');
    expect(within(disease).getByText('has_condition')).toBeInTheDocument();
    expect(within(disease).getByText('X-linked recessive')).toBeInTheDocument();
  });

  it('shows the stored source when the stage it names is gone', () => {
    renderSummary({ sourceStageId: 'deleted-stage' });

    expect(screen.getByText('deleted-stage')).toBeInTheDocument();
  });
});
