import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  asEntityAttributeReference,
  type CurrentProtocol,
  dynamicValueNameFor,
  getStageNodeTypes,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { interviewCategoricalAttribute } from '~/templates/__tests__/categoricalDynamicAttribute';
import {
  protocolShowingUnplacedLayout,
  protocolWithReachableLayouts,
  SHOWN_ONLY_LAYOUT,
} from '~/templates/__tests__/layoutReadFixtures';
import { templateTypeId } from '~/templates/__tests__/templateCodebookIds';
import { developmentProtocol } from '~/templates/development-protocol';

import { getCodebookIndex } from '../../helpers';
import Codebook from '../Codebook';
import Contents from '../Contents';
import SummaryContext from '../SummaryContext';

const layoutId = (name: string) => {
  const entry = Object.entries(developmentProtocol.codebook.layouts ?? {}).find(
    ([, layout]) => layout.name === name,
  );
  if (!entry) throw new Error(`The protocol has no layout "${name}".`);
  return entry[0];
};

const PERSON = templateTypeId(developmentProtocol, 'node', 'person');
const VENUE = templateTypeId(developmentProtocol, 'node', 'venue');

const renderSummary = (
  children: React.ReactNode,
  protocol: CurrentProtocol = developmentProtocol,
) =>
  render(
    <SummaryContext.Provider
      value={{
        protocol,
        protocolName: protocol.name ?? '',
        index: [],
      }}
    >
      <QueryClientProvider client={new QueryClient()}>
        {children}
      </QueryClientProvider>
    </SummaryContext.Provider>,
  );

/** The cell after the row label `label` in the table of `entry`. */
const rowValue = (entry: HTMLElement, label: string) => {
  const cell = within(entry).getByText(label).closest('td')?.nextElementSibling;
  if (!(cell instanceof HTMLElement)) throw new Error(`No row for ${label}.`);
  return cell;
};

describe('the layouts in the printable codebook', () => {
  it('prints each layout with the stages and node types that use it', () => {
    const { container } = renderSummary(<Codebook />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Layouts' }),
    ).toBeInTheDocument();
    const closeness = container.querySelector(
      `#layout-${layoutId('closenessLayout')}`,
    );
    if (!(closeness instanceof HTMLElement)) {
      throw new Error('closenessLayout is not printed.');
    }
    expect(rowValue(closeness, 'Created on')).toHaveTextContent(
      'SociogramNetwork Composer',
    );
    expect(rowValue(closeness, 'Shown on')).toHaveTextContent('Narrative');
    expect(rowValue(closeness, 'Applied to')).toHaveTextContent('person');

    const unused = container.querySelector(
      `#layout-${layoutId('manualLayout')}`,
    );
    if (!(unused instanceof HTMLElement)) {
      throw new Error('manualLayout is not printed.');
    }
    expect(unused).toHaveTextContent('Not in use');
  });

  it('links to each layout from the contents', () => {
    renderSummary(<Contents />);

    expect(
      screen.getByRole('link', { name: 'closenessLayout' }),
    ).toHaveAttribute('href', `#layout-${layoutId('closenessLayout')}`);
  });

  it('lists the layouts of a node type on its page', () => {
    const { container } = renderSummary(<Codebook />);

    const person = container.querySelector(`#entity-${PERSON}`);
    if (!(person instanceof HTMLElement)) {
      throw new Error('The person node type is not printed.');
    }
    const layouts = rowValue(person, 'Layouts');
    expect(layouts).toHaveTextContent('closenessLayout');
    expect(
      within(layouts).getByRole('link', { name: 'closenessLayout' }),
    ).toHaveAttribute('href', `#layout-${layoutId('closenessLayout')}`);
  });

  it('prints no layouts row for a node type that no stage places', () => {
    const protocol = structuredClone(developmentProtocol);
    protocol.stages = protocol.stages.filter(
      (stage) =>
        !(stage.type === 'Sociogram' || stage.type === 'NetworkComposer') ||
        !getStageNodeTypes(stage).includes(VENUE),
    );
    const { container } = renderSummary(<Codebook />, protocol);

    const venue = container.querySelector(`#entity-${VENUE}`);
    if (!(venue instanceof HTMLElement)) {
      throw new Error('The venue node type is not printed.');
    }
    expect(within(venue).queryByText('Layouts')).not.toBeInTheDocument();
  });

  it('prints the stages whose rules name a layout', () => {
    const protocol = structuredClone(developmentProtocol);
    const sociogram = protocol.stages.find(
      (stage) => stage.type === 'Sociogram',
    );
    if (sociogram?.type !== 'Sociogram') {
      throw new Error('The protocol has no Sociogram.');
    }
    sociogram.filter = {
      join: 'OR',
      rules: [
        {
          type: 'node',
          id: testId('placed-rule'),
          options: {
            type: PERSON,
            attribute: asEntityAttributeReference(layoutId('manualLayout')),
            operator: 'EXISTS',
          },
        },
      ],
    };
    const { container } = renderSummary(<Codebook />, protocol);

    const named = container.querySelector(
      `#layout-${layoutId('manualLayout')}`,
    );
    if (!(named instanceof HTMLElement)) {
      throw new Error('manualLayout is not printed.');
    }
    const row = rowValue(named, 'Named in rules on');
    expect(
      within(row).getByRole('link', { name: 'Sociogram' }),
    ).toHaveAttribute('href', `#stage-${sociogram.id}`);
    expect(named).not.toHaveTextContent('Not in use');
  });

  it('prints no layouts page and no contents entry for a protocol without layouts', () => {
    const protocol = structuredClone(developmentProtocol);
    protocol.codebook.layouts = {};

    const codebook = renderSummary(<Codebook />, protocol);
    expect(
      screen.queryByRole('heading', { level: 1, name: 'Layouts' }),
    ).not.toBeInTheDocument();
    expect(codebook.container.querySelector('#layouts')).toBeNull();
    codebook.unmount();

    renderSummary(<Contents />, protocol);
    expect(screen.queryByText('Layouts')).not.toBeInTheDocument();
  });

  it('lists a stage once when several of its presets show the layout', () => {
    const protocol = protocolWithReachableLayouts();
    const { container } = renderSummary(<Codebook />, protocol);

    const closeness = container.querySelector(
      `#layout-${layoutId('closenessLayout')}`,
    );
    if (!(closeness instanceof HTMLElement)) {
      throw new Error('closenessLayout is not printed.');
    }
    const links = within(rowValue(closeness, 'Shown on')).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('Narrative');
  });

  it('prints only the rows of a layout that have something in them', () => {
    const { protocol } = protocolShowingUnplacedLayout();
    const { container } = renderSummary(<Codebook />, protocol);

    const shownOnly = container.querySelector(
      `#layout-${SHOWN_ONLY_LAYOUT.id}`,
    );
    if (!(shownOnly instanceof HTMLElement)) {
      throw new Error(`${SHOWN_ONLY_LAYOUT.name} is not printed.`);
    }
    expect(rowValue(shownOnly, 'Shown on')).toHaveTextContent('Narrative');
    expect(within(shownOnly).queryByText('Created on')).not.toBeInTheDocument();
    expect(within(shownOnly).queryByText('Applied to')).not.toBeInTheDocument();
    expect(
      within(shownOnly).queryByText('Named in rules on'),
    ).not.toBeInTheDocument();
  });
});

