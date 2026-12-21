import { describe, expect, it } from 'vitest';

import type { FieldValue } from '@codaco/fresco-ui/form/Field/types';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import { todayYmd } from '@codaco/fresco-ui/form/utils/ymd';
import { makeValidationFunction } from '@codaco/fresco-ui/form/validation/helpers';
import { generateNetwork } from '@codaco/protocol-utilities';
import {
  asEntityAttributeReference,
  type Codebook,
  type Stage,
  type ResolvedSubject,
  type Variable,
  type VariableOptions,
  type Variables,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import { validateNetworkAgainstEndpointRules } from '@codaco/protocol-validation/edge-type-rules';
import {
  formOf,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { buildDatePickerBoundProps } from '../buildDatePickerBoundProps';
import { buildFieldValidationProps } from '../buildFieldValidationProps';

/** The protocols here are written in English alone: forms are read in it. */
const ENGLISH_FORMS = {
  formLanguage: 'en',
  localization: { defaultLocale: 'en', locales: ['en'] },
};

const PERSON = testTypeId('person');
const TOKEN = testTypeId('token');
const FRIEND = testTypeId('friend');
const BINNED = testTypeId('binned');
const ROSTER_PERSON = testTypeId('rosterPerson');
const ROSTER_PINNED = testTypeId('rosterPinned');
const NARROW = testTypeId('narrow');
const FORMATTED = testTypeId('formatted');
const ROSTER_YEAR = testVariableId('rosterYear');
const PINNED_AGE = testVariableId('pinnedAge');

/**
 * Pinned so generation and validation resolve RelativeDatePicker windows
 * against the same day: the generator reads `config.today` and useProtocolForm
 * reads `todayYmd()`, which are two clock reads that could straddle midnight.
 */
const today = todayYmd();

/**
 * Every network these tests generate must also keep its edges within the
 * codebook's edge type rules: no self-loops, no duplicate edges, and only the
 * endpoint types each edge type allows.
 */
function generateEndpointConformingNetwork(
  params: Parameters<typeof generateNetwork>[0],
) {
  const result = generateNetwork(params);
  expect(
    validateNetworkAgainstEndpointRules(result.network, params.codebook),
  ).toEqual([]);
  return result;
}

/**
 * The schema's own constructor for the branded string a variable-reference rule
 * carries. Aliased because the fixtures below use it on every such rule.
 */
const ref = (label: string) =>
  asEntityAttributeReference(testVariableId(label));

/** A fixture's variables, keyed by the test id of each readable key. */
function keyedVariables(variables: Variables): Variables {
  return Object.fromEntries(
    Object.entries(variables).map(([label, variable]) => [
      testVariableId(label),
      variable,
    ]),
  );
}

/**
 * The interview seeds its form store from entity attributes with
 * `value ?? undefined` (NodeForm, SlidesForm, EgoForm), because FieldValue has
 * no null member. Mirrored here so the validators see the values a rendered
 * form would hold.
 */
function toFormValues(
  attributes: Record<string, VariableValue>,
): Record<string, FieldValue> {
  return Object.fromEntries(
    Object.entries(attributes).map(([key, value]): [string, FieldValue] => [
      key,
      value ?? undefined,
    ]),
  );
}

/**
 * Push one attribute value through the validator stack useProtocolForm builds,
 * with the context the interview supplies.
 */
async function validateAttribute(options: {
  codebook: Codebook;
  network: NcNetwork;
  subject: ResolvedSubject;
  variableId: string;
  variable: Variable;
  formValues: Record<string, FieldValue>;
  currentEntityId?: string;
}): Promise<string[]> {
  const { codebook, network, subject, variableId, variable, formValues } =
    options;
  const validation = 'validation' in variable ? variable.validation : undefined;

  const validationContext: ValidationContext = {
    codebook,
    network,
    stageSubject: subject,
    ...(options.currentEntityId !== undefined
      ? { currentEntityId: options.currentEntityId }
      : {}),
  };

  const props: Record<string, unknown> = {
    ...buildFieldValidationProps(
      {
        type: variable.type,
        variable: variableId,
        ...(validation !== undefined ? { validation } : {}),
      },
      // The protocols here are written in English alone.
      (text) => text.en ?? '',
    ),
    // useProtocolForm turns a datetime variable's picker parameters into
    // min/max validators — absolute for DatePicker, anchor-relative for
    // RelativeDatePicker. Those are the only validators that bound a date, so
    // a conformance check that omitted them would leave every generated date
    // unchecked. `variable` is a union where non-datetime members don't
    // declare `component`/`parameters` at all, hence the `in` guards.
    ...buildDatePickerBoundProps({
      component: 'component' in variable ? variable.component : undefined,
      parameters: 'parameters' in variable ? variable.parameters : undefined,
    }),
    validationContext,
  };

  const result = await makeValidationFunction(props)(formValues).safeParseAsync(
    formValues[variableId],
  );

  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
}

/**
 * The variables a protocol puts inside a rendered form field, keyed by node or
 * edge type.
 *
 * A validation rule is a form-field mechanism: the interview enforces one only
 * where `useProtocolForm` builds a field for the variable. Interaction-driven
 * stages write attributes without a field — a binning stage assigns its prompt
 * variable by drag, a Sociogram writes a position in its layout by drop — so this set
 * is what a conformance assertion is entitled to check.
 */
type FormScope = {
  ego: Set<string>;
  node: Map<string, Set<string>>;
  edge: Map<string, Set<string>>;
};

function addScopedVariables(
  scoped: Map<string, Set<string>>,
  type: string,
  variables: string[],
): void {
  const forType = scoped.get(type) ?? new Set<string>();
  for (const variable of variables) forType.add(variable);
  scoped.set(type, forType);
}

function collectFormScope(stageList: Stage[]): FormScope {
  const scope: FormScope = { ego: new Set(), node: new Map(), edge: new Map() };

  for (const stage of stageList) {
    // NetworkComposer keeps its field lists in its entries rather than under
    // a `form` key: one per node entry, one per drawable edge type.
    if (stage.type === 'NetworkComposer') {
      for (const entry of stage.nodes) {
        addScopedVariables(
          scope.node,
          entry.subject.type,
          (entry.form?.fields ?? []).map((field) => field.variable),
        );
      }
      for (const edge of stage.edges ?? []) {
        addScopedVariables(
          scope.edge,
          edge.subject.type,
          (edge.form?.fields ?? []).map((field) => field.variable),
        );
      }
      continue;
    }

    if (!('form' in stage) || !stage.form) continue;
    const variables = stage.form.fields.map((field) => field.variable);

    if (stage.type === 'EgoForm') {
      for (const variable of variables) scope.ego.add(variable);
      continue;
    }

    if (stage.subject.entity === 'node') {
      for (const nodeType of stage.subject.types) {
        addScopedVariables(scope.node, nodeType, variables);
      }
    } else {
      addScopedVariables(scope.edge, stage.subject.type, variables);
    }
  }

  return scope;
}

/**
 * Node and edge subject types the form-scope guard confirms are validated,
 * but that produced zero entities in a generated network. Scope alone can't
 * see this: a type nothing was generated for never reaches `checkEntity`, so
 * it would pass the scope check while contributing nothing to the proof.
 *
 * Ego is not checked here — the network schema always carries exactly one
 * ego entity, so it has no "zero generated" case to guard against.
 */
function emptyFixtureEntityTypes(
  scope: FormScope,
  network: NcNetwork,
): string[] {
  const empty: string[] = [];

  for (const type of scope.node.keys()) {
    if (!network.nodes.some((node) => node.type === type)) {
      empty.push(`node(${type})`);
    }
  }

  for (const type of scope.edge.keys()) {
    if (!network.edges.some((edge) => edge.type === type)) {
      empty.push(`edge(${type})`);
    }
  }

  return empty;
}

/**
 * Every form-rendered ego, node and edge attribute in the network, validated
 * against its codebook variable. Collects the whole list rather than throwing
 * on the first failure, so one run reports every problem.
 */
async function collectFailures(
  codebook: Codebook,
  network: NcNetwork,
  stageList: Stage[],
): Promise<string[]> {
  const scope = collectFormScope(stageList);
  const failures: string[] = [];

  const checkEntity = async (
    subject: ResolvedSubject,
    variables: Variables,
    scoped: Set<string> | undefined,
    attributes: Record<string, VariableValue>,
    label: string,
    currentEntityId?: string,
  ): Promise<void> => {
    if (scoped === undefined) return;

    const formValues = toFormValues(attributes);

    for (const [variableId, variable] of Object.entries(variables)) {
      if (!scoped.has(variableId)) continue;

      const messages = await validateAttribute({
        codebook,
        network,
        subject,
        variableId,
        variable,
        formValues,
        ...(currentEntityId !== undefined ? { currentEntityId } : {}),
      });
      failures.push(
        ...messages.map((message) => `${label}.${variable.name}: ${message}`),
      );
    }
  };

  await checkEntity(
    { entity: 'ego' },
    codebook.ego?.variables ?? {},
    scope.ego,
    network.ego[entityAttributesProperty],
    'ego',
  );

  for (const node of network.nodes) {
    await checkEntity(
      { entity: 'node', type: node.type },
      codebook.node?.[node.type]?.variables ?? {},
      scope.node.get(node.type),
      node[entityAttributesProperty],
      `node(${node.type})`,
      node[entityPrimaryKeyProperty],
    );
  }

  for (const edge of network.edges) {
    await checkEntity(
      { entity: 'edge', type: edge.type },
      codebook.edge?.[edge.type]?.variables ?? {},
      scope.edge.get(edge.type),
      edge[entityAttributesProperty],
      `edge(${edge.type})`,
      edge[entityPrimaryKeyProperty],
    );
  }

  return failures;
}

/**
 * Form fields for every variable a form can render. Location variables have
 * no participant-facing control, so no form lists them.
 */
function formFields(variables: Variables): { id: string; variable: string }[] {
  return Object.entries(variables)
    .filter(([, variable]) => variable.type !== 'location')
    .map(([variableId]) => ({
      id: testId(`field ${variableId}`),
      variable: variableId,
    }));
}

const FOUR_OPTIONS: VariableOptions = [
  {
    id: testId('syntheticDataConformance option 1'),
    label: { en: 'Work' },
    value: 'work',
  },
  {
    id: testId('syntheticDataConformance option 2'),
    label: { en: 'Home' },
    value: 'home',
  },
  {
    id: testId('syntheticDataConformance option 3'),
    label: { en: 'School' },
    value: 'school',
  },
  {
    id: testId('syntheticDataConformance option 4'),
    label: { en: 'Sport' },
    value: 'sport',
  },
];

const THREE_OPTIONS: VariableOptions = [
  {
    id: testId('syntheticDataConformance option 5'),
    label: { en: 'Low' },
    value: 1,
  },
  {
    id: testId('syntheticDataConformance option 6'),
    label: { en: 'Mid' },
    value: 2,
  },
  {
    id: testId('syntheticDataConformance option 7'),
    label: { en: 'High' },
    value: 3,
  },
];

const FIVE_OPTIONS: VariableOptions = [
  {
    id: testId('syntheticDataConformance option 8'),
    label: { en: 'Never' },
    value: 1,
  },
  {
    id: testId('syntheticDataConformance option 9'),
    label: { en: 'Rarely' },
    value: 2,
  },
  {
    id: testId('syntheticDataConformance option 10'),
    label: { en: 'Sometimes' },
    value: 3,
  },
  {
    id: testId('syntheticDataConformance option 11'),
    label: { en: 'Often' },
    value: 4,
  },
  {
    id: testId('syntheticDataConformance option 12'),
    label: { en: 'Always' },
    value: 5,
  },
];

const MONTH_PARAMETERS = {
  type: 'month',
  min: '1950-01-01',
  max: '2005-12-31',
} as const;

/**
 * Every (variable type, validation rule) pair the ego entity may legally
 * declare, per the per-type `.pick()` lists in
 * `protocol-validation/src/schemas/9/variables/variable.ts`. Ego cannot declare
 * `unique`, which the node fixtures below cover instead.
 */
const egoVariables: Variables = keyedVariables({
  egoName: {
    name: 'Name',
    type: 'text',
    component: 'Text',
    validation: { required: true, minLength: 3, maxLength: 12 },
  },
  egoAlias: {
    name: 'Alias',
    type: 'text',
    component: 'Text',
    validation: { required: true, differentFrom: ref('egoName') },
  },
  // A length budget shorter than most of the words the generator draws from,
  // so a broken length fit shows up here rather than depending on which names
  // a seed happens to produce.
  egoInitials: {
    name: 'Initials',
    type: 'text',
    component: 'Text',
    validation: { required: true, minLength: 2, maxLength: 4 },
  },
  egoCode: {
    name: 'Code',
    type: 'text',
    component: 'Text',
    validation: { required: true, minLength: 8, maxLength: 8 },
  },
  egoCodeConfirm: {
    name: 'Confirm code',
    type: 'text',
    component: 'TextArea',
    validation: {
      required: true,
      minLength: 8,
      maxLength: 8,
      sameAs: ref('egoCode'),
    },
  },

  egoAge: {
    name: 'Age',
    type: 'number',
    component: 'Number',
    validation: { required: true, minValue: 18, maxValue: 65 },
  },
  egoAgeCopy: {
    name: 'Age again',
    type: 'number',
    validation: { minValue: 18, maxValue: 65, sameAs: ref('egoAge') },
  },
  egoYearsAtAddress: {
    name: 'Years at address',
    type: 'number',
    validation: { minValue: 0, maxValue: 40, lessThanVariable: ref('egoAge') },
  },
  egoRetirementAge: {
    name: 'Retirement age',
    type: 'number',
    validation: {
      minValue: 40,
      maxValue: 90,
      greaterThanVariable: ref('egoAge'),
    },
  },
  egoAgeAtLeast: {
    name: 'Age at least',
    type: 'number',
    validation: {
      minValue: 0,
      maxValue: 65,
      lessThanOrEqualToVariable: ref('egoAge'),
    },
  },
  egoAgeAtMost: {
    name: 'Age at most',
    type: 'number',
    validation: {
      minValue: 18,
      maxValue: 90,
      greaterThanOrEqualToVariable: ref('egoAge'),
    },
  },
  egoOtherNumber: {
    name: 'Other number',
    type: 'number',
    validation: { minValue: 1, maxValue: 3 },
  },
  egoLuckyNumber: {
    name: 'Lucky number',
    type: 'number',
    validation: {
      minValue: 1,
      maxValue: 3,
      differentFrom: ref('egoOtherNumber'),
    },
  },

  // Scalar takes `required` and the four comparison rules, and nothing else: a
  // response is recorded on a normalised 0-1 scale, so the type declares no
  // value bounds of its own. Every rule it does accept is below.
  egoCloseness: {
    name: 'Closeness',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { required: true },
  },
  egoTrust: {
    name: 'Trust',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { greaterThanVariable: ref('egoCloseness') },
  },
  egoDoubt: {
    name: 'Doubt',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { lessThanVariable: ref('egoCloseness') },
  },
  egoHopeAtLeast: {
    name: 'Hope at least',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { greaterThanOrEqualToVariable: ref('egoCloseness') },
  },
  egoHopeAtMost: {
    name: 'Hope at most',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { lessThanOrEqualToVariable: ref('egoCloseness') },
  },

  egoBirthMonth: {
    name: 'Birth month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { required: true },
  },
  egoBirthMonthCopy: {
    name: 'Birth month again',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { sameAs: ref('egoBirthMonth') },
  },
  egoOtherMonth: {
    name: 'Other month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { differentFrom: ref('egoBirthMonth') },
  },
  egoLaterMonth: {
    name: 'Later month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { greaterThanVariable: ref('egoBirthMonth') },
  },
  egoEarlierMonth: {
    name: 'Earlier month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { lessThanVariable: ref('egoBirthMonth') },
  },
  egoMonthAtLeast: {
    name: 'Month at least',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { greaterThanOrEqualToVariable: ref('egoBirthMonth') },
  },
  egoMonthAtMost: {
    name: 'Month at most',
    type: 'datetime',
    component: 'DatePicker',
    parameters: MONTH_PARAMETERS,
    validation: { lessThanOrEqualToVariable: ref('egoBirthMonth') },
  },
  egoStartYear: {
    name: 'Start year',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'year', min: '1990-01-01', max: '2005-12-31' },
    validation: { required: true },
  },

  egoLastVisit: {
    name: 'Last visit',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 90, after: 0 },
    validation: { required: true },
  },
  egoLastVisitCopy: {
    name: 'Last visit again',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 90, after: 0 },
    validation: { sameAs: ref('egoLastVisit') },
  },
  egoOtherVisit: {
    name: 'Other visit',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 90, after: 0 },
    validation: { differentFrom: ref('egoLastVisit') },
  },
  egoFirstVisit: {
    name: 'First visit',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 365, after: 0 },
    validation: { lessThanVariable: ref('egoLastVisit') },
  },
  egoNextVisit: {
    name: 'Next visit',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 90, after: 30 },
    validation: { greaterThanVariable: ref('egoLastVisit') },
  },
  egoVisitAtLeast: {
    name: 'Visit at least',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 90, after: 30 },
    validation: { greaterThanOrEqualToVariable: ref('egoLastVisit') },
  },
  egoVisitAtMost: {
    name: 'Visit at most',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 120, after: 0 },
    validation: { lessThanOrEqualToVariable: ref('egoLastVisit') },
  },

  egoConsent: {
    name: 'Consent',
    type: 'boolean',
    component: 'Boolean',
    validation: { required: true },
  },
  egoConsentCopy: {
    name: 'Consent again',
    type: 'boolean',
    component: 'Boolean',
    validation: { sameAs: ref('egoConsent') },
  },
  egoRefused: {
    name: 'Refused',
    type: 'boolean',
    component: 'Boolean',
    validation: { differentFrom: ref('egoConsent') },
  },
  egoNotify: {
    name: 'Notify',
    type: 'boolean',
    component: 'Toggle',
    validation: { required: true },
  },
  egoNotifyCopy: {
    name: 'Notify again',
    type: 'boolean',
    component: 'Toggle',
    validation: { sameAs: ref('egoNotify') },
  },
  egoOptOut: {
    name: 'Opt out',
    type: 'boolean',
    component: 'Toggle',
    validation: { differentFrom: ref('egoNotify') },
  },

  egoBand: {
    name: 'Band',
    type: 'ordinal',
    component: 'RadioGroup',
    options: THREE_OPTIONS,
    validation: { required: true },
  },
  egoBandCopy: {
    name: 'Band again',
    type: 'ordinal',
    component: 'RadioGroup',
    options: THREE_OPTIONS,
    validation: { sameAs: ref('egoBand') },
  },
  egoOtherBand: {
    name: 'Other band',
    type: 'ordinal',
    component: 'RadioGroup',
    options: THREE_OPTIONS,
    validation: { differentFrom: ref('egoBand') },
  },
  egoFrequency: {
    name: 'Frequency',
    type: 'ordinal',
    component: 'LikertScale',
    options: FIVE_OPTIONS,
    validation: { required: true },
  },

  egoContexts: {
    name: 'Contexts',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: FOUR_OPTIONS,
    validation: { required: true, minSelected: 2, maxSelected: 3 },
  },
  egoContextsCopy: {
    name: 'Contexts again',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: FOUR_OPTIONS,
    validation: { sameAs: ref('egoContexts') },
  },
  egoOtherContexts: {
    name: 'Other contexts',
    type: 'categorical',
    component: 'ToggleButtonGroup',
    options: FOUR_OPTIONS,
    validation: { required: true, differentFrom: ref('egoContexts') },
  },
});

