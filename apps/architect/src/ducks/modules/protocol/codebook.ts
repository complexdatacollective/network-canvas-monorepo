import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
const errorMessages = defineMessages({
  missingName: {
    id: 'architect.codebook.error.missingName',
    defaultMessage: 'Enter a name for this attribute.',
    description:
      'Actionable codebook write or deletion refusal. Any name or id is preserved authored data.',
  },
  missingType: {
    id: 'architect.codebook.error.missingType',
    defaultMessage: 'Choose a type for this attribute.',
    description:
      'Actionable codebook write or deletion refusal. Any name or id is preserved authored data.',
  },
  invalidName: {
    id: 'architect.codebook.error.invalidName',
    defaultMessage:
      'An attribute name can’t contain tabs, line breaks or other control characters.',
    description:
      'Actionable codebook write refusal for an attribute name that contains an invisible control character. Any script, spaces and punctuation are allowed in an attribute name.',
  },
  duplicateName: {
    id: 'architect.codebook.error.duplicateName',
    defaultMessage: 'Attribute with name "{name}" already exists',
    description:
      'Actionable codebook write or deletion refusal. Any name or id is preserved authored data.',
  },
  missingAttribute: {
    id: 'architect.codebook.error.missingAttribute',
    defaultMessage: 'Attribute "{id}" does not exist',
    description:
      'Actionable codebook write or deletion refusal. Any name or id is preserved authored data.',
  },
  attributeInUse: {
    id: 'architect.codebook.error.attributeInUse',
    defaultMessage:
      'This attribute is in use and cannot be deleted. Remove it from the stages listed under “Used in” first.',
    description:
      'Actionable codebook write or deletion refusal. Any name or id is preserved authored data.',
  },
  dynamicAttributeInUse: {
    id: 'architect.codebook.error.dynamicAttributeInUse',
    defaultMessage:
      'This attribute is in use and cannot be deleted. Remove it from the places listed under “Used in” first.',
    description:
      'Error shown in the confirmation dialog on the Codebook page of Architect when the researcher tries to delete a dynamic attribute that a stage or another part of the codebook still uses. “Used in” is the heading of the column that lists those places.',
  },
  typeInUse: {
    id: 'architect.codebook.error.typeInUse',
    defaultMessage:
      'This type is in use and cannot be deleted. Remove it from the stages listed under “Used in” first.',
    description:
      'Actionable codebook write or deletion refusal. Any name or id is preserved authored data.',
  },
  typeNamedByEndpointRule: {
    id: 'architect.codebook.error.typeNamedByEndpointRule',
    defaultMessage:
      'This node type is used in the allowed connections of the edge type "{edgeType}" and cannot be deleted. Remove it from those connections first.',
    description:
      'Error shown in the confirmation dialog on the Codebook page of Architect, read by the researcher, when they try to delete a node type that an edge type lists in its allowed connections (the pairs of node types that edges of that type may connect). edgeType is the name of that edge type, as the researcher typed it.',
  },
  layoutInUse: {
    id: 'architect.codebook.error.layoutInUse',
    defaultMessage:
      'This layout is in use and cannot be deleted. Remove it from the stages and rules listed with it first.',
    description:
      'Error shown in the confirmation dialog on the Codebook page of Architect, read by the researcher, when they try to delete a layout (a set of node positions on a Sociogram) that a stage or a rule (a filter, skip logic or a condition) still uses. The stages and rules are listed with the layout on the same page.',
  },
});
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { get, omit, size } from 'es-toolkit/compat';

import { isEmptyInterviewSection } from '@codaco/protocol-builder-core/sections/protocol-document';
import {
  createEntityTypeId,
  createVariableId,
  type Codebook,
  type EdgeDefinition,
  type EntityDefinition,
  type InterviewDefinition,
  type LayoutDefinition,
  type Variable,
  withoutRosterLayoutNamesOf,
  withoutUnusedTextDefinitions,
} from '@codaco/protocol-validation';
import { getEndpointRules } from '@codaco/protocol-validation/edge-type-rules';
import {
  CodebookNameSchema,
  normalizeCodebookName,
  normalizeForComparison,
} from '@codaco/shared-consts';
import { createAppAsyncThunk } from '~/ducks/createAppAsyncThunk';
import type { RootState } from '~/ducks/store';
import { getVariablesForSubject } from '~/selectors/codebook';
import { getDynamicAttributeUses } from '~/selectors/codebook/dynamicAttributes';
import { getIsUsed } from '~/selectors/codebook/isUsed';
import { getLayoutEntries } from '~/selectors/codebook/layouts';
import { getEdgeIndex, getNodeIndex, utils } from '~/selectors/indexes';
import { getProtocol } from '~/selectors/protocol';
import prune from '~/utils/prune';

