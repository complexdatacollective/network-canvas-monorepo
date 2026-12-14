import { Predicate, Redacted } from 'effect';
import { FileUp, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert } from '@codaco/fresco-ui/Alert';
import { Badge } from '@codaco/fresco-ui/Badge';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { ResourceDescriptor } from '@codaco/protocol-builder-core/contract/schemas';
import { ASSETS_SECTION } from '@codaco/protocol-builder/host/protocolSections';
import {
  acceptedExtensions,
  contentKindForFile,
  contentTypeForFile,
  formatByteLength,
  RESOURCE_KIND_BADGE_COLORS,
  RESOURCE_KIND_ICONS,
  resourceKindLabel,
  sourceFilename,
  unsupportedFileMessage,
} from '@codaco/protocol-builder/resources/components/resourceKinds';
import {
  useSectionMutation,
  useStageIndex,
  type SubmitResult,
} from '@codaco/protocol-builder/state/hooks';
import { useProtocolSections } from '@codaco/protocol-builder/state/protocolContext';
import { collectAssetReferences } from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';
import { assembleProtocolSections } from '@codaco/studio-sync/protocol-document';

import { useRedcapEditor } from './editorContext.ts';

type Failure = Readonly<{ message: string }>;

const refusal = (result: SubmitResult): string | undefined => {
  switch (result.status) {
    case 'written':
      return undefined;
    case 'invalidShape':
      return result.issues.map((issue) => issue.message).join(' ');
    case 'notLockHolder':
    case 'sectionsLocked':
      return 'The protocol was saved in another window. Reload this page to go on editing it.';
    case 'unanswered':
      return 'REDCap did not answer, so the change may not have been saved. Reload this page to see what was saved.';
    case 'promotionFailed':
      return result.failure.message;
    default:
      return 'The change could not be saved. Try again.';
  }
};

function useUses(): ReadonlyMap<string, readonly string[]> {
  const sections = useProtocolSections();
  const stages = useStageIndex();
  return useMemo(() => {
    const uses = new Map<string, string[]>();
    let protocol: ReturnType<typeof assembleProtocolSections>;
    try {
      protocol = assembleProtocolSections(sections);
    } catch {
      return uses;
    }
    const stageIds = Array.isArray(protocol.stages)
      ? protocol.stages.map((stage: unknown) =>
          Predicate.isObject(stage) && typeof stage.id === 'string'
            ? stage.id
            : '',
        )
      : [];
    for (const { assetId, path } of collectAssetReferences(protocol)) {
      const stageId =
        path[0] === 'stages' && typeof path[1] === 'number'
          ? stageIds[path[1]]
          : undefined;
      const place =
        stageId === undefined
          ? 'A node type’s shape'
          : (stages.find((stage) => stage.id === stageId)?.label ??
            'A stage without a name');
      const list = uses.get(assetId) ?? [];
      if (!list.includes(place)) list.push(place);
      uses.set(assetId, list);
    }
    return uses;
  }, [sections, stages]);
}

function usePreviewUrl(
  resourceId: string,
  source: string | undefined,
): string | null | undefined {
  const { adapter, protocolId } = useRedcapEditor();
  const [url, setUrl] = useState<{
    key: string;
    url: string | null;
  }>();
  const key = `${resourceId}\u0000${source ?? ''}`;
  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await adapter.rpcCall('ResourcesPreview', {
        protocolId,
        resourceId,
      });
      if (active)
        setUrl({
          key,
          url: result.status === 'ok' ? Redacted.value(result.data.url) : null,
        });
    })();
    return () => {
      active = false;
    };
  }, [adapter, protocolId, resourceId, key]);
  return url?.key === key ? url.url : undefined;
}