/**
 * `unique` for every type that accepts it and can hold six distinct values,
 * alongside the rest of the rule set on a node subject.
 */
const personVariables: Variables = keyedVariables({
  personName: {
    name: 'Person name',
    type: 'text',
    component: 'Text',
    validation: { required: true, minLength: 2, maxLength: 20 },
  },
  personTag: {
    name: 'Person tag',
    type: 'text',
    component: 'Text',
    validation: { required: true, minLength: 2, maxLength: 4 },
  },
  personCode: {
    name: 'Person code',
    type: 'text',
    component: 'Text',
    validation: { required: true, unique: true, minLength: 6, maxLength: 6 },
  },
  personCodeCopy: {
    name: 'Person code again',
    type: 'text',
    component: 'Text',
    validation: { minLength: 6, maxLength: 6, sameAs: ref('personCode') },
  },
  personNickname: {
    name: 'Person nickname',
    type: 'text',
    component: 'Text',
    validation: { required: true, differentFrom: ref('personName') },
  },
  personAge: {
    name: 'Person age',
    type: 'number',
    component: 'Number',
    validation: { required: true, unique: true, minValue: 18, maxValue: 80 },
  },
  personYearsKnown: {
    name: 'Years known',
    type: 'number',
    validation: {
      minValue: 0,
      maxValue: 60,
      lessThanVariable: ref('personAge'),
    },
  },
  personCloseness: {
    name: 'Person closeness',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { required: true },
  },
  personRegard: {
    name: 'Person regard',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { greaterThanVariable: ref('personCloseness') },
  },
  personMet: {
    name: 'Met on',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '2000-01-01', max: '2024-12-31' },
    validation: { required: true, unique: true },
  },
  personLastSeen: {
    name: 'Last seen',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: { before: 90, after: 0 },
    validation: { required: true, unique: true },
  },
  // No `before`/`after`: every other RelativeDatePicker fixture sets both
  // explicitly, which never reaches buildDatePickerBoundProps's own defaults
  // (180 days before today, 0 after). A researcher who leaves the window
  // unconfigured gets exactly this — Architect's parameter form describes
  // both as defaults rather than requiring them (see
  // apps/architect/src/components/Parameters/RelativeDatePicker.tsx) — so
  // this fixture is what most real protocols exercise.
  personDefaultVisit: {
    name: 'Person default visit',
    type: 'datetime',
    component: 'RelativeDatePicker',
    parameters: {},
    validation: { required: true },
  },
  personContexts: {
    name: 'Person contexts',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: FOUR_OPTIONS,
    validation: {
      required: true,
      unique: true,
      minSelected: 1,
      maxSelected: 3,
    },
  },
  personBand: {
    name: 'Person band',
    type: 'ordinal',
    component: 'RadioGroup',
    options: THREE_OPTIONS,
    validation: { required: true },
  },
  personPlace: {
    name: 'Person place',
    type: 'location',
  },
});