import { deleteStage } from './deleteStage';
import {
  setEdgeTypeDirection,
  setEdgeTypeDirectionInCodebook,
} from './setEdgeTypeDirection';
import { definitionAsStored } from './utils/helpers';

type Entity = 'node' | 'edge' | 'ego';

type CreateTypePayload<T extends EntityDefinition = EntityDefinition> = {
  entity: Entity;
  type: string;
  configuration: Partial<T>;
};

type UpdateTypePayload = {
  entity: Entity;
  type: string;
  configuration: Partial<EntityDefinition>;
};

type DeleteTypePayload = {
  entity: Entity;
  type: string;
};

type CreateVariablePayload = {
  entity: Entity;
  type?: string;
  variable: string;
  configuration: Variable;
};

type SetLayoutPayload = {
  layoutId: string;
  definition: LayoutDefinition;
};

type DeleteVariablePayload = {
  entity: Entity;
  type?: string;
  variable: string;
};

// Initial state
const initialState: Codebook = {
  edge: {},
  node: {},
};

// Only categorical and ordinal options carry text a researcher typed; a boolean
// variable's options are true and false. It runs on the variable as stored,
// because an edit sends only what changed and so may not say the type.
const withNormalizedOptionValues = (variable: Variable): Variable => {
  if (
    (variable.type !== 'categorical' && variable.type !== 'ordinal') ||
    !Array.isArray(variable.options)
  ) {
    return variable;
  }
  return {
    ...variable,
    options: variable.options.map((option) =>
      typeof option.value === 'string'
        ? { ...option, value: normalizeCodebookName(option.value) }
        : option,
    ),
  };
};

// Async thunks
export const createTypeAsync = createAppAsyncThunk(
  'codebook/createTypeAsync',
  async (
    {
      entity,
      configuration,
    }: { entity: Entity; configuration: Partial<EntityDefinition> },
    { dispatch, getState },
  ) => {
    const type = createEntityTypeId();
    const payload: CreateTypePayload = {
      entity,
      type,
      configuration: definitionAsStored(
        entity,
        configuration,
        size(get(getProtocol(getState()), ['codebook', entity], {})),
        getProtocol(getState())?.localization.locales,
      ),
    };

    dispatch(codebookSlice.actions.createType(payload));
    return { type, entity };
  },
);

export const updateTypeAsync = createAppAsyncThunk(
  'codebook/updateTypeAsync',
  async (
    {
      entity,
      type,
      configuration,
    }: {
      entity: Entity;
      type: string;
      configuration: Partial<EntityDefinition>;
    },
    { dispatch },
  ) => {
    const payload: UpdateTypePayload = {
      entity,
      type,
      configuration: definitionAsStored(entity, configuration),
    };
    dispatch(codebookSlice.actions.updateType(payload));
    return { type, entity };
  },
);

export const createEdgeAsync = createAppAsyncThunk(
  'codebook/createEdgeAsync',
  async (configuration: Partial<EdgeDefinition>, { dispatch, getState }) => {
    const entity: Entity = 'edge';
    const type = createEntityTypeId();

    const payload: CreateTypePayload<EdgeDefinition> = {
      entity,
      type,
      configuration: definitionAsStored(
        entity,
        configuration,
        size(get(getProtocol(getState()), ['codebook', entity], {})),
      ),
    };

    dispatch(codebookSlice.actions.createType(payload));
    return { type, entity };
  },
);

