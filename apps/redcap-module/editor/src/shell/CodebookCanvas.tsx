import { Plus, Search } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useDialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import Field from '@codaco/fresco-ui/form/Field/Field';
import CheckboxField from '@codaco/fresco-ui/form/fields/Checkbox';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import { Label } from '@codaco/fresco-ui/Label';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import CodebookEntityEditorDialog, {
  type CodebookEntityEditorSession,
} from '@codaco/protocol-builder/codebook/components/CodebookEntityEditorDialog';
import CreateCodebookVariableDialog, {
  type CreateCodebookVariableSession,
} from '@codaco/protocol-builder/codebook/components/CreateCodebookVariableDialog';
import {
  variableNameRefusal,
  variableNameScope,
} from '@codaco/protocol-builder/fields/variableNameRules';
import {
  useRereadProtocol,
  useStageIndex,
} from '@codaco/protocol-builder/state/hooks';
import {
  useProtocolContext,
  useProtocolSections,
} from '@codaco/protocol-builder/state/protocolContext';
import {
  createEntityTypeId,
  createVariableId,
  type Variables,
} from '@codaco/protocol-validation';
import type { CodebookSubject } from '@codaco/studio-sync/section-references';

import { entityKey } from '../redcap/codebookFields.ts';
import { codebookUsage, type Use } from './codebook/codebookUsage.ts';
import {
  deleteEntityType,
  deleteVariable,
  renameVariable,
} from './codebook/codebookWrites.ts';
import EntityIcon from './codebook/EntityIcon.tsx';
import EntityTypeSection, {
  type AttributeRow,
  type CodebookActions,
} from './codebook/EntityTypeSection.tsx';
import { filterEntityType } from './codebook/filterEntityType.ts';
import NetworkResources from './codebook/NetworkResources.tsx';
import { useCodebookFieldNames } from './codebook/useCodebookFieldNames.ts';
import { useRedcapEditor, useRedcapProject } from './editorContext.ts';
import { stageLabel } from './stageLabel.ts';

type Entry = Readonly<{
  subject: CodebookSubject;
  name: string;
  instrument: string | undefined;
  typeUses: readonly Use[] | undefined;
  icon?: ReactNode;
  rows: readonly AttributeRow[];
  hiddenRows: number;
}>;

function removalNote(production: boolean, removed: string, many: boolean) {
  const data = `Data already collected in ${many ? 'them' : 'it'} stays in REDCap’s database, but REDCap no longer shows or exports it, and this editor cannot bring it back.`;
  return production
    ? `The project is in production, so its REDCap ${removed} ${many ? 'are' : 'is'} removed only once the change goes through Draft Mode and REDCap approves it (REDCap sends the deletion of a field that contains data to an administrator for review). Until then, nothing changes in REDCap. After that: ${data.charAt(0).toLowerCase()}${data.slice(1)}`
    : `Its REDCap ${removed} ${many ? 'are' : 'is'} removed from the project now. ${data}`;
}

const byName = <T extends Readonly<{ name: string }>>(a: T, b: T) =>
  a.name.localeCompare(b.name);

