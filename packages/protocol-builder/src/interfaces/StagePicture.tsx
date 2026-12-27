import type { IllustrationSettings } from '@codaco/interface-images/illustrationSettings';

import type { ProtocolEditorHost } from '../host/editorHost.ts';
import { useOptionalEditorHost } from '../host/EditorHostProvider.tsx';
import StageTypeImage from './StageTypeImage.tsx';
import { useBackgroundImageUrl } from './useBackgroundImageUrl.ts';

type StagePictureProps = {
  type: string;
  /** Without these, the illustration has its default look. */
  settings?: IllustrationSettings;
  className?: string;
};

type StoredBackgroundPictureProps = {
  host: ProtocolEditorHost;
  type: string;
  colors: IllustrationSettings['colors'];
  assetId: string;
  className?: string;
};

const StoredBackgroundPicture = ({
  host,
  assetId,
  ...picture
}: StoredBackgroundPictureProps) => {
  const imageUrl = useBackgroundImageUrl(host, assetId);
  return (
    <StageTypeImage
      {...picture}
      background={imageUrl === undefined ? 'blank' : { imageUrl }}
    />
  );
};

/**
 * The illustration of a stage's interface in the stage's own colors and on its
 * own background. Decorative: the stage is always named beside it.
 *
 * An image background is read through the editor's host, and is blank where
 * there is none.
 */
const StagePicture = ({ type, settings, className }: StagePictureProps) => {
  const host = useOptionalEditorHost();
  const background = settings?.background;
  if (typeof background === 'object' && host !== undefined) {
    return (
      <StoredBackgroundPicture
        host={host}
        type={type}
        colors={settings?.colors ?? {}}
        assetId={background.assetId}
        className={className}
      />
    );
  }
  return (
    <StageTypeImage
      type={type}
      colors={settings?.colors}
      background={typeof background === 'object' ? 'blank' : background}
      className={className}
    />
  );
};

export default StagePicture;