describe('the edge types in the printable codebook', () => {
  it('prints the direction of an edge type and its rules in words', () => {
    const FRIEND = templateTypeId(developmentProtocol, 'edge', 'friend');
    const VISITS = templateTypeId(developmentProtocol, 'edge', 'visits');
    const FAMILY_EDGE = templateTypeId(
      developmentProtocol,
      'edge',
      'family_edge',
    );
    const protocol = structuredClone(developmentProtocol);
    const friend = protocol.codebook.edge?.[FRIEND];
    if (!friend) throw new Error('The protocol has no friend edge type.');
    friend.directed = true;
    friend.endpointRules = [{ sourceType: PERSON, targetType: VENUE }];
    const { container } = renderSummary(<Codebook />, protocol);

    const printed = (id: string) => {
      const page = container.querySelector(`#entity-${id}`);
      if (!(page instanceof HTMLElement)) throw new Error(`${id} not printed.`);
      return page;
    };
    expect(rowValue(printed(FRIEND), 'Direction')).toHaveTextContent(
      'Directed',
    );
    expect(rowValue(printed(FRIEND), 'Allowed connections')).toHaveTextContent(
      'person to venue',
    );
    // The development protocol's own rule.
    expect(rowValue(printed(VISITS), 'Direction')).toHaveTextContent(
      'Directed',
    );
    expect(rowValue(printed(VISITS), 'Allowed connections')).toHaveTextContent(
      'person to venue',
    );
    expect(rowValue(printed(FAMILY_EDGE), 'Direction')).toHaveTextContent(
      'Undirected',
    );
    expect(
      rowValue(printed(FAMILY_EDGE), 'Allowed connections'),
    ).toHaveTextContent('Any two node types');
  });

  it('prints no direction for a node type', () => {
    const { container } = renderSummary(<Codebook />);
    const person = container.querySelector(`#entity-${PERSON}`);
    if (!(person instanceof HTMLElement)) throw new Error('no person');
    expect(within(person).queryByText('Direction')).not.toBeInTheDocument();
  });
});

const TEXT_PERSON = testTypeId('person');
const TEXT_PLACE = testTypeId('place');
const NICKNAME = testVariableId('nickname');
const SHY = testVariableId('shy');
const EGO_NICKNAME = testVariableId('ego nickname');
const GREETING = testId('dynamic attribute/greeting');
const WAVE = testId('dynamic attribute/wave');
const IS_SHY = testId('condition/is shy');

const nickname = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NICKNAME,
});

/**
 * Person has its own Label, with conditional text; Place uses the starting Label;
 * the participant has the dynamic attribute "greeting". Nothing but that
 * codebook text uses `nickname`, `shy` or `ego_nickname`.
 */