export default function CodebookCanvas({
  openStage,
}: Readonly<{ openStage: (stageId: string) => void }>) {
  const intl = useAppIntl();
  const editor = useRedcapEditor();
  const { conflict, status } = useRedcapProject();
  const production = status?.projectStatus === 1;
  const context = useProtocolContext();
  const sections = useProtocolSections();
  const stages = useStageIndex();
  const rereadProtocol = useRereadProtocol();
  const fieldNames = useCodebookFieldNames(sections);
  const usage = useMemo(() => codebookUsage(sections), [sections]);
  const { confirm, openDialog } = useDialog();
  const { announce } = useAccessibilityAnnouncements();
  const entityEditor = useDialogSession<CodebookEntityEditorSession>();
  const variableEditor = useDialogSession<CreateCodebookVariableSession>();
  const [search, setSearch] = useState('');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const searchId = useId();
  const unusedOnlyId = useId();
  const { codebook } = context;

  const typeName = (entity: 'node' | 'edge', typeId: string) =>
    codebook[entity]?.[typeId]?.name ?? 'a type that no longer exists';

  const variablesOf = (subject: CodebookSubject): Variables =>
    (subject.entity === 'ego'
      ? codebook.ego?.variables
      : codebook[subject.entity]?.[subject.type]?.variables) ?? {};

  const describeUse = (use: Use): string => {
    if (use.kind === 'stage') {
      const index = stages.findIndex((stage) => stage.id === use.stageId);
      const stage = stages[index];
      return stage === undefined ? 'A stage' : stageLabel(stage, index);
    }
    if (use.kind === 'validation')
      return `Validation of “${variablesOf(use.subject)[use.variableId]?.name ?? 'another attribute'}”`;
    if (use.kind === 'shape')
      return `Shape settings of “${typeName('node', use.typeId)}”`;
    return 'Elsewhere in the protocol';
  };

  const entry = (
    subject: CodebookSubject,
    name: string,
    typeUses: readonly Use[] | undefined,
    icon?: ReactNode,
  ): Entry | undefined => {
    const key = entityKey(subject);
    const fields = fieldNames?.fields.get(key);
    const instrument = fieldNames?.instruments.get(key);
    const all = Object.entries(variablesOf(subject))
      .map(([id, variable]): AttributeRow => {
        const uses = usage.variable(subject, id);
        return {
          id,
          name: variable.name,
          inUse: uses.length > 0,
          uses,
          fields: fields?.get(id) ?? [],
        };
      })
      .toSorted(byName);
    const filtered = filterEntityType(all, {
      names: instrument === undefined ? [name] : [name, instrument],
      inUse: typeUses === undefined || typeUses.length > 0,
      search,
      unusedOnly,
    });
    if (!filtered.visible) return undefined;
    return {
      subject,
      name,
      instrument,
      typeUses,
      icon,
      rows: filtered.variables,
      hiddenRows: all.length - filtered.variables.length,
    };
  };

  const typeEntries = (entity: 'node' | 'edge') => {
    const types = Object.entries(codebook[entity] ?? {})
      .map(([type, definition]) => ({
        type,
        name: definition.name,
        icon:
          entity === 'node' && 'shape' in definition ? (
            <EntityIcon
              entity="node"
              color={definition.color}
              shape={definition.shape?.default}
              customShapes={definition.customShapes}
            />
          ) : (
            <EntityIcon entity="edge" color={definition.color} />
          ),
      }))
      .toSorted(byName);
    return {
      total: types.length,
      shown: types.flatMap(({ type, name, icon }) => {
        const shown = entry(
          { entity, type },
          name,
          usage.entityType(entity, type),
          icon,
        );
        return shown === undefined ? [] : [shown];
      }),
    };
  };

  const ego =
    codebook.ego === undefined
      ? undefined
      : entry({ entity: 'ego' }, 'Ego', undefined);
  const nodes = typeEntries('node');
  const edges = typeEntries('edge');

  const subjects: CodebookSubject[] = [
    ...(codebook.ego === undefined ? [] : [{ entity: 'ego' } as const]),
    ...Object.keys(codebook.node ?? {}).map(
      (type) => ({ entity: 'node', type }) as const,
    ),
    ...Object.keys(codebook.edge ?? {}).map(
      (type) => ({ entity: 'edge', type }) as const,
    ),
  ];
  const unused = subjects.reduce(
    (count, subject) =>
      count +
      Object.keys(variablesOf(subject)).filter(
        (id) => usage.variable(subject, id).length === 0,
      ).length,
    0,
  );

  const editType = (entity: 'node' | 'edge', typeId?: string) =>
    entityEditor.openSession({
      key: crypto.randomUUID(),
      entity,
      typeId: typeId ?? createEntityTypeId(),
      mode: typeId === undefined ? 'create' : 'edit',
    });

  const actions: CodebookActions = {
    readOnly: conflict,
    describeUse,
    openStage,
    editType,
    addAttribute: (subject) =>
      variableEditor.openSession({
        key: crypto.randomUUID(),
        subject,
        variableId: createVariableId(),
      }),
    deleteType: (entity, typeId, name) =>
      void confirm({
        title: 'Delete type',
        description: `Delete the ${entity} type “${name}” and its attributes? ${removalNote(
          production,
          [
            'instrument',
            fieldNames?.instruments.get(entityKey({ entity, type: typeId })),
            'and its fields',
          ]
            .filter((part) => part !== undefined)
            .join(' '),
          true,
        )}`,
        confirmLabel: 'Delete type',
        cancelLabel: 'Keep type',
        intent: 'destructive',
        onConfirm: async () => {
          const refused = await deleteEntityType(editor, entity, typeId);
          if (refused !== undefined) throw new Error(refused);
          await rereadProtocol();
          announce(`Deleted the type ${name}.`);
        },
      }),
    deleteAttribute: (subject, row) =>
      void confirm({
        title: 'Delete attribute',
        description:
          row.fields.length === 0
            ? `Delete the attribute “${row.name}”?`
            : `Delete the attribute “${row.name}”? ${removalNote(
                production,
                `${row.fields.length === 1 ? 'field' : 'fields'} ${row.fields.join(', ')}`,
                row.fields.length > 1,
              )} An attribute created later with the same name gets a new field.`,
        confirmLabel: 'Delete attribute',
        cancelLabel: 'Keep attribute',
        intent: 'destructive',
        onConfirm: async () => {
          const refused = await deleteVariable(editor, subject, row.id);
          if (refused !== undefined) throw new Error(refused);
          await rereadProtocol();
          announce(`Deleted the attribute ${row.name}.`);
        },
      }),
    renameAttribute: (subject, row) => {
      const variables = variablesOf(subject);
      const scope = variableNameScope(subject.entity, variables);
      const type = variables[row.id]?.type;
      void openDialog({
        type: 'form',
        title: 'Rename attribute',
        description: `The REDCap ${row.fields.length === 1 ? 'field keeps its name' : 'fields keep their names'}; only ${row.fields.length === 1 ? 'its label changes' : 'their labels change'}.`,
        submitLabel: 'Rename',
        children: (
          <Field
            component={InputField}
            name="name"
            label="Name"
            initialValue={row.name}
            required
          />
        ),
        onSubmit: async (values) => {
          const typed = typeof values.name === 'string' ? values.name : '';
          const name = typed.normalize('NFC').trim();
          const problem = variableNameRefusal(name, {
            intl,
            scope,
            excluding: row.id,
            ...(type === undefined ? {} : { type }),
          });
          if (problem !== undefined)
            return { success: false, fieldErrors: { name: [problem] } };
          if (name === row.name) return { success: true };
          const refused = await renameVariable(
            editor,
            subject,
            row.id,
            name,
            crypto.randomUUID(),
          );
          if (refused !== undefined)
            return { success: false, formErrors: [refused] };
          await rereadProtocol();
          announce(`Renamed the attribute ${row.name} to ${name}.`);
          return { success: true };
        },
      });
    },
  };

  const typeList = (
    entity: 'node' | 'edge',
    heading: string,
    list: ReturnType<typeof typeEntries>,
  ) => (
    <section aria-label={heading} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h3" margin="none">
          {heading} ({list.total})
        </Heading>
        <Button
          type="button"
          size="sm"
          color="primary"
          icon={<Plus aria-hidden="true" />}
          disabled={conflict}
          onClick={() => editType(entity)}
        >
          {entity === 'node' ? 'Create node type' : 'Create edge type'}
        </Button>
      </div>
      {list.total === 0 ? (
        <Paragraph emphasis="muted" margin="none">
          {entity === 'node' ? 'No node types yet.' : 'No edge types yet.'}
        </Paragraph>
      ) : list.shown.length === 0 ? (
        <Paragraph emphasis="muted" margin="none">
          No {entity === 'node' ? 'node' : 'edge'} types match the filters.
        </Paragraph>
      ) : (
        list.shown.map((shown) => (
          <EntityTypeSection
            key={entityKey(shown.subject)}
            {...shown}
            actions={actions}
          />
        ))
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level="h2" tabIndex={-1} data-canvas-heading="">
          Codebook
        </Heading>
        <Paragraph margin="none">
          The types and attributes that the protocol collects, where each one is
          used, and the REDCap instrument and fields that store it. A field
          keeps its name when its attribute is renamed. Attributes are also
          created in the stages that collect them.
        </Paragraph>
      </div>

      {fieldNames === undefined && (
        <Alert variant="warning">
          <AlertDescription>
            The REDCap names cannot be shown until the protocol’s problems are
            fixed.
          </AlertDescription>
        </Alert>
      )}

      {unused > 0 && (
        <Alert variant="warning">
          <AlertTitle>
            {unused === 1
              ? '1 unused attribute'
              : `${unused} unused attributes`}
          </AlertTitle>
          <AlertDescription>
            {unused === 1
              ? 'No stage uses this attribute, so interviews never fill in its REDCap field. It is marked “Not in use” below: use it in a stage or delete it.'
              : 'No stage uses these attributes, so interviews never fill in their REDCap fields. They are marked “Not in use” below: use them in a stage or delete them.'}
          </AlertDescription>
        </Alert>
      )}

      <div
        role="search"
        aria-label="Filter the codebook"
        className="flex flex-wrap items-end gap-5"
      >
        <div className="flex min-w-60 flex-1 flex-col gap-1">
          <Label htmlFor={searchId}>Search by name or REDCap name</Label>
          <InputField
            id={searchId}
            name="codebook-search"
            type="search"
            value={search}
            prefixComponent={<Search aria-hidden="true" className="size-4" />}
            onChange={(value) => setSearch(value ?? '')}
          />
        </div>
        <div className="flex shrink-0 items-center gap-3 pb-2.5">
          <CheckboxField
            id={unusedOnlyId}
            value={unusedOnly}
            onChange={(value) => setUnusedOnly(Boolean(value))}
          />
          <Label htmlFor={unusedOnlyId} className="cursor-pointer">
            Show unused only
          </Label>
        </div>
      </div>

      <section aria-label="Ego" className="flex flex-col gap-4">
        <Heading level="h3" margin="none">
          Ego
        </Heading>
        {codebook.ego === undefined ? (
          <Paragraph emphasis="muted" margin="none">
            The protocol has no ego attributes.
          </Paragraph>
        ) : ego === undefined ? (
          <Paragraph emphasis="muted" margin="none">
            No ego attributes match the filters.
          </Paragraph>
        ) : (
          <EntityTypeSection {...ego} actions={actions} />
        )}
      </section>

      {typeList('node', 'Node types', nodes)}
      {typeList('edge', 'Edge types', edges)}
      <NetworkResources assets={context.assets} />

      {entityEditor.session !== null && (
        <CodebookEntityEditorDialog
          session={entityEditor.session}
          onClose={entityEditor.closeSession}
          onExitComplete={entityEditor.onSessionExited}
          readOnly={conflict}
        />
      )}
      {variableEditor.session !== null && (
        <CreateCodebookVariableDialog
          session={variableEditor.session}
          onClose={variableEditor.closeSession}
          onExitComplete={variableEditor.onSessionExited}
          readOnly={conflict}
        />
      )}
    </div>
  );
}