function ResourceRow({
  descriptor,
  uses,
  readOnly,
  busy,
  onReplace,
  onRemove,
}: Readonly<{
  descriptor: ResourceDescriptor;
  uses: readonly string[];
  readOnly: boolean;
  busy: boolean;
  onReplace: () => void;
  onRemove: () => void;
}>) {
  const intl = useAppIntl();
  const name = Redacted.value(descriptor.name);
  const source =
    descriptor.source === undefined
      ? undefined
      : Redacted.value(descriptor.source);
  const isKey = descriptor.kind === 'apikey';
  const url = usePreviewUrl(descriptor.id, source);
  const missing = !isKey && url === null;
  const Icon = RESOURCE_KIND_ICONS[descriptor.kind];
  const headingId = `resource-${descriptor.id}`;
  return (
    <li
      className="bg-surface-1 flex flex-wrap items-start gap-4 rounded p-4"
      aria-labelledby={headingId}
      data-nc="resource"
      data-resource-id={descriptor.id}
    >
      <div className="bg-surface-2 flex size-20 shrink-0 items-center justify-center overflow-hidden rounded">
        {descriptor.kind === 'image' && typeof url === 'string' ? (
          <img src={url} alt="" className="size-full object-contain" />
        ) : (
          <Icon className="size-8" aria-hidden />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Heading level="h3" id={headingId} className="break-words">
          {name}
        </Heading>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            color={RESOURCE_KIND_BADGE_COLORS[descriptor.kind]}
            icon={<Icon aria-hidden />}
          >
            {resourceKindLabel(descriptor.kind, intl)}
          </Badge>
          {descriptor.byteLength !== undefined && (
            <span className="text-sm">
              {formatByteLength(descriptor.byteLength, intl)}
            </span>
          )}
          {uses.length === 0 && <Badge tone="warning">Not used</Badge>}
          {missing && (
            <Badge tone="destructive" data-nc="resource-missing">
              File missing
            </Badge>
          )}
        </div>
        <Paragraph className="text-sm">
          {uses.length === 0
            ? 'No stage uses this resource.'
            : `Used in: ${uses.join(', ')}`}
        </Paragraph>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {typeof url === 'string' &&
          // A blob: address runs in REDCap's origin, so an uploaded SVG or
          // HTML file opened from it could run script: it is downloaded.
          (url.startsWith('blob:') ? (
            <NativeLink href={url} download={name}>
              {`Download ${name}`}
            </NativeLink>
          ) : (
            <NativeLink href={url} target="_blank" rel="noreferrer">
              {`Open ${name}`}
            </NativeLink>
          ))}
        {!isKey && (
          <Button
            size="sm"
            variant="dashed"
            icon={<FileUp />}
            disabled={readOnly || busy}
            data-nc-action="replace-resource"
            onClick={onReplace}
          >
            {missing ? `Choose the file for ${name}` : `Replace ${name}`}
          </Button>
        )}
        <Button
          size="sm"
          variant="dashed"
          color="destructive"
          icon={<Trash2 />}
          disabled={readOnly || busy || uses.length > 0}
          data-nc-action="remove-resource"
          title={
            uses.length > 0
              ? 'A resource that a stage uses cannot be removed. Remove it from the stages first.'
              : undefined
          }
          onClick={onRemove}
        >
          {`Remove ${name}`}
        </Button>
      </div>
    </li>
  );
}

export default function ResourcesCanvas() {
  const intl = useAppIntl();
  const editor = useRedcapEditor();
  const { adapter, protocolId, resources } = editor;
  const { confirm } = useDialog();
  const { document, access, submit } = useSectionMutation(ASSETS_SECTION);
  const readOnly = access !== 'editing';
  const uses = useUses();
  const uploadNote = useSyncExternalStore(
    resources.subscribe,
    () => resources.uploadNote,
  );
  const [descriptors, setDescriptors] = useState<
    readonly ResourceDescriptor[] | undefined
  >();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Failure>();
  const [done, setDone] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const replacing = useRef<ResourceDescriptor | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await adapter.rpcCall('ResourcesList', { protocolId });
      if (active && result.status === 'ok')
        setDescriptors(result.data.resources);
    })();
    return () => {
      active = false;
    };
  }, [adapter, protocolId, document]);

  const failureText = (message: string) =>
    formatMessageError(message, intl) ?? message;

  const stageFile = async (
    file: File,
    editId: string,
  ): Promise<ResourceDescriptor | string> => {
    const kind = contentKindForFile('file', file.name);
    if (kind === undefined) return failureText(unsupportedFileMessage('file'));
    const staged = await adapter.rpcCall('ResourcesStage', {
      protocolId,
      editId,
      requestId: crypto.randomUUID(),
      request: {
        kind: 'content',
        contentKind: kind,
        name: Redacted.make(file.name),
        source: Redacted.make(sourceFilename(file.name)),
        contentType: contentTypeForFile(file.name, file.type),
        bytes: Redacted.make(new Uint8Array(await file.arrayBuffer())),
      },
    });
    if (staged.status !== 'ok') return failureText(staged.failure.message);
    if (kind === 'network') {
      const inspected = await adapter.rpcCall('ResourcesInspect', {
        protocolId,
        editId,
        resourceId: staged.data.descriptor.id,
      });
      if (inspected.status !== 'ok')
        return failureText(inspected.failure.message);
    }
    return staged.data.descriptor;
  };

  const run = async (action: () => Promise<string | undefined>) => {
    setBusy(true);
    setProblem(undefined);
    setDone('');
    try {
      const message = await action();
      if (message !== undefined) setProblem({ message });
    } catch (error) {
      setProblem({
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setBusy(false);
    }
  };

  const add = (file: File) =>
    run(async () => {
      const editId = crypto.randomUUID();
      const staged = await stageFile(file, editId);
      if (typeof staged === 'string') {
        await adapter.rpcCall('ResourcesDiscard', { protocolId, editId });
        return `${file.name} could not be added: ${staged}`;
      }
      const result = await submit(document ?? {}, {
        editId,
        resourceIds: [staged.id],
      });
      const refused = refusal(result);
      if (refused !== undefined) {
        await adapter.rpcCall('ResourcesDiscard', { protocolId, editId });
        return `${file.name} could not be added: ${refused}`;
      }
      setDone(`${file.name} was added and saved to REDCap.`);
      return undefined;
    });

  const replace = (target: ResourceDescriptor, file: File) =>
    run(async () => {
      const name = Redacted.value(target.name);
      if (contentKindForFile('file', file.name) !== target.kind)
        return `${name} can only be replaced by a file of the same kind (${resourceKindLabel(target.kind, intl)}).`;
      const editId = crypto.randomUUID();
      const staged = await stageFile(file, editId);
      if (typeof staged === 'string') {
        await adapter.rpcCall('ResourcesDiscard', { protocolId, editId });
        return `${name} could not be replaced: ${staged}`;
      }
      const before: SectionDoc = document ?? {};
      const added = await submit(before, {
        editId,
        resourceIds: [staged.id],
      });
      const refused = refusal(added);
      if (refused !== undefined) {
        await adapter.rpcCall('ResourcesDiscard', { protocolId, editId });
        return `${name} could not be replaced: ${refused}`;
      }
      const promoted =
        added.status === 'written'
          ? added.promoted?.find(({ id }) => id === staged.id)?.source
          : undefined;
      const entry = before[target.id];
      if (promoted === undefined || typeof entry !== 'object' || entry === null)
        return `${name} could not be replaced. Try again.`;
      const replaced = await submit({
        ...before,
        [target.id]: { ...entry, source: Redacted.value(promoted) },
      });
      const notReplaced = refusal(replaced);
      if (notReplaced !== undefined)
        return `${name} could not be replaced: ${notReplaced}`;
      setDone(`${name} was replaced with ${file.name} and saved to REDCap.`);
      return undefined;
    });

  const remove = async (target: ResourceDescriptor) => {
    const name = Redacted.value(target.name);
    await confirm({
      intent: 'destructive',
      title: `Remove ${name}?`,
      description:
        'No stage uses this resource. It is removed from the protocol, and REDCap deletes its file once no published version uses it.',
      confirmLabel: 'Remove the resource',
      onConfirm: () =>
        run(async () => {
          const rest = Object.fromEntries(
            Object.entries(document ?? {}).filter(([id]) => id !== target.id),
          );
          const refused = refusal(await submit(rest));
          if (refused !== undefined)
            return `${name} could not be removed: ${refused}`;
          setDone(`${name} was removed.`);
          return undefined;
        }),
    });
  };

  const chooseFile = (target: ResourceDescriptor | undefined) => {
    const input = fileInput.current;
    if (input === null) return;
    replacing.current = target;
    input.accept = acceptedExtensions(target?.kind ?? 'file').join(',');
    input.click();
  };

  const listed = descriptors ?? [];
  return (
    <>
      <Heading level="h2" tabIndex={-1} data-canvas-heading="">
        Resources
      </Heading>
      <Paragraph>
        The images, audio, video, network data and map layers that the
        protocol’s stages use. A file that you add or replace is stored in
        REDCap when the change is saved. Files can also be added in the stages
        that use them.
      </Paragraph>
      {access === 'readOnly' && (
        <Alert variant="warning" className="mb-4">
          The protocol was saved in another window, so its resources cannot be
          changed here. Reload this page to edit them.
        </Alert>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Button
          icon={
            busy ? (
              <LoaderCircle className="motion-safe:animate-spin" />
            ) : (
              <Plus />
            )
          }
          disabled={readOnly || busy}
          data-nc-action="add-resource"
          onClick={() => chooseFile(undefined)}
        >
          Add a resource
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept={acceptedExtensions('file').join(',')}
          className="hidden"
          data-nc="resource-input"
          aria-hidden
          tabIndex={-1}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            const target = replacing.current;
            replacing.current = undefined;
            if (file === undefined) return;
            void (target === undefined ? add(file) : replace(target, file));
          }}
        />
      </div>
      <div role="status" aria-live="polite" className="mb-4 empty:hidden">
        {busy ? (uploadNote === '' ? 'Saving…' : uploadNote) : done}
      </div>
      {problem !== undefined && (
        <Alert variant="destructive" className="mb-4" data-nc="resource-error">
          {problem.message}
        </Alert>
      )}
      {descriptors === undefined ? (
        <Paragraph>Reading the resources…</Paragraph>
      ) : listed.length === 0 ? (
        <Paragraph>The protocol has no resources yet.</Paragraph>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Resources">
          {listed.map((descriptor) => (
            <ResourceRow
              key={descriptor.id}
              descriptor={descriptor}
              uses={uses.get(descriptor.id) ?? []}
              readOnly={readOnly}
              busy={busy}
              onReplace={() => chooseFile(descriptor)}
              onRemove={() => void remove(descriptor)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