/**
 * `unique` on the types whose value space is too small for six entities:
 * boolean holds two values and this ordinal four, so the stage that creates
 * them is capped at two nodes.
 */
const tokenVariables: Variables = keyedVariables({
  tokenFlag: {
    name: 'Token flag',
    type: 'boolean',
    component: 'Boolean',
    validation: { required: true, unique: true },
  },
  tokenSwitch: {
    name: 'Token switch',
    type: 'boolean',
    component: 'Toggle',
    validation: { required: true, unique: true },
  },
  tokenRank: {
    name: 'Token rank',
    type: 'ordinal',
    component: 'RadioGroup',
    options: FOUR_OPTIONS,
    validation: { required: true, unique: true },
  },
  tokenRankCopy: {
    name: 'Token rank again',
    type: 'ordinal',
    component: 'RadioGroup',
    options: FOUR_OPTIONS,
    validation: { sameAs: ref('tokenRank') },
  },
  tokenOtherRank: {
    name: 'Token other rank',
    type: 'ordinal',
    component: 'RadioGroup',
    options: FOUR_OPTIONS,
    validation: { required: true, differentFrom: ref('tokenRank') },
  },
});

const friendVariables: Variables = keyedVariables({
  edgeLabel: {
    name: 'Edge label',
    type: 'text',
    component: 'Text',
    validation: { required: true, unique: true, minLength: 4, maxLength: 8 },
  },
  edgeNote: {
    name: 'Edge note',
    type: 'text',
    component: 'TextArea',
    validation: { required: true, differentFrom: ref('edgeLabel') },
  },
  edgeStrength: {
    name: 'Edge strength',
    type: 'number',
    component: 'Number',
    validation: { required: true, minValue: 1, maxValue: 5 },
  },
  edgeWeight: {
    name: 'Edge weight',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { required: true },
  },
  edgeWeightFloor: {
    name: 'Edge weight floor',
    type: 'scalar',
    component: 'VisualAnalogScale',
    validation: { lessThanOrEqualToVariable: ref('edgeWeight') },
  },
  edgeSince: {
    name: 'Edge since',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'year', min: '2000-01-01', max: '2024-12-31' },
    validation: { required: true },
  },
  edgeSinceCopy: {
    name: 'Edge since again',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'year', min: '2000-01-01', max: '2024-12-31' },
    validation: { sameAs: ref('edgeSince') },
  },
  edgeIsClose: {
    name: 'Edge is close',
    type: 'boolean',
    component: 'Boolean',
    validation: { required: true },
  },
  edgeKind: {
    name: 'Edge kind',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: THREE_OPTIONS,
    validation: { required: true, minSelected: 1, maxSelected: 2 },
  },
});

const codebook: Codebook = {
  ego: { variables: egoVariables },
  layouts: { [testVariableId('personLayout')]: { name: 'Person layout' } },
  node: {
    [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: personVariables,
    }),
    [TOKEN]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Token',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: tokenVariables,
    }),
  },
  edge: {
    [FRIEND]: {
      name: 'Friend',
      color: 'edge-color-seq-1',
      variables: friendVariables,
    },
  },
};

