'use client';

import { find } from 'es-toolkit/compat';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import { cx } from '@codaco/fresco-ui/utils/cva';
import { isDirectedEdgeType } from '@codaco/protocol-validation';
import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import Node from '../../components/ConnectedNode';
import { writeSubmissionResult } from '../../forms/writeSubmissionResult';
import useReadyForNextStage from '../../hooks/useReadyForNextStage';
import { useStageSelector } from '../../hooks/useStageSelector';
import {
  getNetworkEdgesForType,
  getNetworkNodes,
  makeGetEdgeColor,
} from '../../selectors/session';
import type { AttributePatch } from '../../store/entityAttributePatch';
import { getCodebook } from '../../store/modules/protocol';
import { updateEdge } from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { StageProps } from '../../types';
import { edgeColorMap } from '../../utils/edgeColorMap';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';
import JoinedPair from '../SlidesForm/JoinedPair';
import SlidesForm from '../SlidesForm/SlidesForm';
import { withReciprocalPairsTogether } from './reciprocalOrder';

const person = (node: NcNode | undefined) =>
  node
    ? {
        id: node[entityPrimaryKeyProperty],
        content: (
          <Node nodeId={node[entityPrimaryKeyProperty]} type={node.type} />
        ),
      }
    : null;

/**
 * The two people an edge joins, source first and target second, each in
 * their own type's style. An edge of a directed type ends in an arrowhead at
 * the target.
 */
function EdgeHeader({ item }: { item: NcEdge }) {
  const getEdgeColor = useMemo(() => makeGetEdgeColor(), []);
  const edgeColor = useStageSelector(getEdgeColor);
  const nodes = useStageSelector(getNetworkNodes);
  const codebook = useSelector(getCodebook);
  const directed = isDirectedEdgeType(codebook, item.type);

  const fromNode = find(nodes, [entityPrimaryKeyProperty, item.from]);
  const toNode = find(nodes, [entityPrimaryKeyProperty, item.to]);
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);
  // Screen-reader-only English: the arrowhead it describes has no wording of
  // its own in the protocol.
  const directionLabel = `From ${fromLabel ?? 'the first person'} to ${toLabel ?? 'the second person'}`;

  return (
    <JoinedPair
      from={person(fromNode)}
      to={person(toNode)}
      connection={{
        id: item[entityPrimaryKeyProperty],
        content: (
          <div
            className={cx(
              edgeColorMap[edgeColor],
              'mx-[-1.5rem] flex h-2 w-32 items-center justify-end bg-(--edge-color)',
            )}
          >
            {directed && (
              <>
                <span className="sr-only" lang="en">
                  {directionLabel}
                </span>
                <svg
                  aria-hidden
                  data-edge-arrowhead
                  viewBox="0 0 16 16"
                  className="me-8 size-8 shrink-0 fill-(--edge-color) rtl:-scale-x-100"
                >
                  <polygon points="0,0 16,8 0,16" />
                </svg>
              </>
            )}
          </div>
        ),
      }}
    />
  );
}

const AlterEdgeForm = (props: StageProps<'AlterEdgeForm'>) => {
  const { stage } = props;
  const edges = useStageSelector(getNetworkEdgesForType);
  const items = useMemo(() => withReciprocalPairsTogether(edges), [edges]);
  const dispatch = useAppDispatch();
  const [isFormReady, setIsFormReady] = useState(false);

  const handleUpdateItem = useCallback(
    async (id: string, attributePatch: AttributePatch) =>
      writeSubmissionResult(
        await dispatch(
          updateEdge({
            edgeId: id,
            attributePatch,
          }),
        ),
      ),
    [dispatch],
  );

  const renderHeader = useCallback((item: NcNode | NcEdge) => {
    if (!('from' in item)) return null;
    return <EdgeHeader item={item} />;
  }, []);

  const { moveForward } = props.getNavigationHelpers();

  // Navigation passes this stage while it has nothing to ask about (see
  // buildStageAvailabilityMap). A participant can still open it from the
  // stages menu, and then it shows nothing and next leaves it: SlidesForm lets
  // an empty list through, and with no form mounted there is nothing to check.
  const isEmpty = items.length === 0;
  const { updateReady } = useReadyForNextStage();
  useEffect(() => {
    if (isEmpty) updateReady(true);
  }, [isEmpty, updateReady]);

  if (isEmpty) return <div className="interface" />;

  // SlidesForm's root `flex-auto` needs a `flex flex-col` parent with real
  // height to propagate a height down to its ScrollArea; otherwise the scroll
  // viewport collapses to zero. `data-stage-ready` marks the end of the
  // entrance fade, so the first field is settled before it is interacted with.
  return (
    <motion.div
      className="flex w-full flex-auto flex-col overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      onAnimationComplete={() => setIsFormReady(true)}
      data-stage-section="form"
      data-stage-ready={isFormReady ? 'true' : undefined}
    >
      <SlidesForm
        updateItem={handleUpdateItem}
        items={items}
        subject={stage.subject}
        form={stage.form}
        moveForward={moveForward}
        renderHeader={renderHeader}
        header="pair"
        form_kind="alter_edge"
      />
    </motion.div>
  );
};

export default AlterEdgeForm;
