import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import CheckboxGroupField from '@codaco/fresco-ui/form/fields/CheckboxGroup';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Form from '@codaco/fresco-ui/form/Form';
import {
  asEntityAttributeReference,
  dynamicValueNameFor,
  fieldBlockMarkdown,
  type FormField,
  type Label,
  type NodeDefinition,
  optionCaseKey,
  type Stage,
} from '@codaco/protocol-validation';
import { formOf, nodeTypeFixture } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { StageDynamicValues } from '../../dynamicValues/DynamicValueScope';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import protocol from '../../store/modules/protocol';
import session from '../../store/modules/session';
import ui from '../../store/modules/ui';
import useProtocolForm from '../useProtocolForm';

// How many times a form's dynamic value scope is drawn, so that a test can
// tell whether the form puts its fields in one.
const formScopes = vi.hoisted(() => ({ drawn: 0 }));
vi.mock('../../dynamicValues/FormDynamicValues', async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import('../../dynamicValues/FormDynamicValues')
    >();
  return {
    ...actual,
    FormDynamicValues: (
      props: Parameters<typeof actual.FormDynamicValues>[0],
    ) => {
      formScopes.drawn += 1;
      return createElement(actual.FormDynamicValues, props);
    },
  };
});

const NODE_TYPE = testTypeId('person');
const KNOWS = testTypeId('knows');
const PLACE_TYPE = testTypeId('place');
const NAME = testVariableId('name');
const CLOSE = testVariableId('close');
const NOTE = testVariableId('note');
const KINDS = testVariableId('kinds');
const EDGE_NOTE = testVariableId('edge-note');
const EDGE_CLOSENESS = testVariableId('edge-closeness');
const AUNT = testId('option aunt');
const COUSIN = testId('option cousin');

/** The names text gives the values it shows. */
const NAMES = {
  name: dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: NAME,
  }),
  close: dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: CLOSE,
  }),
  kinds: dynamicValueNameFor({
    kind: 'attribute',
    role: 'node',
    variableId: KINDS,
  }),
  label: dynamicValueNameFor({ kind: 'label', role: 'node' }),
  from: dynamicValueNameFor({ kind: 'label', role: 'edgeFrom' }),
  to: dynamicValueNameFor({ kind: 'label', role: 'edgeTo' }),
  closeness: dynamicValueNameFor({
    kind: 'attribute',
    role: 'edge',
    variableId: EDGE_CLOSENESS,
  }),
};

/** A stage whose form's field is captioned `prompt`. */
const stageShowing = (prompt: string) =>
  ({
    id: 'stage',
    type: 'NameGenerator',
    label: 'People',
    subject: { entity: 'node', types: [NODE_TYPE] },
    form: formOf([
      {
        id: testId('field-L97'),
        variable: asEntityAttributeReference(NOTE),
        prompt: { en: prompt },
      },
    ]),
    prompts: [{ id: 'prompt', text: { en: 'Who?' } }],
  }) as unknown as Stage;

function renderForm(
  options: Pick<
    Parameters<typeof useProtocolForm>[0],
    'precedingVariables' | 'newEntityAttributes' | 'labelNode'
  >,
  prompt: string,
  /** The node type's own Label, where the test gives it one. */
  label?: Label,
  /** The node type's dynamic attributes, where the test gives it some. */
  dynamicAttributes?: NodeDefinition['dynamicAttributes'],
) {
  const stage = stageShowing(prompt);
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [],
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          node: {
            [NODE_TYPE]: {
              ...nodeTypeFixture({ name: 'person' }),
              ...(label === undefined ? {} : { label }),
              ...(dynamicAttributes === undefined ? {} : { dynamicAttributes }),
              variables: {
                [NAME]: { name: 'name', type: 'text', component: 'Text' },
                [CLOSE]: { name: 'close', type: 'boolean' },
                [NOTE]: { name: 'note', type: 'text', component: 'Text' },
                [KINDS]: {
                  name: 'kinds',
                  type: 'categorical',
                  component: 'CheckboxGroup',
                  options: [
                    { id: AUNT, value: 'aunt', label: { en: 'Aunt' } },
                    { id: COUSIN, value: 'cousin', label: { en: 'Cousin' } },
                  ],
                },
              },
            },
          },
          edge: {},
          ego: { variables: {} },
        },
        stages: [stage],
      } as never,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false }),
  });

  const { form } = stage as unknown as {
    form: ReturnType<typeof formOf<FormField>>;
  };

  function PersonFields() {
    const { formContent } = useProtocolForm({ form, ...options });
    return (
      <>
        {/* A control the interface asks before the protocol's fields. */}
        <Field
          component={InputField}
          name={NAME}
          nameMode="opaque"
          label="Their name"
        />
        {/* A categorical one, stored as an array of the options chosen. */}
        <Field
          component={CheckboxGroupField}
          name={KINDS}
          nameMode="opaque"
          label="How they are related"
          options={[
            { value: 'aunt', label: 'Aunt' },
            { value: 'cousin', label: 'Cousin' },
          ]}
        />
        {formContent}
      </>
    );
  }

  render(
    <TestProtocolLocalization>
      <Provider store={store}>
        <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
          <StageDynamicValues stage={stage}>
            <Form onSubmit={() => ({ success: true })}>
              <PersonFields />
            </Form>
          </StageDynamicValues>
        </CurrentStepProvider>
      </Provider>
    </TestProtocolLocalization>,
  );
}