// Stage literals are deliberately partial: generation reads only the fields
// below, and spelling out every author-facing field (form titles, prompt
// colours) would bury what each fixture is actually exercising.
//
// Every rule-bearing variable above sits in one of these forms, because a
// variable no form renders is a variable the interview never validates. The
// name generators carry their node forms, an AlterEdgeForm carries the edge
// form the Sociogram's edges would otherwise never reach.
const stages = [
  {
    id: 'stage-ego',
    type: 'EgoForm',
    label: { en: 'About you' },
    form: formOf(formFields(egoVariables)),
  },
  {
    id: 'stage-people',
    type: 'NameGenerator',
    minNodesNotice: {
      en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: { en: 'People' },
    subject: { entity: 'node', types: [PERSON] },
    prompts: [{ id: 'p1', text: { en: 'Name people' } }],
    form: {
      title: { en: 'About this person' },
      ...formOf(formFields(personVariables)),
    },
    behaviours: { minNodes: 6, maxNodes: 6 },
  },
  {
    id: 'stage-tokens',
    type: 'NameGenerator',
    minNodesNotice: {
      en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: { en: 'Tokens' },
    subject: { entity: 'node', types: [TOKEN] },
    prompts: [{ id: 'p2', text: { en: 'Name tokens' } }],
    form: {
      title: { en: 'About this token' },
      ...formOf(formFields(tokenVariables)),
    },
    behaviours: { minNodes: 2, maxNodes: 2 },
  },
  {
    id: 'stage-sociogram',
    type: 'Sociogram',
    label: { en: 'Connections' },
    subject: { entity: 'node', types: [PERSON] },
    layout: testVariableId('personLayout'),
    // Two edge-creating prompts over the same six people: each prompt draws
    // its own per-pair probability and rolls every pair against it, so a
    // second pass is a second, independent chance for a pair the first pass
    // left unconnected. One prompt alone can and does land on a single edge
    // at some seeds (weakness 1 in the review), which leaves `unique` on an
    // edge variable with no peer to collide with.
    prompts: [
      { id: 'p3-place', text: { en: 'Place people' } },
      {
        id: 'p3',
        text: { en: 'Connect people' },
        edges: { create: FRIEND },
      },
      {
        id: 'p3b',
        text: { en: 'Connect people again' },
        edges: { create: FRIEND },
      },
    ],
  },
  {
    id: 'stage-connections',
    type: 'AlterEdgeForm',
    label: { en: 'About connections' },
    subject: { entity: 'edge', type: FRIEND },
    form: formOf(formFields(friendVariables)),
  },
] as unknown as Stage[];

describe('synthetic data conformance', () => {
  // The assertions below only look at form-rendered variables, so a fixture
  // variable that no stage's form lists would be quietly dropped from the
  // matrix rather than failing. Pinned so shrinking the coverage takes a
  // deliberate edit here.
  //
  // Scope is necessary but not sufficient: a fixture node or edge type that
  // generated zero entities would still pass the scope check, having
  // contributed nothing to the proof (weakness 3 in the review). The second
  // half of this test generates a network and confirms every scoped node/edge
  // type actually produced at least one entity.
  it('renders every rule-bearing fixture variable in a form, and every fixture entity type is populated', async () => {
    const scope = collectFormScope(stages);
    const unchecked: string[] = [];

    const check = (
      variables: Variables,
      scoped: Set<string> | undefined,
      label: string,
    ): void => {
      for (const [variableId, variable] of Object.entries(variables)) {
        if (!('validation' in variable)) continue;
        if (scoped?.has(variableId)) continue;
        unchecked.push(`${label}.${variableId}`);
      }
    };

    check(egoVariables, scope.ego, 'ego');
    check(personVariables, scope.node.get(PERSON), 'person');
    check(tokenVariables, scope.node.get(TOKEN), 'token');
    check(friendVariables, scope.edge.get(FRIEND), 'friend');

    expect(unchecked).toEqual([]);

    // Seed chosen so the draw produces multiple edges (see the >= 2 guard
    // below); re-scan candidate seeds if generator draw order changes again.
    const { network } = generateEndpointConformingNetwork({
      ...ENGLISH_FORMS,
      seed: 13,
      codebook,
      stages,
      config: { today },
    });

    expect(emptyFixtureEntityTypes(scope, network)).toEqual([]);
  });

  it('generates values that pass the real form validators for every legal rule', async () => {
    const { network } = generateEndpointConformingNetwork({
      ...ENGLISH_FORMS,
      seed: 13,
      codebook,
      stages,
      config: { today },
    });

    expect(network.nodes.filter((node) => node.type === PERSON)).toHaveLength(
      6,
    );
    expect(network.nodes.filter((node) => node.type === TOKEN)).toHaveLength(2);
    // >= 2, not just > 0: a single edge leaves `unique` on an edge variable
    // with no peer to collide with, so it would pass trivially rather than
    // being exercised (weakness 1 in the review). The Sociogram stage above
    // runs two edge-creating prompts specifically so this holds comfortably.
    expect(network.edges.length).toBeGreaterThanOrEqual(2);

    expect(await collectFailures(codebook, network, stages)).toEqual([]);
  });

  it('holds for every seed in a run of ten', async () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 10; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages,
        config: { today },
      });
      failures.push(
        ...(await collectFailures(codebook, network, stages)).map(
          (failure) => `seed ${seed}: ${failure}`,
        ),
      );
    }

    expect(failures).toEqual([]);
  });
});

/**
 * A protocol shape that is hazardous to author: `binRank` and `binContexts` are
 * listed in the name generator's form — so the interview builds a validated
 * field for each — and are also the prompt variables of the bin stages that
 * follow.
 *
 * Neither bin interface renders a field for its prompt variable. OrdinalBin
 * renders no `Field` at all, and CategoricalBin renders one only for a prompt's
 * `otherVariable`; both write the prompt variable straight through `updateNode`
 * when a node is dropped. So a value the form validated is later replaced by
 * one nothing validates, and the participant is never told.
 *
 * Generation cannot repair this, and should not try. A bin exists so that a
 * participant may put any node in any bin: `differentFrom` on a binned variable
 * forbids two nodes sharing a bin, and `minSelected: 2` forbids a node sitting
 * in exactly one. Constraining the generator to satisfy those rules would make
 * it emit arrangements the interface cannot produce. Keeping a validated
 * variable out of a bin prompt is a protocol-authoring decision. The test below
 * therefore measures the hazard rather than asserting it away.
 */
const hazardVariables: Variables = keyedVariables({
  binBand: {
    name: 'Bin band',
    type: 'ordinal',
    component: 'RadioGroup',
    options: THREE_OPTIONS,
    validation: { required: true },
  },
  binRank: {
    name: 'Bin rank',
    type: 'ordinal',
    component: 'RadioGroup',
    options: THREE_OPTIONS,
    validation: { required: true, differentFrom: ref('binBand') },
  },
  binContexts: {
    name: 'Bin contexts',
    type: 'categorical',
    component: 'CheckboxGroup',
    options: FOUR_OPTIONS,
    validation: { required: true, minSelected: 2, maxSelected: 3 },
  },
});

const hazardCodebook: Codebook = {
  node: {
    [BINNED]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Binned',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: hazardVariables,
    }),
  },
};

const hazardFormStage = {
  id: 'stage-binned',
  type: 'NameGenerator',
  minNodesNotice: {
    en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
  },
  maxNodesNotice: {
    en: 'You have completed this task. Click the next arrow to continue.',
  },
  label: { en: 'Binned people' },
  subject: { entity: 'node', types: [BINNED] },
  prompts: [{ id: 'p1', text: { en: 'Name people' } }],
  form: {
    title: { en: 'About this person' },
    ...formOf(formFields(hazardVariables)),
  },
  behaviours: { minNodes: 8, maxNodes: 8 },
};

const hazardFormOnlyStages = [hazardFormStage] as unknown as Stage[];

const hazardFormAndBinStages = [
  hazardFormStage,
  {
    id: 'stage-ordinal-bin',
    type: 'OrdinalBin',
    label: { en: 'Ordinal bin' },
    subject: { entity: 'node', types: [BINNED] },
    prompts: [
      { id: 'p2', text: { en: 'Sort' }, variable: testVariableId('binRank') },
    ],
  },
  {
    id: 'stage-categorical-bin',
    type: 'CategoricalBin',
    label: { en: 'Categorical bin' },
    subject: { entity: 'node', types: [BINNED] },
    prompts: [
      {
        id: 'p3',
        text: { en: 'Sort' },
        variable: testVariableId('binContexts'),
      },
    ],
  },
] as unknown as Stage[];

type HazardMeasurement = { nodes: number; violatingNodes: number };

/**
 * Nodes whose form-rendered attributes fail their rules, across ten seeds. The
 * scope is the name generator's form either way, so the two stage lists are
 * measured against exactly the same fields.
 */
async function measureHazard(stageList: Stage[]): Promise<HazardMeasurement> {
  const measurement: HazardMeasurement = { nodes: 0, violatingNodes: 0 };

  for (let seed = 1; seed <= 10; seed++) {
    const { network } = generateEndpointConformingNetwork({
      ...ENGLISH_FORMS,
      seed,
      codebook: hazardCodebook,
      stages: stageList,
      config: { today },
    });

    for (const node of network.nodes) {
      measurement.nodes += 1;

      const formValues = toFormValues(node[entityAttributesProperty]);
      let violated = false;
      for (const [variableId, variable] of Object.entries(hazardVariables)) {
        const messages = await validateAttribute({
          codebook: hazardCodebook,
          network,
          subject: { entity: 'node', type: node.type },
          variableId,
          variable,
          formValues,
          currentEntityId: node[entityPrimaryKeyProperty],
        });
        if (messages.length > 0) violated = true;
      }
      if (violated) measurement.violatingNodes += 1;
    }
  }

  return measurement;
}