export const createVariableAsync = createAppAsyncThunk(
  'codebook/createVariableAsync',
  async (
    {
      entity,
      type,
      configuration,
    }: { entity: Entity; type?: string; configuration: Partial<Variable> },
    { dispatch, getState },
  ) => {
    const name = normalizeCodebookName(configuration.name ?? '');

    if (name === '') {
      throw new Error(createMessageError(errorMessages.missingName));
    }

    if (!configuration.type) {
      throw new Error(createMessageError(errorMessages.missingType));
    }

    if (!CodebookNameSchema.safeParse(name).success) {
      throw new Error(createMessageError(errorMessages.invalidName));
    }

    const state = getState();
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- name and type are required above; the rest is the variable editor's configuration, which the protocol validation following every codebook change checks
    const safeConfiguration = prune({
      ...configuration,
      name,
    }) as Variable;

    const variables = getVariablesForSubject(state, { entity, type });
    const variableNameExists = Object.values(variables).some(
      (existing) =>
        normalizeForComparison(existing.name) === normalizeForComparison(name),
    );

    // We can't use same variable name twice.
    if (variableNameExists) {
      throw new Error(
        createMessageError(errorMessages.duplicateName, { name }),
      );
    }

    const variable = createVariableId();
    const payload: CreateVariablePayload = {
      entity,
      type,
      variable,
      configuration: safeConfiguration,
    };

    dispatch(codebookSlice.actions.createVariable(payload));
    return { entity, type, variable };
  },
);

export const deleteVariableAsync = createAppAsyncThunk(
  'codebook/deleteVariableAsync',
  async (
    {
      entity,
      type,
      variable,
    }: { entity: Entity; type?: string; variable: string },
    { dispatch, getState },
  ) => {
    const state = getState();
    const isUsed = getIsUsed(state);

    // REJECT rather than resolve `false`. A resolved thunk reads as success to
    // every caller — `useDialog().confirm` closes its dialog and reports done —
    // so the researcher was told a variable had been deleted while it was still
    // there (#1392). The message is researcher-facing: it is rendered verbatim
    // in the confirm dialog's error paragraph.
    if (get(isUsed, variable, false)) {
      throw new Error(createMessageError(errorMessages.attributeInUse));
    }

    const payload: DeleteVariablePayload = { entity, type, variable };
    dispatch(codebookSlice.actions.deleteVariable(payload));
  },
);

/** What a dynamic attribute belongs to. */
type DynamicAttributeOwner = Readonly<{
  entity: Entity | 'interview';
  type?: string | undefined;
}>;

export const deleteDynamicAttributeAsync = createAppAsyncThunk(
  'codebook/deleteDynamicAttributeAsync',
  async (
    { id, ...owner }: DynamicAttributeOwner & Readonly<{ id: string }>,
    { dispatch, getState },
  ) => {
    // Rejects for the same reason as `deleteVariableAsync`.
    if (getDynamicAttributeUses(getState()).has(id)) {
      throw new Error(createMessageError(errorMessages.dynamicAttributeInUse));
    }
    dispatch(codebookSlice.actions.deleteDynamicAttribute({ owner, id }));
  },
);

/**
 * Whether the protocol references this entity type anywhere — the same indexes
 * the Codebook's "used in" tags are built from (`makeGetEntityWithUsage`), read
 * again here at the moment of the write.
 *
 * Asked twice on purpose: a row's `inUse` prop is a render-time snapshot, so a
 * Delete control can be live while the store has already moved on (the same
 * gap #1392 was filed for on variables). `ego` has no types to delete.
 */
const getEntityTypeIsUsed = (
  state: RootState,
  entity: Entity,
  type: string,
): boolean => {
  if (entity === 'ego') return false;
  const typeIndex =
    entity === 'node' ? getNodeIndex(state) : getEdgeIndex(state);
  return utils.buildSearch([typeIndex]).has(type);
};

/**
 * The name of the first edge type whose allowed connections name this node
 * type. Such a rule is never removed along with the node type, so it refuses
 * the deletion with copy that points at the rule instead of at a stage.
 */
