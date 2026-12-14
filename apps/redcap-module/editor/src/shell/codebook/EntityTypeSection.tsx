import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { Badge } from '@codaco/fresco-ui/Badge';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@codaco/fresco-ui/Table';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { CodebookSubject } from '@codaco/studio-sync/section-references';

import type { Use } from './codebookUsage.ts';

export type AttributeRow = Readonly<{
  id: string;
  name: string;
  inUse: boolean;
  uses: readonly Use[];
  fields: readonly string[];
}>;

export type CodebookActions = Readonly<{
  readOnly: boolean;
  describeUse(use: Use): string;
  openStage(stageId: string): void;
  editType(entity: 'node' | 'edge', typeId: string): void;
  deleteType(entity: 'node' | 'edge', typeId: string, name: string): void;
  addAttribute(subject: CodebookSubject): void;
  renameAttribute(subject: CodebookSubject, row: AttributeRow): void;
  deleteAttribute(subject: CodebookSubject, row: AttributeRow): void;
}>;

function Uses({
  uses,
  actions,
}: Readonly<{ uses: readonly Use[]; actions: CodebookActions }>) {
  if (uses.length === 0) return <Badge tone="warning">Not in use</Badge>;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1 p-0">
      {uses.map((use) => {
        const label = actions.describeUse(use);
        return (
          <li key={JSON.stringify(use)}>
            {use.kind === 'stage' ? (
              <Button
                type="button"
                variant="text"
                size="sm"
                aria-label={`Open the stage ${label}`}
                className="h-auto min-h-8 text-start whitespace-normal"
                onClick={() => actions.openStage(use.stageId)}
              >
                {label}
              </Button>
            ) : (
              <Badge className="wrap-break-word [--badge-color:var(--surface-3)]">
                {label}
              </Badge>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FieldNames({ fields }: Readonly<{ fields: readonly string[] }>) {
  if (fields.length === 0)
    return (
      <Paragraph intent="smallText" emphasis="muted" margin="none">
        Not known yet
      </Paragraph>
    );
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {fields.map((field) => (
        <li key={field}>
          <code dir="ltr" className="wrap-anywhere">
            {field}
          </code>
        </li>
      ))}
    </ul>
  );
}

const WRAPPING = 'w-auto px-3 whitespace-normal';
const ACTIONS = 'w-24 px-2 last:w-24';

function AttributeTable({
  subject,
  typeName,
  rows,
  actions,
}: Readonly<{
  subject: CodebookSubject;
  typeName: string;
  rows: readonly AttributeRow[];
  actions: CodebookActions;
}>) {
  return (
    <Table aria-label={`Attributes of ${typeName}`} className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className={WRAPPING}>
            Attribute
          </TableHead>
          <TableHead scope="col" className={WRAPPING}>
            REDCap field
          </TableHead>
          <TableHead scope="col" className={WRAPPING}>
            Used in
          </TableHead>
          <TableHead scope="col" className={ACTIONS}>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id} data-attribute={row.name}>
            <TableCell className={`${WRAPPING} wrap-anywhere`}>
              {row.name}
            </TableCell>
            <TableCell className={WRAPPING}>
              <FieldNames fields={row.fields} />
            </TableCell>
            <TableCell className={WRAPPING}>
              <Uses uses={row.uses} actions={actions} />
            </TableCell>
            <TableCell className={ACTIONS}>
              <div className="flex justify-end gap-1">
                <IconButton
                  variant="text"
                  icon={<Pencil aria-hidden="true" />}
                  aria-label={`Rename ${row.name}`}
                  disabled={actions.readOnly}
                  onClick={() => actions.renameAttribute(subject, row)}
                />
                <span
                  className="inline-block"
                  title={
                    row.inUse
                      ? 'In use: remove it from the stages that use it first'
                      : undefined
                  }
                >
                  <IconButton
                    variant="text"
                    color="destructive"
                    icon={<Trash2 aria-hidden="true" />}
                    aria-label={
                      row.inUse
                        ? `Delete ${row.name}: in use, so it cannot be deleted`
                        : `Delete ${row.name}`
                    }
                    disabled={actions.readOnly || row.inUse}
                    onClick={() => actions.deleteAttribute(subject, row)}
                  />
                </span>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function EntityTypeSection({
  subject,
  name,
  instrument,
  typeUses,
  icon,
  rows,
  hiddenRows,
  actions,
}: Readonly<{
  subject: CodebookSubject;
  icon?: ReactNode;
  name: string;
  instrument: string | undefined;
  typeUses: readonly Use[] | undefined;
  rows: readonly AttributeRow[];
  hiddenRows: number;
  actions: CodebookActions;
}>) {
  const headingId = useId();
  const typeInUse = typeUses !== undefined && typeUses.length > 0;
  return (
    <section aria-labelledby={headingId}>
      <Surface spacing="sm" shadow="sm" noContainer>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            {icon !== undefined && (
              <div aria-hidden="true" className="flex shrink-0 items-center">
                {icon}
              </div>
            )}
            <div className="me-auto flex min-w-0 flex-col gap-1">
              <Heading
                id={headingId}
                level="h4"
                margin="none"
                className="wrap-break-word"
              >
                {name}
              </Heading>
              <Paragraph intent="smallText" margin="none">
                REDCap instrument:{' '}
                {instrument === undefined ? (
                  'not known yet'
                ) : (
                  <code dir="ltr">{instrument}</code>
                )}
              </Paragraph>
              {typeUses !== undefined && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm">Used in:</span>
                  <Uses uses={typeUses} actions={actions} />
                </div>
              )}
            </div>
            {subject.entity !== 'ego' && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  aria-label={`Edit type ${name}`}
                  disabled={actions.readOnly}
                  onClick={() => actions.editType(subject.entity, subject.type)}
                >
                  Edit type
                </Button>
                <span
                  className="inline-block"
                  title={
                    typeInUse
                      ? 'In use: remove it from the stages that use it first'
                      : undefined
                  }
                >
                  <Button
                    type="button"
                    size="sm"
                    color="destructive"
                    aria-label={
                      typeInUse
                        ? `Delete type ${name}: in use, so it cannot be deleted`
                        : `Delete type ${name}`
                    }
                    disabled={actions.readOnly || typeInUse}
                    onClick={() =>
                      actions.deleteType(subject.entity, subject.type, name)
                    }
                  >
                    Delete type
                  </Button>
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Paragraph intent="smallText" emphasis="muted" margin="none">
              {rows.length === 0 && hiddenRows === 0
                ? 'No attributes yet.'
                : hiddenRows > 0
                  ? `${hiddenRows} ${hiddenRows === 1 ? 'attribute is' : 'attributes are'} hidden by the filters.`
                  : ''}
            </Paragraph>
            <Button
              type="button"
              size="sm"
              color="primary"
              icon={<Plus aria-hidden="true" />}
              aria-label={`Add attribute to ${name}`}
              disabled={actions.readOnly}
              onClick={() => actions.addAttribute(subject)}
            >
              Add attribute
            </Button>
          </div>
          {rows.length > 0 && (
            <AttributeTable
              subject={subject}
              typeName={name}
              rows={rows}
              actions={actions}
            />
          )}
        </div>
      </Surface>
    </section>
  );
}