describe('a variable used by both a form and a binning stage', () => {
  it('conforms while only the form writes it', async () => {
    const measurement = await measureHazard(hazardFormOnlyStages);

    expect(measurement.nodes).toBe(80);
    expect(measurement.violatingNodes).toBe(0);
  });

  // Not a defect to fix in generation: the bin stages write the values a
  // participant's drags would write, and those are the values the form's rules
  // reject. The count is left unpinned because it is a property of the fixture's
  // option counts, not a contract.
  it('stops conforming once the bin stages write it', async () => {
    const measurement = await measureHazard(hazardFormAndBinStages);

    expect(measurement.nodes).toBe(80);
    expect(measurement.violatingNodes).toBeGreaterThan(0);
  });

  // Conformance alone would be satisfied by a handler that wrote nothing, and a
  // bin stage that sorts no node into a bin is not the interaction it stands
  // for. Every subject node still holds a value of each prompt's variable.
  it('sorts every subject node into a bin', () => {
    const { network } = generateEndpointConformingNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook: hazardCodebook,
      stages: hazardFormAndBinStages,
      config: { today },
    });

    expect(network.nodes).toHaveLength(8);

    const ordinalValues = THREE_OPTIONS.map((option) => option.value);
    const categoricalValues = FOUR_OPTIONS.map((option) => option.value);

    for (const node of network.nodes) {
      const attributes = node[entityAttributesProperty];
      expect(ordinalValues).toContain(attributes[testVariableId('binRank')]);
      const contexts = attributes[testVariableId('binContexts')];
      expect(Array.isArray(contexts)).toBe(true);
      for (const value of Array.isArray(contexts) ? contexts : []) {
        expect(categoricalValues).toContain(value);
      }
    }
  });
});

/**
 * Two date pickers at different resolutions, joined by a comparator.
 *
 * `compareVariables` parses both ends with `new Date(...)`, and ECMAScript
 * reads a date-only string as UTC midnight at the start of the period it names:
 * `2010-12` and `2010-12-01` are the same instant, and `2010` is `2010-01-01`.
 * A coarse value therefore does compare against a fine one — it sits at the
 * first instant of its own period — so a protocol pairing the two is one the
 * runtime enforces and generation has to satisfy.
 *
 * Every window below is deliberately wide enough on the side the comparator
 * pushes towards that a satisfying value exists for every value of the
 * counterpart. A run that cannot find one is generation's failure, not the
 * fixture's.
 */
const crossResolutionVariables: Variables = keyedVariables({
  xrMonth: {
    name: 'Start month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '2000-01-01', max: '2010-12-31' },
    validation: { required: true },
  },
  // `> instant(xrMonth)`, which for `2010-12` is `2010-12-01`: the window has
  // to reach past the first of the month, not merely into it.
  xrDayAfterMonth: {
    name: 'Day after month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2000-01-01', max: '2010-12-31' },
    validation: { greaterThanVariable: ref('xrMonth') },
  },
  // `< instant(xrMonth)`, which for `2000-01` is `2000-01-01`, so this one
  // needs a window opening before the counterpart's.
  xrDayBeforeMonth: {
    name: 'Day before month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '1995-01-01', max: '2010-12-31' },
    validation: { lessThanVariable: ref('xrMonth') },
  },
  xrDayAtLeastMonth: {
    name: 'Day at least month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2000-01-01', max: '2010-12-31' },
    validation: { greaterThanOrEqualToVariable: ref('xrMonth') },
  },
  xrDayAtMostMonth: {
    name: 'Day at most month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '1995-01-01', max: '2010-12-31' },
    validation: { lessThanOrEqualToVariable: ref('xrMonth') },
  },

  // The other direction: the coarse end is the one being bounded. A month
  // strictly after `2009-06-17` is `2009-07`, because `2009-06` would land on
  // the first of June — before the day it must follow.
  xrDay: {
    name: 'Anchor day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2000-01-01', max: '2009-12-31' },
    validation: { required: true },
  },
  xrMonthAfterDay: {
    name: 'Month after day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '2000-01-01', max: '2010-12-31' },
    validation: { greaterThanVariable: ref('xrDay') },
  },
  // Non-strict, and still not satisfied by the month containing the day:
  // `2009-06 >= 2009-06-17` is false, the month having started first.
  xrMonthAtLeastDay: {
    name: 'Month at least day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '2000-01-01', max: '2010-12-31' },
    validation: { greaterThanOrEqualToVariable: ref('xrDay') },
  },
  xrMonthBeforeDay: {
    name: 'Month before day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '1995-01-01', max: '2009-12-31' },
    validation: { lessThanVariable: ref('xrDay') },
  },

  // Two steps apart: a year reads as its own first of January.
  xrYear: {
    name: 'Anchor year',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'year', min: '2000-01-01', max: '2009-12-31' },
    validation: { required: true },
  },
  xrDayAfterYear: {
    name: 'Day after year',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2000-01-01', max: '2010-12-31' },
    validation: { greaterThanVariable: ref('xrYear') },
  },
  xrYearBeforeDay: {
    name: 'Year before day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'year', min: '1995-01-01', max: '2009-12-31' },
    validation: { lessThanVariable: ref('xrDay') },
  },

  // A pair whose windows only just overlap, which is what makes this one about
  // the bounds settled before any draw rather than the fold applied during it.
  // `xrTightMonth` reaching `2010-12` would leave `xrTightDay` needing a day
  // after `2010-12-01` and offered nothing past it, and the draw could only
  // pick the violating `2010-12-01`. The month has to be kept off `2010-12` in
  // the first place — which is propagation's job, not the fold's.
  xrTightMonth: {
    name: 'Tight month',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '2010-01-01', max: '2010-12-31' },
    validation: { required: true },
  },
  xrTightDay: {
    name: 'Tight day',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2010-01-01', max: '2010-12-01' },
    validation: { greaterThanVariable: ref('xrTightMonth') },
  },
});

const crossResolutionCodebook: Codebook = {
  ego: { variables: crossResolutionVariables },
};

const crossResolutionStages = [
  {
    id: 'stage-cross-resolution',
    type: 'EgoForm',
    label: { en: 'Dates' },
    form: formOf(formFields(crossResolutionVariables)),
  },
] as unknown as Stage[];

/** A generated value as a failure message shows it. */
function shown(value: VariableValue | undefined): string {
  return JSON.stringify(value) ?? 'undefined';
}

/**
 * Each seed's failures, worded with the values that produced them so a report
 * names the assignment rather than only the rule it broke.
 */
async function crossResolutionFailures(seed: number): Promise<string[]> {
  const { network } = generateEndpointConformingNetwork({
    ...ENGLISH_FORMS,
    seed,
    codebook: crossResolutionCodebook,
    stages: crossResolutionStages,
    config: { today },
  });

  const attributes = network.ego[entityAttributesProperty];
  const formValues = toFormValues(attributes);
  const failures: string[] = [];

  for (const [variableId, variable] of Object.entries(
    crossResolutionVariables,
  )) {
    const messages = await validateAttribute({
      codebook: crossResolutionCodebook,
      network,
      subject: { entity: 'ego' },
      variableId,
      variable,
      formValues,
    });

    failures.push(
      ...messages.map(
        (message) =>
          `seed ${seed}: ${variableId}=${shown(attributes[variableId])} ` +
          `(against xrMonth=${shown(attributes[testVariableId('xrMonth')])}, ` +
          `xrDay=${shown(attributes[testVariableId('xrDay')])}, ` +
          `xrYear=${shown(attributes[testVariableId('xrYear')])}): ${message}`,
      ),
    );
  }

  return failures;
}

