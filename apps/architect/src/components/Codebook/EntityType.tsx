import { createElement, useCallback, useMemo } from 'react';
import { compose } from 'react-recompose';
import { connect, useSelector } from 'react-redux';
import { Link } from 'wouter';

import { commonMessages } from '@codaco/app-i18n/common';
import { type IntlShape, defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import {
  type ColorReference,
  getLayoutsOfNodeType,
  type NodeDefinition,
  type NodeShapeReference,
} from '@codaco/protocol-validation';
import { ensureError } from '@codaco/shared-consts';
import { useAppDispatch } from '~/ducks/hooks';
import { deleteTypeAsync } from '~/ducks/modules/protocol/codebook';
import type { RootState } from '~/ducks/store';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';
import { getProtocol } from '~/selectors/protocol';
import scrollTo from '~/utils/scrollTo';

import { layoutAnchorId } from './codebookLinks';
import { edgeTypeConnections } from './edgeTypeConnections';
import EntityIcon from './EntityIcon';
import { filterEntityType, layoutMatchesFilter } from './filterEntityType';
import { getEntityProperties } from './helpers';
import Variables from './Variables';
const messages = defineMessages({
  cannotDeleteType: {
    id: 'architect.codebook.entityType.cannotDeleteType',
    defaultMessage: 'Cannot delete type',
    description:
      'Title of the dialog shown when the researcher tries to delete a node type or edge type that stages still use.',
  },
  theCannotBeDeletedAsIt: {
    id: 'architect.codebook.entityType.theCannotBeDeletedAsIt',
    defaultMessage:
      'The {name} {entity, select, node {node} edge {edge} other {ego}} cannot be deleted as it is currently in use.',
    description:
      'Body of the dialog explaining that a node type or edge type cannot be deleted because a stage uses it. name is the type name; entity is node, edge or ego and is followed by the word for the kind of type.',
  },
  oK: {
    id: 'architect.codebook.entityType.oK',
    defaultMessage: 'OK',
    description: 'Button that dismisses the cannot-delete-type dialog.',
  },
  deleteType: {
    id: 'architect.codebook.entityType.deleteType',
    defaultMessage: 'Delete type',
    description:
      'Title of the dialog, and label of its destructive confirm button, for deleting a node type or edge type from the codebook. Delete is a verb.',
  },
  areYouSureYouWantTo: {
    id: 'architect.codebook.entityType.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete the {entity, select, node {node} edge {edge} other {ego}} type “{name}”? You can restore it with Undo while this protocol remains open.',
    description:
      'Body of the confirmation dialog for deleting a node type or edge type. entity is node, edge or ego, selecting the word before type; name is the type name, shown in quotation marks. Notes that Undo can restore it while the protocol stays open.',
  },
  type: {
    id: 'architect.codebook.entityType.type',
    defaultMessage:
      '{name} {entity, select, node {node} edge {edge} other {ego}} type',
    description:
      'Heading of one node type or edge type section on the Codebook page. name is the type name, for example Person; entity is node, edge or ego, selecting the word before type.',
  },
  notInUse: {
    id: 'architect.codebook.entityType.notInUse',
    defaultMessage: 'not in use',
    description:
      'Warning badge on a node type or edge type section of the Codebook page, shown when no stage uses the type.',
  },
  usedIn: {
    id: 'architect.codebook.entityType.usedIn',
    defaultMessage: 'used in:',
    description:
      'Label before the list of stage links on a node type or edge type section of the Codebook page, introducing the stages that use the type.',
  },
  editEntity: {
    id: 'architect.codebook.entityType.editEntity',
    defaultMessage: 'Edit entity',
    description:
      'Button on a node type or edge type section of the Codebook page that opens the dialog for editing the type. Edit is a verb; entity means the node type or edge type.',
  },
  inUseInStageSRemove: {
    id: 'architect.codebook.entityType.inUseInStageSRemove',
    defaultMessage:
      '{value1, plural, one {In use in # stage — remove usages first} other {In use in # stages — remove usages first}}',
    description:
      'Tooltip on the disabled Delete button of a node type or edge type that stages use. value1 is the number of stages using the type; the researcher must remove those uses before deleting.',
  },
  deleteEntity: {
    id: 'architect.codebook.entityType.deleteEntity',
    defaultMessage: 'Delete entity',
    description:
      'Label and tooltip of the button on a node type or edge type section of the Codebook page that deletes the type. Delete is a verb; entity means the node type or edge type.',
  },
  layouts: {
    id: 'architect.codebook.entityType.layouts',
    defaultMessage: 'Layouts that have positions for this type:',
    description:
      'Label before the list of layouts on a node type section of the Codebook page of Architect. A layout is a named set of node positions; a stage gives nodes of this type positions in each listed layout. Each layout links to its entry further down the page. Read by the researcher who designs the protocol.',
  },
  addAttribute: {
    id: 'architect.codebook.entityType.addAttribute',
    defaultMessage: 'Add attribute',
    description:
      'Button on a node type or edge type section of the Codebook page that opens a window for adding a new variable (attribute) recorded for that type.',
  },
});

export type Entity = 'node' | 'edge' | 'ego';
type UsageItem = {
  id?: string;
  label: string;
};
type Variable = {
  id: string;
  name: string;
  component: string;
  inUse: boolean;
  usage: UsageItem[];
  usageString?: string;
};
// Props expected by the unwrapped component
type EntityTypeProps = {
  entity: Entity;
  type: string;
  name: string;
  color: ColorReference;
  shape?: NodeShapeReference;
  customShapes?: NodeDefinition['customShapes'];
  usage: UsageItem[];
  inUse?: boolean;
  search?: string;
  unusedOnly?: boolean;
  onEditEntity?: (entity: Entity, type?: string) => void;
  onAddVariable?: (entity: Entity, type?: string) => void;
  variables?: Record<string, Variable>;
};
/**
 * Brings a layout's entry into view below the sticky navigation bar, which a
 * plain in-page link would leave it under, and moves focus to it so its
 * title is announced.
 */
const followLayoutLink = (event: React.MouseEvent<HTMLAnchorElement>) => {
  const id = event.currentTarget.hash.slice(1);
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  scrollTo(target);
  target.focus({ preventScroll: true });
};

const EntityType = ({
  name,
  color,
  shape,
  customShapes,
  inUse = true,
  usage,
  entity,
  type,
  variables = {},
  search = '',
  unusedOnly = false,
  onEditEntity,
  onAddVariable,
}: EntityTypeProps) => {
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const readOnly = useProtocolReadOnly();
  const { confirm, openDialog } = useDialog();
  const variableArray = Object.values(variables);
  // Apply the codebook's "Show unused only" / search filters at the variable
  // level (mirroring EgoType) so a type stays visible when it itself matches
  // or merely contains matching variables.
  const { visible, variables: filteredVariables } = filterEntityType(
    variableArray,
    { name, inUse, search, unusedOnly },
  );
  const handleEdit = useCallback(() => {
    onEditEntity?.(entity, type);
  }, [entity, onEditEntity, type]);
  const handleDelete = useCallback(() => {
    if (inUse) {
      void openDialog({
        type: 'acknowledge',
        intent: 'info',
        title: createElement(AppMessage, {
          message: messages.cannotDeleteType,
        }),
        children: (
          <Paragraph>
            {createElement(AppMessage, {
              message: messages.theCannotBeDeletedAsIt,
              values: {
                name: name,
                entity: entity,
              },
            })}
          </Paragraph>
        ),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.oK }),
            value: true,
          },
        },
      });
      return;
    }
    void confirm({
      // Fixed, localisable action strings — see the same change in
      // Codebook/Variables.tsx. A type name interpolated into the heading and
      // the confirm button overflowed the dialog at every width (#1392).
      title: createElement(AppMessage, { message: messages.deleteType }),
      // `codebook/deleteType` is inside the protocol timeline, so Undo restores
      // it (#1400) — wording shared with the stage, variable and resource
      // dialogs.
      description: createElement(AppMessage, {
        message: messages.areYouSureYouWantTo,
        values: {
          entity: entity,
          name: name,
        },
      }),
      confirmLabel: createElement(AppMessage, { message: messages.deleteType }),
      cancelLabel: createElement(AppMessage, {
        message: commonMessages.cancel,
      }),
      intent: 'destructive',
      // `.unwrap()` re-throws a rejected thunk so `confirm` can surface the
      // refusal in the dialog's error paragraph and keep the dialog open.
      // Without it the dispatch promise RESOLVES even when the thunk rejected,
      // and the dialog closes reporting a deletion that never happened — the
      // same defect #1392 fixed on the sibling variable deletion.
      //
      // `ensureError` because `.unwrap()` throws Redux Toolkit's plain
      // `SerializedError`, not an `Error` — and the dialog only shows a caught
      // value's `message` when it `instanceof Error`, so without this the
      // researcher gets "An error occurred" instead of the reason.
      onConfirm: async () => {
        try {
          await dispatch(deleteTypeAsync({ entity, type })).unwrap();
        } catch (error) {
          throw ensureError(error);
        }
      },
    });
  }, [confirm, dispatch, entity, inUse, name, openDialog, type]);
  const protocol = useSelector(getProtocol);
  const layouts = useMemo(
    () =>
      protocol && entity === 'node'
        ? getLayoutsOfNodeType(protocol, type).map((id) => {
            const layoutName = protocol.codebook.layouts?.[id]?.name ?? id;
            return {
              id,
              layoutName,
              // A stage places this type in the layout, so it is in use. Its
              // entry further down the page is filtered by the same rule, so
              // the link is dropped while the entry is not on the page.
              listed: layoutMatchesFilter(
                { name: layoutName, inUse: true },
                { search, unusedOnly },
              ),
            };
          })
        : [],
    [entity, protocol, search, type, unusedOnly],
  );
  const connections = useMemo(
    () =>
      protocol && entity === 'edge'
        ? edgeTypeConnections(protocol.codebook, type, intl)
        : undefined,
    [entity, intl, protocol, type],
  );
  if (!visible) {
    return null;
  }
  const stages = usage.map(({ id, label }, index) => {
    // If there is no id, don't create a link. This is the case for
    // usages that are only present as validation options. Include the index
    // in the key since validation labels can repeat (e.g. "unknown").
    if (!id) {
      return (
        <Badge
          key={`validation-${index}-${label}`}
          className="wrap-break-word [--badge-color:var(--surface-3)]"
        >
          {label}
        </Badge>
      );
    }
    return (
      <Link key={id} href={`/protocol/stage/${id}`}>
        <Badge className="wrap-break-word [--badge-color:var(--surface-3)]">
          {label}
        </Badge>
      </Link>
    );
  });
  return (
    <Section
      title={intl.formatMessage(messages.type, { name: name, entity: entity })}
    >
      <div className="flex items-center gap-5">
        <div className="flex shrink-0 basis-19 items-center justify-center">
          <EntityIcon
            color={color}
            entity={entity}
            shape={shape}
            customShapes={customShapes}
            size="small"
          />
        </div>
        <div className="min-w-0 flex-1">
          {!inUse && (
            <Badge tone="warning" className="wrap-break-word">
              {intl.formatMessage(messages.notInUse)}
            </Badge>
          )}
          {inUse && (
            <div className="flex flex-wrap items-center gap-1">
              <span>{intl.formatMessage(messages.usedIn)}</span>
              {stages}
            </div>
          )}
          {layouts.length > 0 && (
            <dl className="mt-2 flex min-w-0 flex-wrap items-center gap-1">
              <dt>{intl.formatMessage(messages.layouts)}</dt>
              <dd className="max-w-full min-w-0">
                <ul className="flex flex-wrap items-center gap-1">
                  {layouts.map(({ id, layoutName, listed }) => {
                    const badge = (
                      <Badge
                        dir="auto"
                        className="text-match-parent max-w-full min-w-0 wrap-anywhere [--badge-color:var(--surface-3)]"
                      >
                        {layoutName}
                      </Badge>
                    );
                    return (
                      <li key={id} className="max-w-full min-w-0">
                        {listed ? (
                          <a
                            href={`#${layoutAnchorId(id)}`}
                            aria-label={layoutName}
                            className="max-w-full min-w-0"
                            onClick={followLayoutLink}
                          >
                            {badge}
                          </a>
                        ) : (
                          badge
                        )}
                      </li>
                    );
                  })}
                </ul>
              </dd>
            </dl>
          )}
          {connections && (
            <dl className="mt-2 grid min-w-0 grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-1">
              <dt>{connections.directionLabel}</dt>
              <dd>{connections.direction}</dd>
              <dt>{connections.connectionsLabel}</dt>
              <dd className="min-w-0">
                <ul>
                  {connections.connections.map(({ key, words }) => (
                    <li key={key} className="wrap-break-word">
                      {words}
                    </li>
                  ))}
                </ul>
              </dd>
            </dl>
          )}
        </div>
        <Button
          onClick={handleEdit}
          color="primary"
          disabled={readOnly}
          className="shrink-0"
        >
          {intl.formatMessage(messages.editEntity)}
        </Button>
        <span
          title={
            inUse
              ? intl.formatMessage(messages.inUseInStageSRemove, {
                  value1: usage.length,
                })
              : intl.formatMessage(messages.deleteEntity)
          }
          className="inline-block shrink-0"
        >
          <Button
            color="destructive"
            onClick={handleDelete}
            disabled={inUse || readOnly}
          >
            {intl.formatMessage(messages.deleteEntity)}
          </Button>
        </span>
      </div>
      <div className="mt-5">
        <div className="flex justify-end">
          <Button
            color="primary"
            size="sm"
            disabled={readOnly}
            onClick={() => onAddVariable?.(entity, type)}
          >
            {intl.formatMessage(messages.addAttribute)}
          </Button>
        </div>
        {filteredVariables.length > 0 && (
          <Variables
            variables={filteredVariables}
            entity={entity}
            type={type}
          />
        )}
      </div>
    </Section>
  );
};
type StateProps = {
  entity: Entity;
  type: string;
};
const mapStateToProps = (
  state: RootState,
  { entity, type, intl }: StateProps & { intl: IntlShape },
) => {
  const entityProperties = getEntityProperties(state, { entity, type }, intl);
  return entityProperties;
};
// OwnProps - props that must be passed from outside
type OwnProps = StateProps & {
  inUse?: boolean;
  usage: UsageItem[];
  search?: string;
  unusedOnly?: boolean;
  onEditEntity?: (entity: Entity, type?: string) => void;
  onAddVariable?: (entity: Entity, type?: string) => void;
};
const ConnectedEntityType = compose<
  EntityTypeProps,
  OwnProps & { intl: IntlShape }
>(connect(mapStateToProps))(EntityType);

export default function LocalizedEntityType(props: OwnProps) {
  const intl = useAppIntl();
  return <ConnectedEntityType {...props} intl={intl} />;
}
