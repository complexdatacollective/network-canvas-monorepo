import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
const errorMessages = defineMessages({
  attributeInUse: {
    id: 'architect.codebook.error.attributeInUse',
    defaultMessage:
      'This attribute is in use and cannot be deleted. Remove it from the places listed under “Used in” first.',
    description:
      'Error shown in the confirmation dialog on the Codebook page of Architect when the researcher tries to delete an attribute or a dynamic attribute that a stage or another part of the codebook still uses. “Used in” is the heading of the column that lists those places.',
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
});
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { get, omit, size } from 'es-toolkit/compat';

import { isEmptyInterviewSection } from '@codaco/protocol-builder-core/sections/protocol-document';
import { clearEncryptedAttributes } from '@codaco/protocol-builder-core/stages/encryptedAttributes';
import {
  createEntityTypeId,
  type Codebook,
  type EdgeDefinition,
  type EntityDefinition,
  type InterviewDefinition,
  type LayoutDefinition,
  withoutRosterLayoutNamesOf,
} from '@codaco/protocol-validation';
import { getEndpointRules } from '@codaco/protocol-validation/edge-type-rules';
import { createAppAsyncThunk } from '~/ducks/createAppAsyncThunk';
import type { RootState } from '~/ducks/store';
import { getIsUsed } from '~/selectors/codebook/isUsed';
import { getEntityTypeUsageHitsById } from '~/selectors/indexes';
import { getProtocol } from '~/selectors/protocol';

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

/**
 * Whether the protocol references this entity type anywhere — the same hits
 * the Codebook's "used in" tags are built from (`entityWithUsageOf`), read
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
): boolean => entity !== 'ego' && getEntityTypeUsageHitsById(state).has(type);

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

        Object.values(state.node ?? {}).forEach(clearEncryptedAttributes);
      })
      .addCase(setEdgeTypeDirection, (state, action) => {
        setEdgeTypeDirectionInCodebook(state, action.payload);
      });
  },
});

export const { deleteLayout, setInterview, setLayout } = codebookSlice.actions;

// Export the reducer as default
export default codebookSlice.reducer;