describe('date comparators across picker resolutions', () => {
  it('generates values that pass the real form validators', async () => {
    const failures: string[] = [];
    for (let seed = 1; seed <= 25; seed++) {
      failures.push(...(await crossResolutionFailures(seed)));
    }

    expect(failures).toEqual([]);
  });

  // The comparison is only genuinely exercised where each variable is written
  // at its own picker's resolution. A generator that emitted `2010-12` into the
  // full-resolution field would satisfy the comparator by holding a string the
  // field cannot show — the defect the resolution guard was added to stop — so
  // the shapes are pinned alongside the rules.
  it('writes every value at its own picker resolution', () => {
    const shapes: Record<string, RegExp> = {
      xrMonth: /^\d{4}-\d{2}$/,
      xrDayAfterMonth: /^\d{4}-\d{2}-\d{2}$/,
      xrDayBeforeMonth: /^\d{4}-\d{2}-\d{2}$/,
      xrDayAtLeastMonth: /^\d{4}-\d{2}-\d{2}$/,
      xrDayAtMostMonth: /^\d{4}-\d{2}-\d{2}$/,
      xrDay: /^\d{4}-\d{2}-\d{2}$/,
      xrMonthAfterDay: /^\d{4}-\d{2}$/,
      xrMonthAtLeastDay: /^\d{4}-\d{2}$/,
      xrMonthBeforeDay: /^\d{4}-\d{2}$/,
      xrYear: /^\d{4}$/,
      xrDayAfterYear: /^\d{4}-\d{2}-\d{2}$/,
      xrYearBeforeDay: /^\d{4}$/,
      xrTightMonth: /^\d{4}-\d{2}$/,
      xrTightDay: /^\d{4}-\d{2}-\d{2}$/,
    };

    const wrong: string[] = [];
    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: crossResolutionCodebook,
        stages: crossResolutionStages,
        config: { today },
      });
      const attributes = network.ego[entityAttributesProperty];

      for (const [label, shape] of Object.entries(shapes)) {
        const value = attributes[testVariableId(label)];
        if (typeof value !== 'string' || !shape.test(value)) {
          wrong.push(`seed ${seed}: ${label}=${shown(value)}`);
        }
      }
    }

    expect(wrong).toEqual([]);
  });
});

/**
 * A DatePicker whose declared `min`/`max` are written coarser than the date
 * its own picker collects — a full-resolution field bounded by a year and a
 * month, a month-resolution field bounded by two years.
 *
 * `buildConstraints` completes each bound to the picker's own resolution
 * rather than refusing it, because fresco-ui's `compareDateStrings` already
 * reads a coarse bound this way: it truncates both sides to the shorter
 * length before comparing, so `min: "2020"` on a full-date field admits every
 * date from 2020-01-01 and `max: "2022-06"` admits every date up to
 * 2022-06-30. That argument lives only as a doc comment on
 * `completeToResolution` in `buildConstraints.ts` until a run actually draws
 * values under it and checks them against the real validator — which is what
 * the fixtures below are for.
 *
 * The month resolution completes differently from full, and not merely by
 * degree: `DatePickerField` renders it as a `<select>` built by running each
 * bound through `ymdPattern`, which defaults a missing component to 1 at
 * *both* ends. A coarse ceiling therefore caps the offered months at January
 * rather than December — `max: "2021"` offers only up to January 2021, and a
 * later month that year would satisfy the same truncating validator without
 * ever being an option the control rendered.
 */
const coarseBoundVariables: Variables = keyedVariables({
  coarseFullDate: {
    name: 'Coarse full date',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2020', max: '2022-06' },
    validation: { required: true },
  },
  coarseMonthDate: {
    name: 'Coarse month date',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'month', min: '2020', max: '2021' },
    validation: { required: true },
  },
});

const coarseBoundCodebook: Codebook = {
  ego: { variables: coarseBoundVariables },
};

const coarseBoundStages = [
  {
    id: 'stage-coarse-bound',
    type: 'EgoForm',
    label: { en: 'Coarse dates' },
    form: formOf(formFields(coarseBoundVariables)),
  },
] as unknown as Stage[];

describe('a DatePicker bound coarser than its own picker resolution', () => {
  it('generates values that pass the real form validators, over 25 seeds', async () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: coarseBoundCodebook,
        stages: coarseBoundStages,
        config: { today },
      });

      failures.push(
        ...(
          await collectFailures(coarseBoundCodebook, network, coarseBoundStages)
        ).map((failure) => `seed ${seed}: ${failure}`),
      );
    }

    expect(failures).toEqual([]);
  });

  // Passing the real validator is necessary but not sufficient: it truncates
  // both sides to the shorter length, so it cannot by itself distinguish a
  // ceiling completed to January from one completed to December. Pinning the
  // literal window each bound completes to is what proves the completion
  // itself, not only its downstream effect.
  it('completes each bound to the window its own picker resolution reads', () => {
    const wrong: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: coarseBoundCodebook,
        stages: coarseBoundStages,
        config: { today },
      });
      const attributes = network.ego[entityAttributesProperty];

      const fullDate = attributes[testVariableId('coarseFullDate')];
      if (
        typeof fullDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(fullDate) ||
        fullDate < '2020-01-01' ||
        fullDate > '2022-06-30'
      ) {
        wrong.push(`seed ${seed}: coarseFullDate=${shown(fullDate)}`);
      }

      const monthDate = attributes[testVariableId('coarseMonthDate')];
      if (
        typeof monthDate !== 'string' ||
        !/^\d{4}-\d{2}$/.test(monthDate) ||
        monthDate < '2020-01' ||
        monthDate > '2021-01'
      ) {
        wrong.push(`seed ${seed}: coarseMonthDate=${shown(monthDate)}`);
      }
    }

    expect(wrong).toEqual([]);
  });
});

/**
 * The stages that a roster's people meet: the roster, which adds each person
 * with the values of a row, and an Alter Form that shows `asked` about each of
 * them.
 *
 * A roster has no form. Its stage schema has no `form` key, and the interview
 * adds a dropped row straight into the network (`addRosterNode` in
 * NameGeneratorRoster), so no rule checks a value that a row gives. The rules
 * of a variable are checked where a form that shows the variable is
 * submitted, and that is the Alter Form here. Its fields start with the
 * values that the node has, and the participant may change them before the
 * form's rules are checked. A value of the row that the form does not show is
 * never checked, but the rules of the fields that it shows compare with it.
 */
function rosterThenAlterForm(
  stageId: string,
  nodeType: string,
  nodeCount: number,
  asked: Variables,
): Stage[] {
  return [
    {
      id: stageId,
      type: 'NameGeneratorRoster',
      allAddedNotice: { en: 'There is nothing left to add from this list.' },
      minNodesNotice: {
        en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        en: 'You have completed this task. Click the next arrow to continue.',
      },
      panelTitle: { en: 'Available to add' },
      label: { en: 'People' },
      subject: { entity: 'node', types: [nodeType] },
      prompts: [{ id: 'p1', text: { en: 'Pick people' } }],
      behaviours: { minNodes: nodeCount, maxNodes: nodeCount },
    },
    {
      id: `${stageId}-form`,
      type: 'AlterForm',
      label: { en: 'About each person' },
      subject: { entity: 'node', types: [nodeType] },
      form: {
        title: { en: 'About this person' },
        ...formOf(formFields(asked)),
      },
    },
  ] as unknown as Stage[];
}

/** The variables of `variables` named by `labels`, keyed by their test ids. */
function pick(variables: Variables, ...labels: string[]): Variables {
  return Object.fromEntries(
    labels.map((label) => [
      testVariableId(label),
      variables[testVariableId(label)]!,
    ]),
  );
}

/**
 * A roster whose rows give the coarser end of a cross-resolution comparator,
 * and a later form that asks the finer end.
 *
 * The year comes from the row, and the form asks for a full date that must be
 * later than it. The runtime compares the two as instants, and a year names
 * its first instant, so `2022-01-01` is not later than `2022`, although it
 * sorts after it as a string. The latest date that the form accepts is
 * 1 January 2022, so no date fits a row that gives 2022.
 *
 * Four of the six rows below leave the draw a date to give, and two do not.
 * The participant chooses whom to add, so a run fills the stage with the four
 * that it can complete. A draw that ordered the dates as strings would take a
 * row from 2022 and give it a date that the form's own validator rejects.
 */
const rosterDateVariables: Variables = keyedVariables({
  rosterYear: {
    name: 'Started',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'year', min: '2000-01-01', max: '2030-12-31' },
  },
  rosterDay: {
    name: 'Finished',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full', min: '2000-01-01', max: '2022-01-01' },
    validation: { required: true, greaterThanVariable: ref('rosterYear') },
  },
});

const rosterDateCodebook: Codebook = {
  node: {
    [ROSTER_PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: rosterDateVariables,
    }),
  },
};

const rosterDateStages = rosterThenAlterForm(
  'stage-roster-dates',
  ROSTER_PERSON,
  4,
  pick(rosterDateVariables, 'rosterDay'),
);

/** The rows the stage draws from, rebuilt per seed so no run mutates another's. */
function rosterDateRows(): NcNode[] {
  return ['2020', '2022', '2021', '2020', '2022', '2021'].map(
    (year, index) => ({
      [entityPrimaryKeyProperty]: `roster-${index}`,
      type: ROSTER_PERSON,
      [entityAttributesProperty]: { [ROSTER_YEAR]: year },
    }),
  );
}

