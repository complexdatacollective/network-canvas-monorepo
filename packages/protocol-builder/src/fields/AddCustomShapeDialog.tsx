import { Redacted } from 'effect';
import { ImageUp } from 'lucide-react';
import {
  type FormEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages, formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog, { type DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Node, { isNodeColorSequence } from '@codaco/fresco-ui/Node';
import {
  type CustomNodeShape,
  resolveNodeShapeReference,
} from '@codaco/protocol-validation';

import {
  customShapeForAsset,
  customShapeReference,
  type CustomShapes,
  shapeNameFromFile,
  shapeNameIssue,
} from '../codebook/customShapes.ts';
import { renderCustomShapesDocsLink } from '../codebook/customShapesDocsLink.tsx';
import { useNodeShapeSvgs } from '../codebook/useNodeShapeSvgs.ts';
import { useDiscardDraftGuard } from '../form/discardDraftGuard.ts';
import { useResourceClient, useStagedResources } from '../resources/client.tsx';
import {
  contentNotice,
  type NodeShapeNotice,
} from '../resources/components/nodeShapeResource.ts';
import { ResourceBrowserBody } from '../resources/components/ResourceBrowserDialog.tsx';
import {
  acceptsResourceKind,
  unsupportedResourceKindMessage,
} from '../resources/components/resourceKinds.ts';
import type { ResourceDescriptor } from '../resources/types.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.addCustomShape.title',
    defaultMessage: 'Add a custom shape',
    description:
      'Title of the dialog where a researcher chooses or imports an SVG image and names it, to add it as a custom node shape. A custom shape is an SVG image the researcher added to draw nodes of one node type.',
  },
  description: {
    id: 'protocolBuilder.addCustomShape.description',
    defaultMessage:
      'Choose an SVG image that is already in this protocol, or import a new SVG file. To learn how to design an SVG file for a custom shape, see <link>Using Custom Node Shapes</link> in the documentation.',
    description:
      'Description under the title of the dialog for adding a custom node shape. The text inside the link tags is the title of a documentation page and opens it. SVG is a file format name and is not translated.',
  },
  imageLabel: {
    id: 'protocolBuilder.addCustomShape.imageLabel',
    defaultMessage: 'Image',
    description:
      'Small label above the file name of the SVG image chosen for a new custom node shape.',
  },
  chooseAnother: {
    id: 'protocolBuilder.addCustomShape.chooseAnother',
    defaultMessage: 'Choose a different image',
    description:
      'Button that returns from naming a new custom node shape to choosing its SVG image.',
  },
  previewLabel: {
    id: 'protocolBuilder.addCustomShape.previewLabel',
    defaultMessage: 'Label',
    description:
      'Sample text drawn inside the preview of a new custom node shape, to show where and in what color a node’s label will appear. Keep it short.',
  },
  centredLabel: {
    id: 'protocolBuilder.addCustomShape.centredLabel',
    defaultMessage:
      'This image has no label area, so the label will be placed in the center of the shape.',
    description:
      'Notice shown when a researcher chooses an SVG image for a custom node shape that does not say where the node’s label goes.',
  },
  nameLabel: {
    id: 'protocolBuilder.addCustomShape.nameLabel',
    defaultMessage: 'Shape name',
    description:
      'Label of the field that names a new custom node shape. A custom shape is an SVG image the researcher added to draw nodes of one node type.',
  },
  nameHint: {
    id: 'protocolBuilder.addCustomShape.nameHint',
    defaultMessage:
      'This name is shown in the shape picker and in the shape mapping.',
    description:
      'Guidance under the name field of a new custom node shape. The shape picker chooses the default shape of the node type; the shape mapping chooses a shape for each value of one of its attributes.',
  },
  add: {
    id: 'protocolBuilder.addCustomShape.add',
    defaultMessage: 'Add shape',
    description:
      'Button that adds the named SVG image as a custom node shape and closes the dialog.',
  },
});

type Chosen = Readonly<{
  descriptor: ResourceDescriptor;
  notice: NodeShapeNotice | undefined;
  /** Imported by this dialog, so it is this dialog's to discard if not used. */
  imported: boolean;
}>;

