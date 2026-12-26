import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  fixtureProtocol,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { renderWithEditorHost } from '../../testing/renderWithEditorHost.tsx';
import LabelCollisionsAlert from '../LabelCollisionsAlert.tsx';

const TITLE = 'Some labels are the same';
const PERSON = fixtureTypeId('node', 'person');
const CONTACT_TYPE = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'contactType',
);

/** The fixture protocol, in which a test may change anything. */
const editable = () => structuredClone(fixtureProtocol());

const contactOptions = (protocol: CurrentProtocol) => {
  const variable = protocol.codebook.node?.[PERSON]?.variables?.[CONTACT_TYPE];
  if (variable?.type !== 'categorical') {
    throw new Error('The attribute has no options.');
  }
  return variable.options;
};

const renderAlert = (protocol: CurrentProtocol) =>
  renderWithEditorHost(<LabelCollisionsAlert />, { protocol });

const followOnlyLink = () => {
  const links = screen.getAllByRole('link');
  expect(links).toHaveLength(1);
  links.forEach((link) => fireEvent.click(link));
};

describe('LabelCollisionsAlert', () => {
  it('says nothing while every label is different', () => {
    const { container } = renderAlert(editable());

    expect(container).toBeEmptyDOMElement();
  });

  it('leads to the attribute whose options have the same label', () => {
    const protocol = editable();
    const [first, second] = contactOptions(protocol);
    if (!first || !second) throw new Error('The attribute has no options.');
    second.label = first.label;
    const { host } = renderAlert(protocol);

    expect(screen.getByText(TITLE)).toBeInTheDocument();
    followOnlyLink();
    expect(host.places).toEqual([
      {
        page: 'codebook',
        link: { entity: 'node', type: PERSON, attribute: CONTACT_TYPE },
      },
    ]);
  });

  it('leads to the translations when the labels are the same in another language', () => {
    const protocol = editable();
    protocol.localization.locales = ['en-US', 'es'];
    for (const option of contactOptions(protocol).slice(0, 2)) {
      option.label = { ...option.label, es: 'Igual' };
    }
    const { host } = renderAlert(protocol);

    followOnlyLink();
    expect(host.places).toEqual([
      { page: 'translations', missing: { kind: 'all' }, focusedLocale: 'es' },
    ]);
  });

  it('leads to the stage whose diseases have the same label', () => {
    const protocol = editable();
    for (const stage of protocol.stages) {
      if (stage.type !== 'NarrativePedigree') continue;
      stage.diseases = stage.diseases.flatMap((disease) => [
        disease,
        { ...disease, id: testId('second-disease') },
      ]);
    }
    const { host } = renderAlert(protocol);

    expect(screen.getByRole('listitem')).toHaveTextContent('Condition X');
    followOnlyLink();
    expect(host.places).toEqual([
      { page: 'stage', stageId: fixtureStageId('narrative-pedigree-1') },
    ]);
  });
});