/**
 * A roster whose rows give one end of a comparator, and a later form that
 * asks the other end.
 *
 * The row's value is inside its own bounds, and no form checks it, but it
 * decides what the form can accept. `pinnedAge` at the top of the range asks
 * `drawnRetired` for a value above 1 out of a range that stops at 1, so no
 * answer fits a row that gives 1.
 *
 * Two of the four rows below leave the draw an answer to give and two do not,
 * so a run fills the stage with the first pair. When the form shows the row's
 * value as well, the participant can change it, so every row can be
 * completed.
 */
const rosterPinVariables: Variables = keyedVariables({
  pinnedAge: {
    name: 'Pinned age',
    type: 'number',
    component: 'Number',
    validation: { required: true, minValue: 0, maxValue: 1 },
  },
  drawnRetired: {
    name: 'Drawn retired',
    type: 'number',
    component: 'Number',
    validation: {
      required: true,
      minValue: 0,
      maxValue: 1,
      greaterThanVariable: ref('pinnedAge'),
    },
  },
});

const rosterPinCodebook: Codebook = {
  node: {
    [ROSTER_PINNED]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: rosterPinVariables,
    }),
  },
};

/** The form asks only `drawnRetired`; `pinnedAge` keeps the row's value. */
const rosterPinStages = rosterThenAlterForm(
  'stage-roster-pins',
  ROSTER_PINNED,
  2,
  pick(rosterPinVariables, 'drawnRetired'),
);

/** The form shows the row's `pinnedAge` too, so the participant can change it. */
const rosterPinShownStages = rosterThenAlterForm(
  'stage-roster-pins',
  ROSTER_PINNED,
  2,
  rosterPinVariables,
);

/** The rows the stage draws from, rebuilt per seed so no run mutates another's. */
function rosterPinRows(): NcNode[] {
  return [
    { [PINNED_AGE]: 1 },
    { [PINNED_AGE]: 0 },
    { [PINNED_AGE]: 1 },
    { [PINNED_AGE]: 0 },
  ].map((attributes, index) => ({
    [entityPrimaryKeyProperty]: `roster-pin-${index}`,
    type: ROSTER_PINNED,
    [entityAttributesProperty]: { ...attributes },
  }));
}

describe('a roster pinning one end of a comparator', () => {
  it('draws rows whose values pass the real form validators', async () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: rosterPinCodebook,
        stages: rosterPinStages,
        externalData: { 'stage-roster-pins': rosterPinRows() },
        config: { today },
      });

      if (network.nodes.length !== 2) {
        failures.push(`seed ${seed}: ${network.nodes.length} nodes, not 2`);
      }

      failures.push(
        ...(
          await collectFailures(rosterPinCodebook, network, rosterPinStages)
        ).map((failure) => `seed ${seed}: ${failure}`),
      );
    }

    expect(failures).toEqual([]);
  });

  // Conformance alone would also be satisfied by a run that drew nothing. The
  // two rows the draw can complete are the two the stage draws.
  it('draws exactly the rows the draw can complete', () => {
    const wrong: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: rosterPinCodebook,
        stages: rosterPinStages,
        externalData: { 'stage-roster-pins': rosterPinRows() },
        config: { today },
      });

      const drawn = network.nodes
        .map((node) =>
          shown(node[entityAttributesProperty][testVariableId('pinnedAge')]),
        )
        .toSorted()
        .join(', ');

      if (drawn !== '0, 0') wrong.push(`seed ${seed}: ${drawn}`);
    }

    expect(wrong).toEqual([]);
  });

  // Only the rows that give 1, which the form could not complete if it did
  // not show `pinnedAge`. It does, so the participant can change the row's
  // value, and the draw adds both rows and changes it to fit.
  it('passes the real form validators when the form also shows the row value', async () => {
    const failures: string[] = [];
    const rowsGivingOne = () =>
      rosterPinRows().filter(
        (row) => row[entityAttributesProperty][PINNED_AGE] === 1,
      );

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: rosterPinCodebook,
        stages: rosterPinShownStages,
        externalData: { 'stage-roster-pins': rowsGivingOne() },
        config: { today },
      });

      if (network.nodes.length !== 2) {
        failures.push(`seed ${seed}: ${network.nodes.length} nodes, not 2`);
      }

      failures.push(
        ...(
          await collectFailures(
            rosterPinCodebook,
            network,
            rosterPinShownStages,
          )
        ).map((failure) => `seed ${seed}: ${failure}`),
      );
    }

    expect(failures).toEqual([]);
  });
});

/**
 * Number bounds too close together to hold a whole value.
 *
 * The generator draws these on its two-decimal rounding grid and clamps back to
 * whichever bound rounding stepped past, so the set it can produce is that grid
 * plus the two ends. Feasibility spends that same count on a `unique` variable,
 * which makes each fixture below an exactly-fitting stage: `narrowPair` has two
 * values for two people, `narrowGrid` eleven for eleven.
 *
 * A count larger than the draw can fill refuses to generate at all, and one
 * that admitted a value outside the bounds would put invalid data in front of a
 * participant — which is what this file's validator stack is here to catch.
 */
const narrowVariables: Variables = keyedVariables({
  narrowPair: {
    name: 'Narrow pair',
    type: 'number',
    component: 'Number',
    validation: {
      required: true,
      unique: true,
      minValue: 0.001,
      maxValue: 0.009,
    },
  },
  narrowGrid: {
    name: 'Narrow grid',
    type: 'number',
    component: 'Number',
    validation: { required: true, minValue: 0.001, maxValue: 0.099 },
  },
  narrowOther: {
    name: 'Narrow other',
    type: 'number',
    component: 'Number',
    validation: {
      required: true,
      minValue: 0.001,
      maxValue: 0.099,
      differentFrom: ref('narrowGrid'),
    },
  },
});

const narrowCodebook: Codebook = {
  node: {
    [NARROW]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Narrow',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: narrowVariables,
    }),
  },
};

const narrowStages = [
  {
    id: 'stage-narrow',
    type: 'NameGenerator',
    minNodesNotice: {
      en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: { en: 'Narrow people' },
    subject: { entity: 'node', types: [NARROW] },
    prompts: [{ id: 'p1', text: { en: 'Name people' } }],
    form: {
      title: { en: 'About this person' },
      ...formOf(formFields(narrowVariables)),
    },
    behaviours: { minNodes: 2, maxNodes: 2 },
  },
] as unknown as Stage[];

describe('a number range too narrow to hold a whole value', () => {
  it('generates values that pass the real form validators, over 50 seeds', async () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 50; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: narrowCodebook,
        stages: narrowStages,
        config: { today },
      });

      if (network.nodes.length !== 2) {
        failures.push(`seed ${seed}: ${network.nodes.length} nodes, not 2`);
      }

      const pairs = network.nodes.map(
        (node) => node[entityAttributesProperty][testVariableId('narrowPair')],
      );
      if (new Set(pairs).size !== pairs.length) {
        failures.push(`seed ${seed}: repeated ${JSON.stringify(pairs)}`);
      }

      failures.push(
        ...(await collectFailures(narrowCodebook, network, narrowStages)).map(
          (failure) => `seed ${seed}: ${failure}`,
        ),
      );
    }

    expect(failures).toEqual([]);
  });
});

/**
 * Text that must be an email address or match a pattern, and numbers bounded
 * by decimals. Each rule is drawn on its own, against a length budget, held
 * equal to or apart from another attribute, and `unique` across the nodes, so a
 * generator that drew plain words here would fail on every node.
 */
const pattern = (regex: string) => ({
  regex,
  hint: { en: 'Use the format shown.' },
  errorMessage: { en: 'Your answer does not match the format.' },
});

const formattedVariables: Variables = keyedVariables({
  contactEmail: {
    name: 'Contact email',
    type: 'text',
    component: 'Text',
    validation: { required: true, email: true },
  },
  contactEmailConfirm: {
    name: 'Confirm contact email',
    type: 'text',
    component: 'Text',
    validation: { required: true, sameAs: ref('contactEmail') },
  },
  // Eight characters leaves room for a three-letter address at a four-letter
  // domain, and no more.
  workEmail: {
    name: 'Work email',
    type: 'text',
    component: 'Text',
    validation: { required: true, unique: true, email: true, maxLength: 8 },
  },
  studyCode: {
    name: 'Study code',
    type: 'text',
    component: 'Text',
    validation: {
      required: true,
      unique: true,
      pattern: pattern('^[A-Z]{2}-\\d{3}$'),
    },
  },
  answerWord: {
    name: 'Answer word',
    type: 'text',
    component: 'Text',
    validation: { required: true, pattern: pattern('^(yes|no|maybe)$') },
  },
  otherAnswerWord: {
    name: 'Other answer word',
    type: 'text',
    component: 'Text',
    validation: {
      required: true,
      pattern: pattern('^(yes|no|maybe)$'),
      differentFrom: ref('answerWord'),
    },
  },
  // Unanchored: a vowel anywhere in four to six characters.
  vowelWord: {
    name: 'Vowel word',
    type: 'text',
    component: 'Text',
    validation: { pattern: pattern('[aeiou]'), minLength: 4, maxLength: 6 },
  },
  dose: {
    name: 'Dose',
    type: 'number',
    component: 'Number',
    validation: { required: true, minValue: 0.25, maxValue: 2.75 },
  },
  fraction: {
    name: 'Fraction',
    type: 'number',
    component: 'Number',
    validation: { required: true, minValue: 0.151, maxValue: 0.159 },
  },
});