const textProtocol = {
  schemaVersion: 9,
  name: 'Summary protocol',
  localization: { defaultLocale: 'en', locales: ['en'] },
  assetManifest: {},
  codebook: {
    ego: {
      variables: {
        [EGO_NICKNAME]: { name: 'ego_nickname', type: 'text' },
      },
      dynamicAttributes: {
        [GREETING]: {
          name: 'greeting',
          type: 'text',
          description: 'What we call them',
          value: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'ego',
              variableId: EGO_NICKNAME,
            }),
          },
        },
      },
    },
    interview: interviewCategoricalAttribute({
      id: WAVE,
      name: 'wave',
      options: [
        { id: testId('option/first'), value: 1, label: { en: 'First wave' } },
        { id: testId('option/later'), value: 2, label: { en: 'Later wave' } },
      ],
      nodeType: TEXT_PERSON,
    }),
    node: {
      [TEXT_PERSON]: {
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
                  type: TEXT_PERSON,
                  attribute: SHY,
                  operator: 'EXACTLY',
                  value: true,
                },
              },
            ],
          },
        },
      },
      [TEXT_PLACE]: {
        name: 'Place',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        ...defaultNodeLabel(englishNodeLabelWording()),
      },
    },
    edge: {},
  },
  stages: [
    {
      id: testId('stage/welcome'),
      type: 'Information',
      label: 'Welcome',
      content: { en: 'Hello' },
      skipLogic: {
        action: 'SKIP',
        filter: {
          rules: [
            {
              type: 'interview',
              id: testId('rule/wave'),
              options: { attribute: WAVE, operator: 'INCLUDES', value: [1] },
            },
          ],
        },
      },
    },
  ],
} as unknown as CurrentProtocol;

const renderCodebook = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SummaryContext.Provider
        value={{
          protocol: textProtocol,
          protocolName: textProtocol.name,
          index: getCodebookIndex(textProtocol),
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
  it('prints a node type’s own label, with its conditional text as versions', () => {
    renderCodebook();
    const person = section(`entity-${TEXT_PERSON}`);
    expect(within(person).getByText('label')).toBeVisible();
    // The reader may draw a version's words across several elements, so the
    // versions are read from the section's text rather than from one node.
    expect(person).toHaveTextContent(/Quiet one/);
    expect(person).toHaveTextContent(/Friend/);
  });

  it('prints the starting label as any label, with its conditional text as versions', () => {
    renderCodebook();
    const place = section(`entity-${TEXT_PLACE}`);
    expect(within(place).getByText('label')).toBeVisible();
    expect(place).toHaveTextContent(/Node/);
  });

  it('prints each dynamic attribute with its description, its type and its value', () => {
    renderCodebook();
    const ego = within(section('ego'));
    expect(ego.getByText('Dynamic attributes')).toBeVisible();
    const row = section(`dynamic-attribute-${GREETING}`).closest('tr');
    if (row === null) throw new Error('The dynamic attribute has no row.');
    const [name, type, value, usedIn] = within(row).getAllByRole('cell');
    expect(name).toHaveTextContent(/^greeting.*What we call them$/);
    expect(type).toHaveTextContent('Text');
    expect(value).toHaveTextContent('ego_nickname');
    expect(usedIn).toBeEmptyDOMElement();
  });

  it('prints the interview’s dynamic attributes, with their options and the stage whose skip logic uses them', () => {
    renderCodebook();
    const interview = within(section('interview'));
    expect(
      interview.getByRole('heading', { level: 1, name: 'Interview' }),
    ).toBeVisible();
    expect(interview.getByText('First wave')).toBeVisible();
    expect(interview.getByText('First wave or Later wave')).toBeVisible();
    expect(interview.getByRole('link', { name: 'Welcome' })).toHaveAttribute(
      'href',
      `#stage-${testId('stage/welcome')}`,
    );
    // The interview has no attributes of its own to list.
    expect(
      interview.queryByText('No attributes to display.'),
    ).not.toBeInTheDocument();
  });

  it('has no section and no contents entry for an interview without dynamic attributes', () => {
    const codebook = renderSummary(<Codebook />);
    expect(codebook.container.querySelector('#interview')).toBeNull();
    codebook.unmount();
    const contents = renderSummary(<Contents />);
    expect(contents.container.querySelector('a[href="#interview"]')).toBeNull();
    contents.unmount();

    renderSummary(<Contents />, textProtocol);
    expect(screen.getByRole('link', { name: 'Interview' })).toHaveAttribute(
      'href',
      '#interview',
    );
  });

  it('names the label or dynamic attribute that uses an attribute in Used In', () => {
    renderCodebook();
    expect(usedInCell(NICKNAME)).toHaveTextContent(
      'Used in the label of “Person”',
    );
    expect(usedInCell(SHY)).toHaveTextContent('Used in the label of “Person”');
    expect(usedInCell(EGO_NICKNAME)).toHaveTextContent(
      'Used in the ego’s dynamic attribute “greeting”',
    );
  });
});
