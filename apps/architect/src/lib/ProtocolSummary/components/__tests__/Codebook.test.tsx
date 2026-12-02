import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  type CurrentProtocol,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';

import { getCodebookIndex } from '../../helpers';
import Codebook from '../Codebook';
import SummaryContext from '../SummaryContext';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NICKNAME = testVariableId('nickname');
const SHY = testVariableId('shy');
const EGO_NICKNAME = testVariableId('ego nickname');
const GREETING = testId('dynamic attribute/greeting');
const IS_SHY = testId('condition/is shy');

const nickname = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NICKNAME,
});

/**
 * Person has its own Label, with inline logic; Place uses the default Label;
 * the participant has the dynamic attribute "greeting". Nothing but that
 * codebook text uses `nickname`, `shy` or `ego_nickname`.
 */
const protocol = {
  schemaVersion: 9,
  name: 'Summary protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    ego: {
      variables: { [EGO_NICKNAME]: { name: 'ego_nickname', type: 'text' } },
      dynamicAttributes: {
        [GREETING]: {
          name: 'greeting',
          text: {
            en: `Hello {${dynamicValueNameFor({ kind: 'attribute', role: 'ego', variableId: EGO_NICKNAME })}}`,
          },
        },
      },
    },
    node: {
      [PERSON]: {
        name: 'Person',
        color: 'node-color-seq-1',
        shape: { default: 'circle' },
        variables: {
          [NICKNAME]: { name: 'nickname', type: 'text' },
          [SHY]: { name: 'shy', type: 'boolean' },
        },
        label: {
          en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: IS_SHY })}, select, true {Quiet one} other {Friend {${nickname}}}}`,
        },
        conditions: {
          [IS_SHY]: {
            about: 'node',
            rules: [
              {
                type: 'node',
                id: testId('rule/shy'),
                options: {
                  type: PERSON,
                  attribute: SHY,
                  operator: 'EXACTLY',
                  value: true,
                },
              },
            ],
          },
        },
      },
      [PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        label: 'default',
      },
    },
    edge: {},
  },
  stages: [],
} as unknown as CurrentProtocol;

const renderCodebook = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SummaryContext.Provider
        value={{
          protocol,
          protocolName: protocol.name,
          index: getCodebookIndex(protocol),
        }}
      >
        <Codebook />
      </SummaryContext.Provider>
    </QueryClientProvider>,
  );

const section = (id: string) => {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`No section ${id}.`);
  return found;
};

const usedInCell = (variableId: string) =>
  within(section(`variable-${variableId}`)).getAllByRole('cell')[2];

describe('printable summary codebook', () => {
  it('prints a node type’s own Label, with its inline logic as versions', () => {
    renderCodebook();
    const person = section(`entity-${PERSON}`);
    expect(within(person).getByText('Label')).toBeVisible();
    // The reader may draw a version's words across several elements, so the
    // versions are read from the section's text rather than from one node.
    expect(person).toHaveTextContent(/Quiet one/);
    expect(person).toHaveTextContent(/Friend/);
  });

  it('says in words that a node type uses the default Label', () => {
    renderCodebook();
    const place = within(section(`entity-${PLACE}`));
    expect(place.getByText('Default label')).toBeVisible();
    expect(place.getByText(/This is the default label\./)).toBeVisible();
  });

  it('prints the participant’s dynamic attributes with their value', () => {
    renderCodebook();
    const ego = within(section('ego'));
    expect(ego.getByText('Dynamic attributes')).toBeVisible();
    expect(ego.getByText('greeting')).toBeVisible();
    expect(ego.getByText(/Hello/)).toBeVisible();
  });

  it('names the Label or dynamic attribute that uses an attribute in Used In', () => {
    renderCodebook();
    expect(usedInCell(NICKNAME)).toHaveTextContent(
      'Used in the Label of "Person"',
    );
    expect(usedInCell(SHY)).toHaveTextContent('Used in the Label of "Person"');
    expect(usedInCell(EGO_NICKNAME)).toHaveTextContent(
      'Used in the participant’s dynamic attribute "greeting"',
    );
  });
});