const formattedCodebook: Codebook = {
  node: {
    [FORMATTED]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Formatted',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: formattedVariables,
    }),
  },
};

const formattedStages = [
  {
    id: 'stage-formatted',
    type: 'NameGenerator',
    minNodesNotice: {
      en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
    },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: { en: 'Formatted people' },
    subject: { entity: 'node', types: [FORMATTED] },
    prompts: [{ id: 'p1', text: { en: 'Name people' } }],
    form: {
      title: { en: 'About this person' },
      ...formOf(formFields(formattedVariables)),
    },
    behaviours: { minNodes: 6, maxNodes: 6 },
  },
] as unknown as Stage[];

describe('email addresses, text patterns and decimal bounds', () => {
  it('generates values that pass the real form validators, over 25 seeds', async () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: formattedCodebook,
        stages: formattedStages,
        config: { today },
      });

      if (network.nodes.length !== 6) {
        failures.push(`seed ${seed}: ${network.nodes.length} nodes, not 6`);
      }

      failures.push(
        ...(
          await collectFailures(formattedCodebook, network, formattedStages)
        ).map((failure) => `seed ${seed}: ${failure}`),
      );
    }

    expect(failures).toEqual([]);
  });
});

describe('a roster giving the coarser end of a cross-resolution comparator', () => {
  it('draws rows whose values pass the real form validators', async () => {
    const failures: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: rosterDateCodebook,
        stages: rosterDateStages,
        externalData: { 'stage-roster-dates': rosterDateRows() },
        config: { today },
      });

      if (network.nodes.length !== 4) {
        failures.push(`seed ${seed}: ${network.nodes.length} nodes, not 4`);
      }

      failures.push(
        ...(
          await collectFailures(rosterDateCodebook, network, rosterDateStages)
        ).map((failure) => `seed ${seed}: ${failure}`),
      );
    }

    expect(failures).toEqual([]);
  });

  // Conformance alone would also be satisfied by a run that drew nothing, and a
  // roster with four usable rows is not that. The four rows that the form can
  // complete are the four that the stage draws.
  it('draws exactly the rows the form can complete', () => {
    const wrong: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: rosterDateCodebook,
        stages: rosterDateStages,
        externalData: { 'stage-roster-dates': rosterDateRows() },
        config: { today },
      });

      const drawn = network.nodes
        .map((node) =>
          shown(node[entityAttributesProperty][testVariableId('rosterYear')]),
        )
        .toSorted()
        .join(', ');
      const expected = ['"2020"', '"2020"', '"2021"', '"2021"'].join(', ');

      if (drawn !== expected) wrong.push(`seed ${seed}: ${drawn}`);
    }

    expect(wrong).toEqual([]);
  });

  // The interview does not let the participant add fewer people than the
  // stage's minimum. A stage of five takes the four rows that the form can
  // complete and then one from 2022, for which no date fits, so the draw
  // leaves that answer blank.
  it('adds a row that the form cannot complete when no other row is left', () => {
    const fiveStages = rosterThenAlterForm(
      'stage-roster-dates',
      ROSTER_PERSON,
      5,
      pick(rosterDateVariables, 'rosterDay'),
    );
    const wrong: string[] = [];

    for (let seed = 1; seed <= 25; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: rosterDateCodebook,
        stages: fiveStages,
        externalData: { 'stage-roster-dates': rosterDateRows() },
        config: { today },
      });

      const drawn = network.nodes
        .map((node) => {
          const attributes = node[entityAttributesProperty];
          const year = shown(attributes[ROSTER_YEAR]);
          const day = attributes[testVariableId('rosterDay')];
          return `${year}:${day === undefined || day === null ? 'blank' : 'date'}`;
        })
        .toSorted()
        .join(', ');
      const expected = [
        '"2020":date',
        '"2020":date',
        '"2021":date',
        '"2021":date',
        '"2022":blank',
      ].join(', ');

      if (drawn !== expected) wrong.push(`seed ${seed}: ${drawn}`);
    }

    expect(wrong).toEqual([]);
  });
});

const RULED_PERSON = testTypeId('ruledPerson');
const RULED_VENUE = testTypeId('ruledVenue');
const VISITS = testTypeId('visits');
const RULED_LAYOUT = testVariableId('ruledLayout');
const RULED_PEOPLE = 3;
const RULED_VENUES = 2;

const ruledCodebook: Codebook = {
  layouts: { [RULED_LAYOUT]: { name: 'People and venues' } },
  node: {
    [RULED_PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
    }),
    [RULED_VENUE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Venue',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
    }),
  },
  edge: {
    [VISITS]: {
      name: 'Visits',
      color: 'edge-color-seq-1',
      directed: true,
      endpointRules: [
        { sourceType: RULED_PERSON, targetType: RULED_VENUE },
        { sourceType: RULED_PERSON, targetType: RULED_PERSON },
      ],
    },
  },
};

// People and venues are both named, then paired by a census and a Sociogram
// that take both types. Every ordered pair of them is a candidate, and only
// the pairs from a person to a venue or to another person may be joined.
const ruledStages = [
  {
    id: 'stage-ruled-people',
    type: 'NameGenerator',
    label: { en: 'People' },
    subject: { entity: 'node', types: [RULED_PERSON] },
    prompts: [{ id: 'rp1', text: { en: 'Name people' } }],
    behaviours: { minNodes: RULED_PEOPLE, maxNodes: RULED_PEOPLE },
  },
  {
    id: 'stage-ruled-venues',
    type: 'NameGenerator',
    label: { en: 'Venues' },
    subject: { entity: 'node', types: [RULED_VENUE] },
    prompts: [{ id: 'rp2', text: { en: 'Name venues' } }],
    behaviours: { minNodes: RULED_VENUES, maxNodes: RULED_VENUES },
  },
  {
    id: 'stage-ruled-census',
    type: 'DyadCensus',
    label: { en: 'Visits' },
    prompts: [
      {
        id: 'rc1',
        text: { en: 'Visits?' },
        createEdge: VISITS,
        nodeTypes: [RULED_PERSON, RULED_VENUE],
      },
    ],
  },
  {
    id: 'stage-ruled-sociogram',
    type: 'Sociogram',
    label: { en: 'Visits again' },
    subject: { entity: 'node', types: [RULED_PERSON, RULED_VENUE] },
    layout: RULED_LAYOUT,
    behaviours: { automaticLayout: true },
    prompts: [
      {
        id: 'rs1',
        text: { en: 'Who visits where?' },
        edges: { create: VISITS },
      },
    ],
  },
] as unknown as Stage[];

describe('a directed edge type with an endpoint rule', () => {
  const [people, venues, census, sociogram] = ruledStages;
  const visitCounts = (stagesToRun: Stage[]) => {
    const counts: number[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const { network } = generateEndpointConformingNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: ruledCodebook,
        stages: stagesToRun,
        config: {
          today,
          censusEdgeProbability: { min: 1, max: 1 },
          sociogramEdgeProbability: { min: 1, max: 1 },
        },
      });
      counts.push(network.edges.filter((edge) => edge.type === VISITS).length);
    }
    return counts;
  };
  const EVERY_ALLOWED_PAIR = Array.from(
    { length: 10 },
    () => RULED_PEOPLE * RULED_VENUES + RULED_PEOPLE * (RULED_PEOPLE - 1),
  );

  // With every pair joined, the only thing keeping the network within the
  // rules is the generator itself: a venue to person or venue to venue edge
  // fails the wrapper's check, and a lost direction between two people or a
  // doubled pair changes the count. Each stage runs on its own, because a
  // later stage reuses the edges an earlier one drew, so a stage that drew
  // too few would be hidden by the other.
  it.each([
    ['census', census],
    ['Sociogram', sociogram],
  ])(
    'joins each person to every venue and to every other person, each way, and nothing else, on a %s',
    (_, pairing) => {
      if (!people || !venues || !pairing) throw new Error('No ruled stages');
      expect(visitCounts([people, venues, pairing])).toEqual(
        EVERY_ALLOWED_PAIR,
      );
    },
  );

  it('draws no more on a census and a Sociogram together than on either', () => {
    expect(visitCounts(ruledStages)).toEqual(EVERY_ALLOWED_PAIR);
  });
});