describe('useProtocolForm dynamic values', () => {
  it('leaves the fields of a stage whose text shows no values out of a dynamic value scope', () => {
    formScopes.drawn = 0;
    renderForm({ precedingVariables: [NAME] }, 'About them');
    expect(screen.getByText('About them')).toBeInTheDocument();
    expect(formScopes.drawn).toBe(0);

    // The same form on a stage whose text shows a value is in one.
    renderForm(
      { precedingVariables: [NAME] },
      `{${NAMES.name}, select, missing {About someone} other {About {${NAMES.name}}}}`,
    );
    expect(screen.getByText('About someone')).toBeInTheDocument();
    expect(formScopes.drawn).toBeGreaterThan(0);
  });

  it("shows the answer to a control the interface asks before the form's fields", () => {
    renderForm(
      { precedingVariables: [NAME] },
      `{${NAMES.name}, select, missing {About them} other {About {${NAMES.name}}}}`,
    );
    expect(screen.getByText('About them')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
      target: { value: 'Ada' },
    });
    const value = screen.getByText('Ada', { selector: 'bdi' });
    expect(value.closest('[data-dynamic-value]')).not.toBeNull();
  });

  it('names the node being created by its label as it is typed', () => {
    renderForm({ precedingVariables: [NAME] }, `How old is {${NAMES.label}}?`);
    // With no name yet, the node has the number it will have among its
    // type: the first.
    expect(
      screen.getByText('Node 1', { selector: 'bdi' }).closest('label'),
    ).toHaveTextContent(/^How old is Node 1/);

    fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
      target: { value: 'Ada' },
    });
    expect(
      screen.getByText('Ada', { selector: 'bdi' }).closest('label'),
    ).toHaveTextContent(/^How old is Ada/);
    expect(screen.queryByText('Node 1', { selector: 'bdi' })).toBeNull();
  });

  it('names the node by the interface’s own label in place of its type’s Label, from every answer as it is given', () => {
    const labelNode = vi.fn((attributes: Readonly<Record<string, unknown>>) => {
      const kinds = attributes[KINDS];
      return Array.isArray(kinds) && kinds.length > 0
        ? `Their ${kinds.join(' and ')}`
        : 'Their relative';
    });
    renderForm(
      { precedingVariables: [NAME, KINDS], labelNode },
      `How old is {${NAMES.label}}?`,
    );
    const shownLabel = () =>
      screen
        .getByText(/^How old is/)
        .closest('label')
        ?.querySelector('[data-dynamic-value] bdi')?.textContent;
    // Not the number its type's Label gives a node with no name.
    expect(shownLabel()).toBe('Their relative');
    expect(screen.queryByText('Node 1', { selector: 'bdi' })).toBeNull();

    // Nor its name, which its type's Label would show.
    fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
      target: { value: 'Ada' },
    });
    expect(shownLabel()).toBe('Their relative');
    // With which of the form's questions hold an answer, so that one typed
    // to match a stored value can be told from it.
    expect(labelNode).toHaveBeenLastCalledWith(
      expect.objectContaining({ [NAME]: 'Ada' }),
      expect.objectContaining({ [NAME]: true }),
    );

    // A categorical answer reaches it as it is given, as the array it is
    // stored as.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Aunt' }));
    expect(shownLabel()).toBe('Their aunt');
    expect(labelNode).toHaveBeenLastCalledWith(
      expect.objectContaining({ [NAME]: 'Ada', [KINDS]: ['aunt'] }),
      expect.objectContaining({ [NAME]: true, [KINDS]: true }),
    );
  });

  // A node type's own Label can choose by any of the node's attributes, so
  // the node the form labels has to carry every answer, not only the text
  // the starting Label shows.
  it('labels the node being created by its own label, from an answer that is a list of options', () => {
    renderForm(
      { precedingVariables: [KINDS] },
      `How old is {${NAMES.label}}?`,
      {
        en: `{${NAMES.kinds}, select, missing {Someone} ${optionCaseKey(AUNT)} {An aunt} other {Someone}}`,
      },
    );
    expect(
      screen.getByText('Someone', { selector: 'bdi' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Aunt' }));
    expect(
      screen.getByText('An aunt', { selector: 'bdi' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Someone', { selector: 'bdi' })).toBeNull();
  });

  it('shows a dynamic attribute of the node being created, from the answers so far', () => {
    const CALLED = testId('dynamic called');
    const called = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: CALLED,
    });
    renderForm(
      { precedingVariables: [NAME] },
      `Called {${called}, select, missing {nothing yet} other {{${called}}}}`,
      undefined,
      {
        [CALLED]: {
          name: 'called',
          type: 'text',
          value: { value: NAMES.name },
        },
      },
    );
    expect(screen.getByText('Called nothing yet')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
      target: { value: 'Ada' },
    });
    expect(
      screen.getByText('Ada', { selector: 'bdi' }).closest('label'),
    ).toHaveTextContent(/^Called Ada/);
  });

  it('shows what a new person will be created with', () => {
    renderForm(
      { newEntityAttributes: { [CLOSE]: true } },
      `{${NAMES.close}, select, missing {Anyone} true {Someone close} other {Someone}}`,
    );
    expect(screen.getByText('Someone close')).toBeInTheDocument();
  });
});

describe('useProtocolForm dynamic values on an edge form', () => {
  function renderEdgeForm(
    prompt: string,
    edgeAttributes: object = {},
    edgeId = 'e1',
    functions: object = {},
  ) {
    const form = formOf<FormField>([
      {
        id: testId('field-1'),
        variable: asEntityAttributeReference(EDGE_NOTE),
        prompt: { en: prompt },
      },
    ]);
    const edgeStage = {
      id: 'edges',
      type: 'AlterEdgeForm',
      label: 'Ties',
      subject: { entity: 'edge', type: KNOWS },
      form,
      functions,
    } as unknown as Stage;
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 's',
          promptIndex: 0,
          network: {
            nodes: [
              {
                [entityPrimaryKeyProperty]: 'n1',
                type: NODE_TYPE,
                [entityAttributesProperty]: { [NAME]: 'Ada' },
              },
              {
                [entityPrimaryKeyProperty]: 'n2',
                type: NODE_TYPE,
                [entityAttributesProperty]: {},
              },
              {
                [entityPrimaryKeyProperty]: 'p1',
                type: PLACE_TYPE,
                [entityAttributesProperty]: { [NAME]: 'Harbour' },
              },
            ],
            edges: [
              {
                [entityPrimaryKeyProperty]: 'e1',
                type: KNOWS,
                from: 'n1',
                to: 'n2',
                [entityAttributesProperty]: edgeAttributes,
              },
              {
                [entityPrimaryKeyProperty]: 'e2',
                type: KNOWS,
                from: 'n1',
                to: 'p1',
                [entityAttributesProperty]: {},
              },
            ],
            ego: { [entityAttributesProperty]: {} },
          },
        } as never,
        protocol: {
          id: 'p',
          hash: 'h',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: {
            node: {
              [NODE_TYPE]: nodeTypeFixture({
                name: 'person',
                variables: {
                  [NAME]: { name: 'name', type: 'text', component: 'Text' },
                },
              }),
              // A place is labelled by a Label of its own.
              [PLACE_TYPE]: {
                ...nodeTypeFixture({
                  name: 'place',
                  variables: {
                    [NAME]: { name: 'name', type: 'text', component: 'Text' },
                  },
                }),
                label: { en: `the place {${NAMES.name}}` },
              },
            },
            edge: {
              [KNOWS]: {
                name: 'knows',
                variables: {
                  [EDGE_NOTE]: {
                    name: 'note',
                    type: 'text',
                    component: 'Text',
                  },
                  [EDGE_CLOSENESS]: {
                    name: 'closeness',
                    type: 'text',
                    component: 'Text',
                  },
                },
              },
            },
            ego: { variables: {} },
          },
          stages: [edgeStage],
        } as never,
      },
      middleware: (getDefault) => getDefault({ serializableCheck: false }),
    });

    function EdgeFields() {
      const { formContent } = useProtocolForm({
        form,
        subject: { entity: 'edge', type: KNOWS },
        currentEntityId: edgeId,
      });
      return <>{formContent}</>;
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            <StageDynamicValues stage={edgeStage}>
              <Form onSubmit={() => ({ success: true })}>
                <EdgeFields />
              </Form>
            </StageDynamicValues>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );
  }

  it('names both nodes the edge joins by their labels', () => {
    renderEdgeForm(`How did {${NAMES.from}} meet {${NAMES.to}}?`);

    // The second node has no name, so it has its number among its type.
    expect(
      screen.getByText('Ada', { selector: 'bdi' }).closest('label'),
    ).toHaveTextContent(/^How did Ada.* meet Node 2/);
    expect(screen.getByText('Node 2', { selector: 'bdi' })).toBeInTheDocument();
  });

  it('names each node the edge joins by the Label of its own type', () => {
    renderEdgeForm(`How did {${NAMES.from}} meet {${NAMES.to}}?`, {}, 'e2');
    expect(
      screen.getByText('Ada', { selector: 'bdi' }).closest('label'),
    ).toHaveTextContent(/^How did Ada.* meet the place Harbour\?$/);
  });

  it('reads the functions of the nodes that the edge joins', () => {
    const FIND_NAME = testId('function find name of first node');
    const SECOND_NUMBER = testId('function number of second node');
    renderEdgeForm(
      `First: {${dynamicValueNameFor({ kind: 'function', id: FIND_NAME })}}, second: {${dynamicValueNameFor({ kind: 'function', id: SECOND_NUMBER })}}`,
      {},
      'e1',
      {
        [FIND_NAME]: {
          function: 'findAttribute',
          about: 'edgeFrom',
          search: { text: 'name' },
        },
        [SECOND_NUMBER]: { function: 'nodeNumber', about: 'edgeTo' },
      },
    );

    expect(
      screen.getByText('Ada', { selector: 'bdi' }).closest('label'),
    ).toHaveTextContent(/^First: Ada, second: 2/);
  });

  it('shows an attribute of the edge the form is about', () => {
    renderEdgeForm(
      `{${NAMES.closeness}, select, missing {How close?} other {Closeness: {${NAMES.closeness}}}}`,
      { [EDGE_CLOSENESS]: 'EDGE_SENTINEL' },
    );

    const value = screen.getByText('EDGE_SENTINEL', { selector: 'bdi' });
    expect(value.closest('[data-dynamic-value]')).not.toBeNull();
    expect(value.closest('label')).toHaveTextContent(
      /^Closeness: EDGE_SENTINEL/,
    );
    expect(screen.queryByText('How close?')).toBeNull();
  });
});