const edgeTypeNamingNodeTypeInRule = (
  state: RootState,
  entity: Entity,
  type: string,
): string | undefined => {
  const codebook = getProtocol(state)?.codebook;
  if (entity !== 'node' || !codebook) return undefined;
  const edgeType = Object.entries(codebook.edge ?? {}).find(([edgeTypeId]) =>
    getEndpointRules(codebook, edgeTypeId)?.some(
      ({ sourceType, targetType }) =>
        sourceType === type || targetType === type,
    ),
  );
  if (edgeType === undefined) return undefined;
  const [edgeTypeId, { name }] = edgeType;
  return name ?? edgeTypeId;
};

export const deleteTypeAsync = createAppAsyncThunk(
  'codebook/deleteTypeAsync',
  async (
    { entity, type }: { entity: Entity; type: string },
    { dispatch, getState },
  ) => {
    const state = getState();

    // REJECT rather than resolve, exactly as `deleteVariableAsync` does and for
    // the same reason: a resolved thunk reads as success to every caller —
    // `useDialog().confirm` closes its dialog and reports done — so the
    // researcher was told a type had been deleted while it was still there
    // (#1392, which fixed the variable path and left this one). The message is
    // researcher-facing: it is rendered verbatim in the confirm dialog's error
    // paragraph.
    const ruleEdgeType = edgeTypeNamingNodeTypeInRule(state, entity, type);
    if (ruleEdgeType !== undefined) {
      throw new Error(
        createMessageError(errorMessages.typeNamedByEndpointRule, {
          edgeType: ruleEdgeType,
        }),
      );
    }
    if (getEntityTypeIsUsed(state, entity, type)) {
      throw new Error(createMessageError(errorMessages.typeInUse));
    }

    const payload: DeleteTypePayload = { entity, type };
    dispatch(codebookSlice.actions.deleteType(payload));
  },
);

export const deleteLayoutAsync = createAppAsyncThunk(
  'codebook/deleteLayoutAsync',
  async ({ layoutId }: { layoutId: string }, { dispatch, getState }) => {
    // Rejects for the same reason as `deleteTypeAsync`: the row's Delete
    // control is a render-time snapshot of whether anything names the layout.
    const entry = getLayoutEntries(getState()).find(
      (layout) => layout.id === layoutId,
    );
    if (entry?.inUse) {
      throw new Error(createMessageError(errorMessages.layoutInUse));
    }
    dispatch(codebookSlice.actions.deleteLayout({ layoutId }));
  },
);

// Reducer helpers

/**
 * Writes `definition` as what the codebook draft has of the interview. A
 * codebook contains `interview` only while the interview has definitions, so
 * an empty definition removes it.
 */
export const writeInterview = (
  codebook: Codebook,
  definition: InterviewDefinition,
): void => {
  if (isEmptyInterviewSection(definition)) {
    delete codebook.interview;
  } else {
    codebook.interview = definition;
  }
};

/**
 * An owner in the codebook without its dynamic attribute `id`, and without the
 * conditions and functions that nothing else in it reads.
 */
const withoutDynamicAttribute = <
  T extends Pick<InterviewDefinition, 'dynamicAttributes'>,
>(
  definition: T | undefined,
  id: string,
): T => {
  const { dynamicAttributes = {}, ...rest } = definition ?? {};
  const kept = omit(dynamicAttributes, id);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the owner that was given, with one entry of an optional record left out
  return withoutUnusedTextDefinitions(
    {
      ...rest,
      ...(size(kept) > 0 && { dynamicAttributes: kept }),
    },
    undefined,
  ) as T;
};

const getStateWithUpdatedType = (
  state: Codebook,
  entity: Entity,
  type: string | undefined,
  configuration: Partial<EntityDefinition>,
): Codebook => {
  if (entity !== 'ego' && !type) {
    throw Error('Type must be specified for non ego nodes');
  }

  const entityConfiguration =
    entity === 'ego' || type === undefined
      ? configuration
      : {
          ...state[entity],
          [type]: configuration,
        };

  return {
    ...state,
    [entity]: entityConfiguration,
  };
};

const getStateWithNewVariable = (
  state: Codebook,
  entity: Entity,
  type: string | undefined,
  variable: string,
  configuration: Variable,
): Codebook => {
  if (entity !== 'ego' && !type) {
    throw Error('Type must be specified for non ego nodes');
  }

  const existingTypeConfig =
    entity === 'ego' || type === undefined ? state.ego : state[entity]?.[type];
  const typeConfiguration: Partial<EntityDefinition> = existingTypeConfig ?? {};

  const newVariables: Record<string, Variable> = {
    ...existingTypeConfig?.variables,
    [variable]: withNormalizedOptionValues(configuration),
  };

  return getStateWithUpdatedType(state, entity, type, {
    ...typeConfiguration,
    variables: newVariables,
  });
};

