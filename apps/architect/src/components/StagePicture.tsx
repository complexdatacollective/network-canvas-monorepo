import type { IllustrationSettings } from '@codaco/interface-images/illustrationSettings';
import StageTypeImage from '@codaco/protocol-builder/interfaces/StageTypeImage';
import { useBackgroundImageUrl } from '~/hooks/useBackgroundImageUrl';

type StagePictureProps = {
  type: string;
  /** Without these, the illustration has its default look. */
  settings?: IllustrationSettings;
  className?: string;
};

type StoredBackgroundPictureProps = {
  type: string;
  colors: IllustrationSettings['colors'];
  assetId: string;
  className?: string;
};

const StoredBackgroundPicture = ({
  assetId,
  ...picture
}: StoredBackgroundPictureProps) => {
  const imageUrl = useBackgroundImageUrl(assetId);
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
 */
const StagePicture = ({ type, settings, className }: StagePictureProps) =>
  typeof settings?.background === 'object' ? (
    <StoredBackgroundPicture
      type={type}
      colors={settings.colors}
      assetId={settings.background.assetId}
      className={className}
    />
  ) : (
    <StageTypeImage
      type={type}
      colors={settings?.colors}
      background={settings?.background}
      className={className}
    />
  );

export default StagePicture;