describe('useProtocolForm dynamic values on a form whose logic hides a field', () => {
  const NAME_FIELD = testId('field name');
  const NOTE_FIELD = testId('field note');
  const HAS_NAME = testId('condition has a name');
  const IS_NAMED = testId('is named');
  const isNamed = dynamicValueNameFor({
    kind: 'dynamicAttribute',
    id: IS_NAMED,
    role: 'node',
  });

  /**
   * A form that asks for the node's name only while "Aunt" is checked (in a
   * control the interface asks before the form), and then a question that
   * shows the node's label.
   */
  function renderHidingForm({
    ownLabel,
    labelNode,
    storedName,
    showsName,
    stageLogic,
  }: {
    /** The node type's own Label, and what it reads. */
    ownLabel?: Pick<
      NodeDefinition,
      'label' | 'dynamicAttributes' | 'conditions'
    >;
    labelNode?: Parameters<typeof useProtocolForm>[0]['labelNode'];
    /** Edits a stored node with this name, in place of adding one. */
    storedName?: string;
    /** The logic that shows the name's question, in place of "Aunt". */
    showsName?: (nameField: string) => string;
    /** The stage's conditions and functions, which `showsName` may read. */
    stageLogic?: Readonly<Record<string, unknown>>;
  } = {}) {
    const nameQuestion = fieldBlockMarkdown(NAME_FIELD);
    const form = {
      content: {
        en: [
          showsName === undefined
            ? `{${NAMES.kinds}, select, missing {} ${optionCaseKey(AUNT)} {${nameQuestion}} other {}}`
            : showsName(nameQuestion),
          fieldBlockMarkdown(NOTE_FIELD),
        ].join('\n\n'),
      },
      fields: [
        {
          id: NAME_FIELD,
          variable: asEntityAttributeReference(NAME),
          prompt: { en: 'Their name' },
        },
        {
          id: NOTE_FIELD,
          variable: asEntityAttributeReference(NOTE),
          // The label, then the name itself, as a value.
          prompt: { en: `How old is {${NAMES.label}}{${NAMES.name}}?` },
        },
      ],
    } as unknown as ReturnType<typeof formOf<FormField>>;
    const stage = {
      id: 'stage',
      type: 'NameGenerator',
      label: 'People',
      subject: { entity: 'node', types: [NODE_TYPE] },
      form,
      prompts: [{ id: 'prompt', text: { en: 'Who?' } }],
      ...stageLogic,
    } as unknown as Stage;
    const store = configureStore({
      reducer: { session, protocol, ui },
      preloadedState: {
        session: {
          id: 's',
          promptIndex: 0,
          network: {
            nodes:
              storedName === undefined
                ? []
                : [
                    {
                      [entityPrimaryKeyProperty]: 'stored',
                      type: NODE_TYPE,
                      [entityAttributesProperty]: { [NAME]: storedName },
                    },
                  ],
            edges: [],
            ego: { [entityAttributesProperty]: {} },
          },
        } as never,
        protocol: {
          id: 'p',
          hash: 'h',
          schemaVersion: 9,
          localization: { defaultLocale: 'en', locales: ['en'] },
          codebook: {
            node: {
              [NODE_TYPE]: {
                ...nodeTypeFixture({ name: 'person' }),
                ...ownLabel,
                variables: {
                  [NAME]: { name: 'name', type: 'text', component: 'Text' },
                  [NOTE]: { name: 'note', type: 'text', component: 'Text' },
                  [KINDS]: {
                    name: 'kinds',
                    type: 'categorical',
                    component: 'CheckboxGroup',
                    options: [
                      { id: AUNT, value: 'aunt', label: { en: 'Aunt' } },
                      { id: COUSIN, value: 'cousin', label: { en: 'Cousin' } },
                    ],
                  },
                },
              },
            },
            edge: {},
            ego: { variables: {} },
          },
          stages: [stage],
        } as never,
      },
      middleware: (getDefault) => getDefault({ serializableCheck: false }),
    });

    function HidingFields() {
      const { formContent } = useProtocolForm({
        form,
        precedingVariables: [KINDS],
        ...(labelNode !== undefined && { labelNode }),
        ...(storedName !== undefined && { currentEntityId: 'stored' }),
      });
      return (
        <>
          <Field
            component={CheckboxGroupField}
            name={KINDS}
            nameMode="opaque"
            label="How they are related"
            options={[
              { value: 'aunt', label: 'Aunt' },
              { value: 'cousin', label: 'Cousin' },
            ]}
          />
          {formContent}
        </>
      );
    }

    render(
      <TestProtocolLocalization>
        <Provider store={store}>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            <StageDynamicValues stage={stage}>
              <Form onSubmit={() => ({ success: true })}>
                <HidingFields />
              </Form>
            </StageDynamicValues>
          </CurrentStepProvider>
        </Provider>
      </TestProtocolLocalization>,
    );
  }

  const question = () => screen.getByText(/^How old is/).closest('label');

  /**
   * Checks "Aunt", names the node Ada, then unchecks "Aunt": the label, and
   * the name shown after it, while the name's question is shown and once it
   * is hidden.
   */
  const nameThenHide = (labelWhileShown: string, labelWhenHidden: string) => {
    fireEvent.click(screen.getByRole('checkbox', { name: 'Aunt' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
      target: { value: 'Ada' },
    });
    expect(question()).toHaveTextContent(`How old is ${labelWhileShown}Ada?`);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Aunt' }));
    expect(screen.queryByRole('textbox', { name: 'Their name' })).toBeNull();
    expect(question()).toHaveTextContent(`How old is ${labelWhenHidden}?`);
  };

  it('labels the node without the answer to a question that logic hides', () => {
    renderHidingForm();
    nameThenHide('Ada', 'Node 1');
  });

  it('chooses the wording of the node type’s own label without the answer to a question that logic hides', () => {
    renderHidingForm({
      ownLabel: {
        label: {
          en: `{${isNamed}, select, true {someone named} other {someone unnamed}}`,
        },
        conditions: {
          [HAS_NAME]: {
            about: 'node',
            rules: [
              {
                type: 'node',
                id: testId('rule has a name'),
                options: {
                  type: NODE_TYPE,
                  attribute: asEntityAttributeReference(NAME),
                  operator: 'EXISTS',
                },
              },
            ],
          },
        },
        dynamicAttributes: {
          [IS_NAMED]: {
            name: 'is named',
            type: 'boolean',
            conditionId: HAS_NAME,
          },
        },
      },
    });
    nameThenHide('someone named', 'someone unnamed');
  });

  it('gives the interface’s own label the answers as the form shows them, with a hidden question’s answer as none', () => {
    const labelNode = vi.fn(
      (
        attributes: Readonly<Record<string, unknown>>,
        answered: Readonly<Record<string, boolean>>,
      ) => {
        const name = attributes[NAME];
        // Answered, so a name that is stored is not shown in its place.
        if (!answered[NAME]) return 'Stored name';
        return typeof name === 'string' ? name : 'Their relative';
      },
    );
    renderHidingForm({ labelNode });
    nameThenHide('Ada', 'Their relative');
    expect(labelNode).toHaveBeenLastCalledWith(
      expect.not.objectContaining({ [NAME]: expect.anything() }),
      expect.objectContaining({ [NAME]: true }),
    );
  });

  // The node's label is worked out from the form's shown answers, so its
  // logic cannot read the label first; it reads it as present, as the node
  // always has one while the form is on screen.
  it('reads the node’s label as present, so a question shown only while the node has a label keeps its answer', () => {
    renderHidingForm({
      showsName: (nameQuestion) =>
        `{${NAMES.label}, select, missing {} other {${nameQuestion}}}`,
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
      target: { value: 'Ada' },
    });
    expect(question()).toHaveTextContent('How old is AdaAda?');
  });

  it('labels a stored node without its stored answer to a question that logic hides', () => {
    const labelNode = vi.fn(
      (
        attributes: Readonly<Record<string, unknown>>,
        answered: Readonly<Record<string, boolean>>,
      ) => {
        // As a Family Pedigree does: an unanswered name is the stored one.
        if (!answered[NAME]) return 'Stored name';
        const name = attributes[NAME];
        return typeof name === 'string' ? name : 'Their relative';
      },
    );
    renderHidingForm({ labelNode, storedName: 'Ada' });
    expect(screen.queryByRole('textbox', { name: 'Their name' })).toBeNull();
    expect(question()).toHaveTextContent('How old is Their relative?');
  });

  it('labels a stored node by its type’s Label without its stored answer to a question that logic hides', () => {
    renderHidingForm({ storedName: 'Ada' });
    expect(screen.queryByRole('textbox', { name: 'Their name' })).toBeNull();
    expect(question()).toHaveTextContent('How old is Node 1?');
  });

  // The interview gives a node that the form is adding the next Node number
  // of its type, both when it works out which fields the form shows and when
  // it shows them, so the two always agree.
  describe('for a question shown only while the node has a Node number', () => {
    const NUMBERED = testId('numbered');
    const NODE_NUMBER = testId('node number');
    const stageLogic = {
      functions: { [NODE_NUMBER]: { function: 'nodeNumber', about: 'node' } },
      conditions: {
        [NUMBERED]: {
          rules: [
            {
              type: 'function',
              id: testId('numbered rule'),
              options: {
                function: NODE_NUMBER,
                operator: 'GREATER_THAN',
                value: 0,
              },
            },
          ],
        },
      },
    };
    const showsName = (nameQuestion: string) =>
      `{${dynamicValueNameFor({ kind: 'condition', conditionId: NUMBERED })}, select, true {${nameQuestion}} other {}}`;

    it('shows the answer to that question as it is typed for a node being added', () => {
      renderHidingForm({ stageLogic, showsName });
      fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
        target: { value: 'Ada' },
      });
      expect(question()).toHaveTextContent('How old is AdaAda?');
    });

    it('shows that question for a node being added that the interface labels itself', () => {
      renderHidingForm({
        stageLogic,
        showsName,
        labelNode: (attributes) => {
          const name = attributes[NAME];
          return typeof name === 'string' ? name : 'Their relative';
        },
      });
      fireEvent.change(screen.getByRole('textbox', { name: 'Their name' }), {
        target: { value: 'Ada' },
      });
      expect(question()).toHaveTextContent('How old is AdaAda?');
    });
  });
});