// Codebook slice
const codebookSlice = createSlice({
  name: 'codebook',
  initialState,
  reducers: {
    createType: (state, action: PayloadAction<CreateTypePayload>) => {
      const { entity, type, configuration } = action.payload;
      return getStateWithUpdatedType(state, entity, type, configuration);
    },
    updateType: (state, action: PayloadAction<UpdateTypePayload>) => {
      const { entity, type, configuration } = action.payload;
      return getStateWithUpdatedType(state, entity, type, configuration);
    },
    deleteType: (state, action: PayloadAction<DeleteTypePayload>) => {
      const { entity, type } = action.payload;
      if (entity === 'ego') {
        return state;
      }
      return {
        ...state,
        [entity]: {
          ...omit(state[entity], type),
        },
      };
    },
    createVariable: (state, action: PayloadAction<CreateVariablePayload>) => {
      const { entity, type, variable, configuration } = action.payload;
      return getStateWithNewVariable(
        state,
        entity,
        type,
        variable,
        configuration,
      );
    },
    setInterview: (
      state,
      action: PayloadAction<{ definition: InterviewDefinition }>,
    ) => {
      writeInterview(state, action.payload.definition);
    },
    setLayout: (state, action: PayloadAction<SetLayoutPayload>) => {
      const { layoutId, definition } = action.payload;
      return {
        ...state,
        layouts: { ...state.layouts, [layoutId]: definition },
      };
    },
    deleteLayout: (state, action: PayloadAction<{ layoutId: string }>) => {
      const { layoutId } = action.payload;
      const { [layoutId]: _deleted, ...layouts } = state.layouts ?? {};
      const { layouts: _layouts, ...rest } = state;
      const withoutRosterNames =
        rest.node === undefined
          ? rest
          : {
              ...rest,
              node: Object.fromEntries(
                Object.entries(rest.node).map(([type, definition]) => [
                  type,
                  withoutRosterLayoutNamesOf(definition, layoutId),
                ]),
              ),
            };
      // A codebook with no layouts holds no `layouts` record at all.
      return Object.keys(layouts).length === 0
        ? withoutRosterNames
        : { ...withoutRosterNames, layouts };
    },
    deleteDynamicAttribute: (
      state,
      action: PayloadAction<
        Readonly<{ owner: DynamicAttributeOwner; id: string }>
      >,
    ) => {
      const { owner, id } = action.payload;
      const { entity, type } = owner;
      if (entity === 'interview') {
        writeInterview(state, withoutDynamicAttribute(state.interview, id));
        return;
      }
      if (entity === 'ego') {
        if (state.ego) state.ego = withoutDynamicAttribute(state.ego, id);
        return;
      }
      const types = state[entity];
      const definition = type === undefined ? undefined : types?.[type];
      if (types && type !== undefined && definition) {
        types[type] = withoutDynamicAttribute(definition, id);
      }
    },
    deleteVariable: (state, action: PayloadAction<DeleteVariablePayload>) => {
      const { entity, type, variable } = action.payload;
      const variablePath =
        entity !== 'ego'
          ? `${type}.variables.${variable}`
          : `variables.${variable}`;

      return {
        ...state,
        [entity]: {
          ...omit(state[entity], variablePath),
        },
      };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(deleteStage, (state, action) => {
        if (!action.payload.clearEncryptedVariables) return;

        for (const nodeType of Object.values(state.node ?? {})) {
          for (const variable of Object.values(nodeType.variables ?? {})) {
            delete variable.encrypted;
          }
        }
      })
      .addCase(setEdgeTypeDirection, (state, action) => {
        setEdgeTypeDirectionInCodebook(state, action.payload);
      });
  },
});

export const { deleteLayout, setInterview, setLayout } = codebookSlice.actions;

// Export the reducer as default
export default codebookSlice.reducer;
