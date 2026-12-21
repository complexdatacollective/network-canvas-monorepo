import type { ComponentType } from 'react';

import RichTextEditorField, {
  type RichTextAssetBlockAttributes,
  type RichTextAssetBlockViewProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { assetBlockAttributes } from '@codaco/fresco-ui/testing/assetBlock';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** The attributes of each block in a document that the field said it has. */
export const blocksIn = (document: unknown): Record<string, unknown>[] => {
  const content =
    isRecord(document) && Array.isArray(document.content)
      ? document.content
      : [];
  return content.flatMap((node: unknown) =>
    isRecord(node) && node.type === 'assetBlock' && isRecord(node.attrs)
      ? [node.attrs]
      : [],
  );
};

/**
 * A field labelled "Content" whose text has one block, drawn by `View`,
 * between two paragraphs, as a stage editor's text has a file. Select the
 * block (`selectBlock`) to show its tab.
 */
export function AssetBlockEditor({
  View,
  attributes = {},
  onChange,
  editable = true,
}: Readonly<{
  View: ComponentType<RichTextAssetBlockViewProps>;
  attributes?: Partial<RichTextAssetBlockAttributes>;
  onChange?: (value: unknown) => void;
  editable?: boolean;
}>) {
  return (
    <RichTextEditorField
      id="content"
      name="content"
      aria-label="Content"
      changeMode="input"
      value={{
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Before' }] },
          { type: 'assetBlock', attrs: assetBlockAttributes(attributes) },
          { type: 'paragraph', content: [{ type: 'text', text: 'After' }] },
        ],
      }}
      onChange={onChange}
      readOnly={!editable}
      assetBlocks={{ View }}
    />
  );
}