export type AddCustomShapeDialogProps = Readonly<{
  open: boolean;
  /** The node type's shapes, so a name or an image is not used twice. */
  shapes: CustomShapes | undefined;
  nodeColor?: string;
  disabled?: boolean;
  /**
   * Called with the new shape. `imported` says that the image was imported
   * while the dialog was open, so it is not used anywhere else yet.
   */
  onAdd: (shape: CustomNodeShape, imported: boolean) => void;
  /** Called when the image chosen already draws one of the type's shapes. */
  onExisting: (shapeId: string) => void;
  onClose: () => void;
  finalFocus?: DialogProps['finalFocus'];
}>;

/**
 * Adds a custom shape to a node type in two steps: choose or import an SVG
 * image, then name the shape. The image is checked before it is offered, and
 * an image this dialog imported is discarded again if no shape is added with
 * it.
 */
export default function AddCustomShapeDialog({
  open,
  shapes,
  nodeColor = 'node-color-seq-1',
  disabled = false,
  onAdd,
  onExisting,
  onClose,
  finalFocus,
}: AddCustomShapeDialogProps) {
  const intl = useAppIntl();
  const resources = useResourceClient();
  const { staged } = useStagedResources();
  const formId = useId();
  const [chosen, setChosen] = useState<Chosen | undefined>(undefined);
  const [name, setName] = useState('');
  /** Encoded, so it follows a change of language while it is on screen. */
  const [nameIssue, setNameIssue] = useState<string | undefined>(undefined);
  const [refusal, setRefusal] = useState<string | undefined>(undefined);
  const nameInput = useRef<HTMLInputElement>(null);
  const chooseStep = useRef<HTMLDivElement>(null);

  // What the edit had staged when the dialog opened. Anything staged after
  // that, and chosen here, was imported here.
  const latestStaged = useRef(staged);
  const stagedBefore = useRef(new Set<string>());
  useEffect(() => {
    latestStaged.current = staged;
  }, [staged]);
  useEffect(() => {
    if (open) {
      stagedBefore.current = new Set(latestStaged.current.map(({ id }) => id));
    }
  }, [open]);

  const importDraft = useRef(false);
  const onDraftChange = useCallback((hasDraft: boolean) => {
    importDraft.current = hasDraft;
  }, []);

  const color = isNodeColorSequence(nodeColor) ? nodeColor : 'node-color-seq-1';
  const asset = chosen?.descriptor.id;
  const shapeSvgs = useNodeShapeSvgs(asset === undefined ? [] : [asset]);

  useEffect(() => {
    if (chosen !== undefined) nameInput.current?.focus();
  }, [chosen]);

  const releaseChosen = () => {
    if (chosen?.imported === true) {
      void resources.discardStaged(chosen.descriptor.id);
    }
    setChosen(undefined);
    setNameIssue(undefined);
  };

  const close = () => {
    releaseChosen();
    setRefusal(undefined);
    onClose();
  };

  const requestClose = useDiscardDraftGuard({
    hasDraft: () => chosen !== undefined || importDraft.current,
    onClose: close,
    open,
  });

  const handleSelect = (
    descriptor: ResourceDescriptor,
    notice?: NodeShapeNotice,
  ) => {
    if (!acceptsResourceKind('nodeShape', descriptor.kind)) {
      setRefusal(unsupportedResourceKindMessage('nodeShape'));
      return;
    }
    const reference = resources.referenceStaged(descriptor.id);
    if (reference.status === 'failed') {
      setRefusal(reference.failure.message);
      return;
    }
    setRefusal(undefined);

    // One image draws one shape: choosing it again goes to the shape that
    // already uses it rather than adding a copy under another name.
    const existing = customShapeForAsset(shapes, descriptor.id);
    if (existing !== undefined) {
      onExisting(existing);
      return;
    }

    setChosen({
      descriptor,
      notice,
      imported:
        descriptor.status === 'staged' &&
        !stagedBefore.current.has(descriptor.id),
    });
    setName(
      shapeNameFromFile(
        Redacted.value(descriptor.name),
        Object.values(shapes ?? {}).map((shape) => shape.name),
      ),
    );
    setNameIssue(undefined);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The dialog is portalled but stays a React descendant of the node type
    // editor's form, which would otherwise receive this submit too.
    event.stopPropagation();
    if (chosen === undefined || disabled) return;
    const issue = shapeNameIssue(name, shapes);
    if (issue !== undefined) {
      setNameIssue(issue);
      nameInput.current?.focus();
      return;
    }
    onAdd({ name: name.trim(), asset: chosen.descriptor.id }, chosen.imported);
    setChosen(undefined);
    setNameIssue(undefined);
  };

  const chooseAnother = () => {
    releaseChosen();
    // The name step and the button that was pressed are gone.
    requestAnimationFrame(() => chooseStep.current?.focus());
  };

  return (
    <Dialog
      open={open}
      closeDialog={requestClose}
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(messages.description, {
        link: renderCustomShapesDocsLink,
      })}
      size={chosen === undefined ? 'workspace' : 'readable'}
      {...(finalFocus === undefined ? {} : { finalFocus })}
      footer={
        <>
          <Button type="button" color="default" onClick={requestClose}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          {chosen !== undefined && (
            <Button
              type="submit"
              form={formId}
              color="primary"
              disabled={disabled}
            >
              {intl.formatMessage(messages.add)}
            </Button>
          )}
        </>
      }
    >
      {refusal !== undefined && (
        <div role="alert" className="text-destructive-ink mb-4 text-sm">
          {formatMessageError(refusal, intl) ?? refusal}
        </div>
      )}

      {open && chosen === undefined && (
        <div ref={chooseStep} tabIndex={-1} className="outline-none">
          <ResourceBrowserBody
            kind="nodeShape"
            onSelect={handleSelect}
            onDraftChange={onDraftChange}
            disabled={disabled}
          />
        </div>
      )}

      {open && chosen !== undefined && asset !== undefined && (
        <form
          id={formId}
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-6"
        >
          <div className="flex flex-wrap items-center gap-6">
            <Node
              presentational
              shape={resolveNodeShapeReference(
                customShapeReference('preview'),
                { preview: { asset } },
                shapeSvgs,
              )}
              color={color}
              label={intl.formatMessage(messages.previewLabel)}
              size="sm"
            />
            <div className="flex min-w-0 flex-col items-start gap-3">
              <div className="flex min-w-0 flex-col">
                <span className="text-sm text-current/70">
                  {intl.formatMessage(messages.imageLabel)}
                </span>
                <span
                  dir="auto"
                  className="text-match-parent font-semibold wrap-anywhere"
                >
                  {Redacted.value(chosen.descriptor.name)}
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                icon={<ImageUp aria-hidden="true" />}
                onClick={chooseAnother}
                disabled={disabled}
              >
                {intl.formatMessage(messages.chooseAnother)}
              </Button>
            </div>
          </div>

          {chosen.notice !== undefined &&
            (chosen.notice.removed.length > 0 ||
              chosen.notice.centredLabel) && (
              <Alert variant="info" appearance="soft" density="compact">
                <AlertDescription>
                  {chosen.notice.removed.length > 0 && (
                    <p>{contentNotice(intl, chosen.notice)}</p>
                  )}
                  {chosen.notice.centredLabel && (
                    <p>{intl.formatMessage(messages.centredLabel)}</p>
                  )}
                </AlertDescription>
              </Alert>
            )}

          <UnconnectedField
            name="customShapeName"
            label={intl.formatMessage(messages.nameLabel)}
            hint={intl.formatMessage(messages.nameHint)}
            component={InputField}
            ref={nameInput}
            value={name}
            onChange={(next) => {
              setName(next ?? '');
              setNameIssue(undefined);
            }}
            required
            disabled={disabled}
            errors={nameIssue === undefined ? undefined : [nameIssue]}
            showErrors
          />
        </form>
      )}
    </Dialog>
  );
}
