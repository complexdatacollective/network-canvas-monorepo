/* eslint-disable jsx-a11y/media-has-caption */
import { useContext, useEffect, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { formatListNodes, useAppIntl } from '@codaco/app-i18n/react';
import { getNetworkColumns } from '@codaco/protocol-builder-core/resources/assetTools';

import { useResourceContent } from '../../resourcesPage/useResourceContent.ts';
import { useResourceUrl } from '../../resourcesPage/useResourceUrl.ts';
import { summaryMessages } from '../summaryMessages.ts';
import MiniTable from './MiniTable.tsx';
import SummaryContext from './SummaryContext.tsx';
const messages = defineMessages({
  english: {
    id: 'protocolBuilder.protocolSummary.asset.english',
    defaultMessage: 'English',
    description:
      "Accessible name of the captions track on a video or audio resource in the printable protocol summary. It names the track's language, English; read only by screen readers.",
  },
});

type AssetProps = {
  id: string;
  size?: string | null;
};

const mediaClass =
  'inline-block w-1/2 bg-[#808080] text-[0] [&_img]:w-full [&_video]:w-full';
const imagePreviewClass =
  'inline-block aspect-video w-1/2 overflow-hidden bg-[#808080] text-[0] [&_img]:block [&_img]:size-full [&_img]:object-contain [&_img]:object-center';
const responsiveSvgPreviewClass =
  'inline-block h-[180px] w-[320px] overflow-hidden bg-[#808080] text-[0] [&_img]:block [&_img]:h-[720px] [&_img]:w-[1280px] [&_img]:max-w-none [&_img]:origin-top-left [&_img]:scale-[0.25] [&_img]:object-contain [&_img]:object-center';

const readAttributeNames = async (source: string, text: string) =>
  (await getNetworkColumns(source, text))?.map(({ heading }) => heading);

type NetworkAssetProps = { id: string; name?: string };

const NetworkAsset = ({ id, name }: NetworkAssetProps) => {
  const intl = useAppIntl();
  const variables = useResourceContent(id, readAttributeNames);
  // The list is formatted from the plain names, because a language can choose
  // its list words by the name beside them (Spanish writes "Ana e Isabel" but
  // "Ana y Juan"). Each name is isolated in the direction that the list's
  // text isolates it in, so a name such as "2024" reads right to left in a
  // right-to-left list.
  const attributeList = formatListNodes(
    intl,
    variables ?? [],
    (variable, _index, dir) => <bdi dir={dir}>{variable}</bdi>,
  );

  return (
    variables && (
      <MiniTable
        rotated
        rows={[
          [
            intl.formatMessage(summaryMessages.name),
            <bdi key="name">{name}</bdi>,
          ],
          [
            intl.formatMessage(summaryMessages.type),
            intl.formatMessage(summaryMessages.network),
          ],
          [intl.formatMessage(summaryMessages.attributes), attributeList],
        ]}
      />
    )
  );
};

const Asset = ({ id, size = null }: AssetProps) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);
  const { type, name } = protocol.assetManifest?.[id] ?? {};
  const url = useResourceUrl(id);
  const isSvg = name?.toLowerCase().endsWith('.svg') ?? false;
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [duration, setDuration] = useState(0);
  const durationLabel = intl.formatNumber(duration, {
    style: 'unit',
    unit: 'second',
    unitDisplay: 'narrow',
    maximumFractionDigits: 2,
  });
  useEffect(() => {
    const videoElement = videoRef.current;
    const audioElement = audioRef.current;
    const element =
      type === 'video' ? videoElement : type === 'audio' ? audioElement : null;
    if (!element) return undefined;

    const metaDataListener = () => {
      if (Number.isFinite(element.duration)) {
        setDuration(element.duration);
      }
    };
    element.addEventListener('loadedmetadata', metaDataListener);
    return () => {
      element.removeEventListener('loadedmetadata', metaDataListener);
    };
  }, [type]);

  return (
    <div id={`asset-${id}`}>
      {type === 'image' && (
        <MiniTable
          rotated
          rows={[
            [
              intl.formatMessage(summaryMessages.name),
              <bdi key="name">{name}</bdi>,
            ],
            ...(size
              ? [[intl.formatMessage(summaryMessages.blockSize), size]]
              : []),
            [
              intl.formatMessage(summaryMessages.type),
              intl.formatMessage(summaryMessages.image),
            ],
            // eslint-disable-next-line jsx-a11y/media-has-caption
            [
              intl.formatMessage(summaryMessages.preview),
              <div
                key="image-preview"
                className={
                  isSvg ? responsiveSvgPreviewClass : imagePreviewClass
                }
              >
                <img src={url} alt={name} />
              </div>,
            ],
          ]}
        />
      )}

      {type === 'video' && (
        <MiniTable
          rotated
          rows={[
            [
              intl.formatMessage(summaryMessages.name),
              <bdi key="name">{name}</bdi>,
            ],
            ...(size
              ? [[intl.formatMessage(summaryMessages.blockSize), size]]
              : []),
            [
              intl.formatMessage(summaryMessages.type),
              intl.formatMessage(summaryMessages.video),
            ],
            [intl.formatMessage(summaryMessages.duration), durationLabel],
            [
              intl.formatMessage(summaryMessages.preview),
              <div key="video-preview" className={mediaClass}>
                <video
                  src={url}
                  ref={videoRef}
                  preload="auto"
                  aria-label={name}
                >
                  <source src={`${url}#t=1`} type="video/mp4" />
                  <track
                    kind="captions"
                    srcLang="en"
                    label={intl.formatMessage(messages.english)}
                  />
                </video>
              </div>,
            ],
          ]}
        />
      )}

      {type === 'audio' && (
        <MiniTable
          rotated
          rows={[
            [
              intl.formatMessage(summaryMessages.name),
              <bdi key="name">{name}</bdi>,
            ],
            ...(size
              ? [[intl.formatMessage(summaryMessages.blockSize), size]]
              : []),
            [
              intl.formatMessage(summaryMessages.type),
              intl.formatMessage(summaryMessages.audio),
            ],
            [intl.formatMessage(summaryMessages.duration), durationLabel],
            [
              intl.formatMessage(summaryMessages.preview),
              <audio
                key="audio-preview"
                src={url}
                ref={audioRef}
                aria-label={name}
              >
                <track
                  kind="captions"
                  srcLang="en"
                  label={intl.formatMessage(messages.english)}
                />
              </audio>,
            ],
          ]}
        />
      )}

      {type === 'network' && <NetworkAsset id={id} name={name} />}

      {type === 'geojson' && (
        <MiniTable
          rotated
          rows={[
            [
              intl.formatMessage(summaryMessages.name),
              <bdi key="name">{name}</bdi>,
            ],
            [
              intl.formatMessage(summaryMessages.type),
              intl.formatMessage(summaryMessages.geoJSON),
            ],
          ]}
        />
      )}

      {type === 'apikey' && (
        <MiniTable
          rotated
          rows={[
            [
              intl.formatMessage(summaryMessages.name),
              <bdi key="name">{name}</bdi>,
            ],
            [
              intl.formatMessage(summaryMessages.type),
              intl.formatMessage(summaryMessages.aPIKey),
            ],
          ]}
        />
      )}
    </div>
  );
};

export default Asset;
