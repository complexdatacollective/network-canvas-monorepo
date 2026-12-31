import { invariant } from 'es-toolkit';
import { v4 as uuid } from 'uuid';

import {
  edgeTypeAllowsEndpoints,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import {
  type VariableValue,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  entitySecureAttributesMeta,
  isNetworkComposerStageMetadata,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';
import { findEdge } from '@codaco/shared-consts/edge-identity';

import type { AttributePatch } from '../../store/entityAttributePatch';
import { getCodebook } from '../../store/modules/protocol';
import {
  addEdge,
  addNode,
  deleteEdge,
  deleteNode,
  type NodeAttributeSnapshot,
  restoreNetwork,
  restoreNode,
  restoreNodeAttributes,
  updateEdge,
  updateNode,
  updateStageMetadata,
} from '../../store/modules/session';
import type { AppDispatch } from '../../store/store';
import { isPosition } from './gridPlacement';
import type { UndoCommand, UndoStoreApi } from './useUndoStore';

type Position = { x: number; y: number };

/** What a new person of one node entry is made from. */
export type ComposerNodeKind = Readonly<{
  type: string;
  quickAdd: string;
  /** Whether the quick-add variable is marked encrypted in the codebook. */
  useEncryption: boolean;
}>;

type CreateComposerActionsArgs = {
  /** The node types of the stage's node entries. */
  nodeTypes: readonly string[];
  layoutId: string;
  /** Whether the layout is automatic before the participant switches it. */
  automaticLayoutDefault: boolean;
  currentStep: number;
  undoStore: UndoStoreApi;
  dispatch: AppDispatch;
};

// Every change is made in the undo store's queue, so it can be made later
// than it was asked for. Whatever it depends on is therefore read when it is
// made, not when it is asked for.

/**
 * Where a new person goes, or how to choose it from where the people already
 * on the stage are when the person is added.
 */
type Placement = Position | ((occupied: Position[]) => Position);

/**
 * The patch to save, or how to build it when the save is made, after every
 * change, undo and redo asked for before it. Building null saves nothing.
 */
type PatchToSave = AttributePatch | (() => AttributePatch | null);

const buildPatch = (patchToSave: PatchToSave) =>
  typeof patchToSave === 'function' ? patchToSave() : patchToSave;

type ComposerActions = {
  createNodeAt: (
    kind: ComposerNodeKind,
    name: string,
    placement: Placement,
  ) => Promise<string>;
  /**
   * Connects two people with a relationship of `edgeType`, or removes the one
   * they already have.
   */
  toggleEdge: (from: string, to: string, edgeType: string) => Promise<void>;
  deleteNodeById: (id: string) => Promise<void>;
  deleteNodesById: (ids: string[]) => Promise<void>;
  deleteEdgeById: (id: string) => Promise<void>;
  /**
   * Turns a directed edge round, keeping its attributes, as one step. Resolves
   * to the id of the reversed edge, or to undefined when nothing changed:
   * the edge is gone, the edge the other way round already exists, or the
   * edge type's endpoint rules do not allow it the other way round.
   * `onReversed` is told the reversed edge's id before the original goes, so
   * a selection can move to it without a moment where neither is selected.
   */
  reverseEdge: (
    id: string,
    onReversed?: (reversedId: string) => void,
  ) => Promise<string | undefined>;
  /** Deletes several edges as one step (both edges of a reciprocal line). */
  deleteEdgesById: (ids: readonly string[]) => Promise<void>;
  updateNodeAttributes: (
    id: string,
    attributePatch: PatchToSave,
    coalesceKey?: string,
  ) => Promise<void>;
  updateEdgeAttributes: (
    id: string,
    attributePatch: PatchToSave,
    coalesceKey?: string,
  ) => Promise<void>;
  /**
   * Moves a person. The move can be undone when they had a position before
   * it; a person the automatic layout placed has none of their own yet.
   */
  repositionNode: (id: string, position: Position) => Promise<void>;
  toggleGroupMembership: (
    id: string,
    variable: string,
    value: string,
  ) => Promise<void>;
  setGroupMembership: (
    ids: string[],
    variable: string,
    value: string,
    member: boolean,
  ) => Promise<void>;
  /**
   * Saves where someone was moved to, at once and outside the history. In
   * automatic layout the layout decides where they come to rest, so the move
   * is no step of the participant's own to undo, but it is kept if they leave
   * the stage before the layout settles.
   */
  placeNode: (id: string, position: Position) => Promise<void>;
  /**
   * Switches the automatic layout on or off, whichever it is when the switch
   * is made, so every switch changes it and is a step of its own. Switching it
   * on moves everyone, so undoing that puts everyone back where they were.
   * Switching it off keeps everyone where they are shown, which
   * `readShownPositions` reads.
   */
  toggleAutomaticLayout: (
    readShownPositions: () => ReadonlyMap<string, Position>,
  ) => Promise<void>;
};

// Node undo and redo put stored state back verbatim instead of replaying a
// write: an encrypted value can only be read with the IV it was stored with,
// and only on the node it was encrypted for, so a value travels with its
// secure-attribute metadata and a node comes back under its own id.
function snapshotAttributes(
  node: NcNode | undefined,
  keys: readonly string[],
): NodeAttributeSnapshot {
  const attributes = node?.[entityAttributesProperty] ?? {};
  const secureAttributes = node?.[entitySecureAttributesMeta] ?? {};

  return Object.fromEntries(
    keys.map((key): [string, NodeAttributeSnapshot[string]] => {
      const value = Object.hasOwn(attributes, key) ? attributes[key] : null;
      if (value === null || value === undefined) return [key, null];
      const secure = Object.hasOwn(secureAttributes, key)
        ? secureAttributes[key]
        : undefined;
      return [key, secure ? { value, secure } : { value }];
    }),
  );
}

// Categorical group membership is stored as an array of string values (a node
// can belong to several groups of the same variable). Normalise any prior
// value (array / scalar / null) into that shape.
function normalizeGroupValues(raw: unknown): string[] {
  if (raw == null) return [];
  return (Array.isArray(raw) ? raw : [raw])
    .filter(
      (value): value is string | number =>
        typeof value === 'string' || typeof value === 'number',
    )
    .map(String);
}

export function createComposerActions({
  nodeTypes,
  layoutId,
  automaticLayoutDefault,
  currentStep,
  undoStore,
  dispatch,
}: CreateComposerActionsArgs): ComposerActions {
  function readNode(id: string): NcNode | undefined {
    return dispatch((_, getState) =>
      getState().session.network.nodes.find(
        (n) => n[entityPrimaryKeyProperty] === id,
      ),
    );
  }

  function readStageNodes(): NcNode[] {
    return dispatch((_, getState) =>
      getState().session.network.nodes.filter((n) =>
        nodeTypes.includes(n.type),
      ),
    );
  }

  function readOccupiedPositions(): Position[] {
    return readStageNodes()
      .map((n) => n[entityAttributesProperty][layoutId])
      .filter(isPosition);
  }

  function readAutomaticLayout(): boolean {
    const metadata = dispatch(
      (_, getState) => getState().session.stageMetadata?.[currentStep],
    );
    return isNetworkComposerStageMetadata(metadata)
      ? metadata.automaticLayout
      : automaticLayoutDefault;
  }

  function writeAutomaticLayout(enabled: boolean) {
    dispatch(
      updateStageMetadata({
        currentStep,
        metadata: { automaticLayout: enabled },
      }),
    );
  }

  function readEdges(): NcEdge[] {
    return dispatch((_, getState) => getState().session.network.edges);
  }

  function readIncidentEdges(ids: ReadonlySet<string>): NcEdge[] {
    return dispatch((_, getState) =>
      getState().session.network.edges.filter(
        (e) => ids.has(e.from) || ids.has(e.to),
      ),
    );
  }

  function readEdge(id: string): NcEdge | undefined {
    return readEdges().find((e) => e[entityPrimaryKeyProperty] === id);
  }

  // Edge undo and redo put captured edges back under their own ids, so the
  // other steps of the history that name an edge still find it. `replacing`
  // edges go in the same change, so there is never a moment with neither.
  function restoreEdges(
    edges: readonly NcEdge[],
    replacing: readonly string[] = [],
  ) {
    dispatch((_, getState) => {
      const { network, stageMetadata } = getState().session;
      const removed = new Set([
        ...replacing,
        ...edges.map((edge) => edge[entityPrimaryKeyProperty]),
      ]);
      dispatch(
        restoreNetwork({
          nodes: network.nodes,
          edges: [
            ...network.edges.filter(
              (edge) => !removed.has(edge[entityPrimaryKeyProperty]),
            ),
            ...edges,
          ],
          stageMetadata,
        }),
      );
    });
  }

  async function createNodeAt(
    { type, quickAdd, useEncryption }: ComposerNodeKind,
    name: string,
    placement: Placement,
  ): Promise<string> {
    const id = uuid();

    await undoStore.getState().record(async () => {
      const position =
        typeof placement === 'function'
          ? placement(readOccupiedPositions())
          : placement;
      await dispatch(
        addNode({
          type,
          attributeData: {
            [quickAdd]: name,
            [layoutId]: position,
          },
          modelData: { [entityPrimaryKeyProperty]: id },
          useEncryption,
          currentStep,
        }),
      ).unwrap();

      const created = readNode(id);
      invariant(created, 'The created node is missing from the network');

      return {
        label: `Add node`,
        undo: () => {
          dispatch(deleteNode(id));
        },
        redo: () => {
          dispatch(restoreNode(created));
        },
      };
    });

    return id;
  }

  async function connect(
    from: string,
    to: string,
    edgeType: string,
  ): Promise<UndoCommand> {
    const { edgeId } = await dispatch(
      addEdge({ from, to, type: edgeType, currentStep }),
    ).unwrap();

    const created = readEdge(edgeId);
    invariant(created, 'The created edge is missing from the network');

    return {
      label: `Connect nodes`,
      undo: () => {
        dispatch(deleteEdge(edgeId));
      },
      redo: () => {
        restoreEdges([created]);
      },
    };
  }

  function removeEdge(edgeSnapshot: NcEdge): UndoCommand {
    const edgeId = edgeSnapshot[entityPrimaryKeyProperty];
    dispatch(deleteEdge(edgeId));

    return {
      label: `Delete edge`,
      undo: () => {
        restoreEdges([edgeSnapshot]);
      },
      redo: () => {
        dispatch(deleteEdge(edgeId));
      },
    };
  }

  async function toggleEdge(
    from: string,
    to: string,
    edgeType: string,
  ): Promise<void> {
    await undoStore.getState().record(async () => {
      const directed = dispatch((_, getState) =>
        isDirectedEdgeType(getCodebook(getState()), edgeType),
      );
      const existing = findEdge(
        readEdges(),
        { from, to, type: edgeType },
        directed,
      );
      return existing ? removeEdge(existing) : connect(from, to, edgeType);
    });
  }

  async function deleteNodeById(id: string): Promise<void> {
    await undoStore.getState().record(async () => {
      // Capture the node and its incident edges before deleting: the reducer
      // cascades edge removal.
      const nodeSnapshot = readNode(id);
      const edgeSnapshots = readIncidentEdges(new Set([id]));

      dispatch(deleteNode(id));

      if (!nodeSnapshot) return null;

      return {
        label: `Delete node`,
        undo: () => {
          dispatch(restoreNode(nodeSnapshot));
          restoreEdges(edgeSnapshots);
        },
        redo: () => {
          dispatch(deleteNode(id));
        },
      };
    });
  }

  async function deleteNodesById(ids: string[]): Promise<void> {
    if (ids.length === 0) return;

    await undoStore.getState().record(async () => {
      // Capture every node and its incident edges before any deletion; an
      // edge joining two deleted nodes is captured once.
      const capturedNodes = ids.flatMap((id) => readNode(id) ?? []);
      const capturedEdges = readIncidentEdges(new Set(ids));

      // Delete all nodes (the reducer cascades incident edge removal).
      for (const id of ids) {
        dispatch(deleteNode(id));
      }

      return {
        label: `Delete ${ids.length} nodes`,
        undo: () => {
          for (const node of capturedNodes) {
            dispatch(restoreNode(node));
          }
          restoreEdges(capturedEdges);
        },
        redo: () => {
          for (const node of capturedNodes) {
            dispatch(deleteNode(node[entityPrimaryKeyProperty]));
          }
        },
      };
    });
  }

  async function deleteEdgeById(id: string): Promise<void> {
    await undoStore.getState().record(async () => {
      const edge = readEdge(id);
      return edge ? removeEdge(edge) : null;
    });
  }

  async function reverseEdge(
    id: string,
    onReversed?: (reversedId: string) => void,
  ): Promise<string | undefined> {
    let reversedId: string | undefined;
    await undoStore.getState().record(async () => {
      const edges = readEdges();
      const original = edges.find((e) => e[entityPrimaryKeyProperty] === id);
      if (!original) return null;
      const reversed = {
        from: original.to,
        to: original.from,
        type: original.type,
      };
      if (findEdge(edges, reversed, true)) return null;
      const source = readNode(reversed.from);
      const target = readNode(reversed.to);
      if (!source || !target) return null;
      const allowed = dispatch((_, getState) =>
        edgeTypeAllowsEndpoints(
          getCodebook(getState()),
          reversed.type,
          source.type,
          target.type,
        ),
      );
      if (!allowed) return null;

      // The reversed edge is added before the original goes, so there is
      // never a moment with neither.
      const { edgeId: addedId } = await dispatch(
        addEdge({
          ...reversed,
          attributeData: original[entityAttributesProperty],
          currentStep,
        }),
      ).unwrap();
      const added = readEdge(addedId);
      invariant(added, 'The reversed edge is missing from the network');
      reversedId = addedId;
      onReversed?.(addedId);
      dispatch(deleteEdge(id));

      return {
        label: `Reverse edge`,
        undo: () => {
          restoreEdges([original], [addedId]);
        },
        redo: () => {
          restoreEdges([added], [id]);
        },
      };
    });
    return reversedId;
  }

  async function deleteEdgesById(ids: readonly string[]): Promise<void> {
    await undoStore.getState().record(async () => {
      const commands = readEdges()
        .filter((e) => ids.includes(e[entityPrimaryKeyProperty]))
        .map(removeEdge);
      if (commands.length === 0) return null;
      return {
        label: `Delete ${commands.length} edges`,
        undo: async () => {
          for (const command of commands) await command.undo();
        },
        redo: async () => {
          for (const command of commands) await command.redo();
        },
      };
    });
  }

  async function updateNodeAttributes(
    id: string,
    patchToSave: PatchToSave,
    coalesceKey?: string,
  ): Promise<void> {
    await undoStore.getState().record(async () => {
      const attributePatch = buildPatch(patchToSave);
      if (attributePatch === null) return null;

      const editedKeys = [
        ...new Set([
          ...Object.keys(attributePatch.set),
          ...attributePatch.unset,
        ]),
      ];
      const before = snapshotAttributes(readNode(id), editedKeys);

      await dispatch(
        updateNode({ nodeId: id, attributePatch, currentStep }),
      ).unwrap();

      const after = snapshotAttributes(readNode(id), editedKeys);

      return {
        label: `Update node attributes`,
        coalesceKey,
        undo: () => {
          dispatch(restoreNodeAttributes({ nodeId: id, snapshot: before }));
        },
        redo: () => {
          dispatch(restoreNodeAttributes({ nodeId: id, snapshot: after }));
        },
      };
    });
  }

  async function updateEdgeAttributes(
    id: string,
    patchToSave: PatchToSave,
    coalesceKey?: string,
  ): Promise<void> {
    await undoStore.getState().record(async () => {
      const attributePatch = buildPatch(patchToSave);
      if (attributePatch === null) return null;

      let priorAttributes: NcEdge[typeof entityAttributesProperty] = {};

      dispatch((_, getState) => {
        const { session: sessionState } = getState() as {
          session: { network: { edges: NcEdge[] } };
        };
        const edge = sessionState.network.edges.find(
          (e) => e[entityPrimaryKeyProperty] === id,
        );
        if (edge) {
          priorAttributes = edge[entityAttributesProperty];
        }
      });

      await dispatch(updateEdge({ edgeId: id, attributePatch })).unwrap();

      const editedKeys = [
        ...new Set([
          ...Object.keys(attributePatch.set),
          ...attributePatch.unset,
        ]),
      ];
      const inverseSet: Record<string, VariableValue> = {};
      const inverseUnset: string[] = [];

      for (const key of editedKeys) {
        const priorValue = priorAttributes[key];
        if (
          Object.hasOwn(priorAttributes, key) &&
          priorValue !== null &&
          priorValue !== undefined
        ) {
          inverseSet[key] = priorValue;
        } else {
          inverseUnset.push(key);
        }
      }

      const inversePatch: AttributePatch = {
        set: inverseSet,
        unset: inverseUnset,
      };

      return {
        label: `Update edge attributes`,
        coalesceKey,
        undo: async () => {
          await dispatch(
            updateEdge({ edgeId: id, attributePatch: inversePatch }),
          ).unwrap();
        },
        redo: async () => {
          await dispatch(updateEdge({ edgeId: id, attributePatch })).unwrap();
        },
      };
    });
  }

  async function repositionNode(id: string, position: Position): Promise<void> {
    await undoStore.getState().record(async () => {
      const prior = readNode(id)?.[entityAttributesProperty][layoutId];
      const previous = isPosition(prior) ? prior : null;

      await dispatch(
        updateNode({
          nodeId: id,
          attributePatch: {
            set: { [layoutId]: position },
            unset: [],
          },
          currentStep,
        }),
      ).unwrap();

      if (previous === null) return null;

      return {
        label: `Move node`,
        undo: async () => {
          await dispatch(
            updateNode({
              nodeId: id,
              attributePatch: {
                set: { [layoutId]: previous },
                unset: [],
              },
              currentStep,
            }),
          ).unwrap();
        },
        redo: async () => {
          await dispatch(
            updateNode({
              nodeId: id,
              attributePatch: {
                set: { [layoutId]: position },
                unset: [],
              },
              currentStep,
            }),
          ).unwrap();
        },
      };
    });
  }

  type GroupValuesSnapshot = {
    values: string[];
    present: boolean;
  };

  function readGroupValues(id: string, variable: string): GroupValuesSnapshot {
    let snapshot: GroupValuesSnapshot = { values: [], present: false };
    dispatch((_, getState) => {
      const { session: sessionState } = getState() as {
        session: { network: { nodes: NcNode[] } };
      };
      const node = sessionState.network.nodes.find(
        (n) => n[entityPrimaryKeyProperty] === id,
      );
      if (node) {
        const attributes = node[entityAttributesProperty];
        const raw = attributes[variable];
        snapshot = {
          values: normalizeGroupValues(raw),
          present:
            Object.hasOwn(attributes, variable) &&
            raw !== null &&
            raw !== undefined,
        };
      }
    });
    return snapshot;
  }

  async function toggleGroupMembership(
    id: string,
    variable: string,
    value: string,
  ): Promise<void> {
    await undoStore.getState().record(async () => {
      const prior = readGroupValues(id, variable);
      const next = prior.values.includes(value)
        ? prior.values.filter((v) => v !== value)
        : [...prior.values, value];

      await dispatch(
        updateNode({
          nodeId: id,
          attributePatch: { set: { [variable]: next }, unset: [] },
          currentStep,
        }),
      ).unwrap();

      return {
        label: `Toggle group membership`,
        undo: async () => {
          await dispatch(
            updateNode({
              nodeId: id,
              attributePatch: prior.present
                ? { set: { [variable]: prior.values }, unset: [] }
                : { set: {}, unset: [variable] },
              currentStep,
            }),
          ).unwrap();
        },
        redo: async () => {
          await dispatch(
            updateNode({
              nodeId: id,
              attributePatch: { set: { [variable]: next }, unset: [] },
              currentStep,
            }),
          ).unwrap();
        },
      };
    });
  }

  async function setGroupMembership(
    ids: string[],
    variable: string,
    value: string,
    member: boolean,
  ): Promise<void> {
    await undoStore.getState().record(async () => {
      const changes: {
        id: string;
        prior: GroupValuesSnapshot;
        next: string[];
      }[] = [];
      for (const id of ids) {
        const prior = readGroupValues(id, variable);
        if (prior.values.includes(value) === member) continue;
        changes.push({
          id,
          prior,
          next: member
            ? [...prior.values, value]
            : prior.values.filter((groupValue) => groupValue !== value),
        });
      }

      if (changes.length === 0) return null;

      for (const { id, next } of changes) {
        await dispatch(
          updateNode({
            nodeId: id,
            attributePatch: { set: { [variable]: next }, unset: [] },
            currentStep,
          }),
        ).unwrap();
      }

      return {
        label: `${member ? 'Add' : 'Remove'} ${changes.length} ${member ? 'to' : 'from'} group`,
        undo: async () => {
          for (const { id, prior } of changes) {
            await dispatch(
              updateNode({
                nodeId: id,
                attributePatch: prior.present
                  ? { set: { [variable]: prior.values }, unset: [] }
                  : { set: {}, unset: [variable] },
                currentStep,
              }),
            ).unwrap();
          }
        },
        redo: async () => {
          for (const { id, next } of changes) {
            await dispatch(
              updateNode({
                nodeId: id,
                attributePatch: { set: { [variable]: next }, unset: [] },
                currentStep,
              }),
            ).unwrap();
          }
        },
      };
    });
  }

  async function placeNode(id: string, position: Position): Promise<void> {
    await dispatch(
      updateNode({
        nodeId: id,
        attributePatch: { set: { [layoutId]: position }, unset: [] },
        currentStep,
      }),
    ).unwrap();
  }

  // The automatic layout saves positions only when it settles, so where
  // someone is shown can be newer than where they are saved.
  async function saveShownPositions(
    readShownPositions: () => ReadonlyMap<string, Position>,
  ): Promise<void> {
    const unsaved = [...readShownPositions()].filter(([id, shown]) => {
      const node = readNode(id);
      if (!node) return false;
      const saved = node[entityAttributesProperty][layoutId];
      return !isPosition(saved) || saved.x !== shown.x || saved.y !== shown.y;
    });
    await Promise.all(unsaved.map(([id, position]) => placeNode(id, position)));
  }

  async function toggleAutomaticLayout(
    readShownPositions: () => ReadonlyMap<string, Position>,
  ): Promise<void> {
    await undoStore.getState().record(async () => {
      if (readAutomaticLayout()) {
        await saveShownPositions(readShownPositions);
        writeAutomaticLayout(false);

        return {
          label: `Turn off automatic layout`,
          undo: () => {
            writeAutomaticLayout(true);
          },
          redo: async () => {
            await saveShownPositions(readShownPositions);
            writeAutomaticLayout(false);
          },
        };
      }

      const before = readStageNodes().map((node) => ({
        id: node[entityPrimaryKeyProperty],
        snapshot: snapshotAttributes(node, [layoutId]),
      }));
      writeAutomaticLayout(true);

      return {
        label: `Turn on automatic layout`,
        // Synchronous, so no position the layout saves can land between
        // turning it off and putting everyone back.
        undo: () => {
          writeAutomaticLayout(false);
          for (const { id, snapshot } of before) {
            dispatch(restoreNodeAttributes({ nodeId: id, snapshot }));
          }
        },
        redo: () => {
          writeAutomaticLayout(true);
        },
      };
    });
  }

  return {
    createNodeAt,
    toggleEdge,
    deleteNodeById,
    deleteNodesById,
    deleteEdgeById,
    reverseEdge,
    deleteEdgesById,
    updateNodeAttributes,
    updateEdgeAttributes,
    repositionNode,
    toggleGroupMembership,
    setGroupMembership,
    placeNode,
    toggleAutomaticLayout,
  };
}
