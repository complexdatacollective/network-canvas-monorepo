import { type ComponentType, useLayoutEffect, useRef, useState } from 'react';

import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import {
  assetBlockAudioRowVariants,
  assetBlockMediaVariants,
  assetBlockVideoStyle,
} from '@codaco/fresco-ui/assetBlockLayout';
import { Badge } from '@codaco/fresco-ui/Badge';
import {
  assetBlockFileProps,
  blockBoxProps,
  BlockDeleteButton,
  BlockSettingsButton,
  BlockShelf,
  BlockShelfRoot,
  BlockTab,
  type RichTextAssetBlockKind,
  type RichTextAssetBlockViewProps,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { useInterfaceLanguage } from '@codaco/fresco-ui/interfaceLanguage';
import { isEventFromOwnSubtree } from '@codaco/fresco-ui/PortalContainer';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { messages, SIZE_LABELS } from './assetBlockMessages.ts';
import {
  AssetBlockSettings,
  type AssetBlockFileField,
} from './AssetBlockSettings.tsx';
import { hasRatio, useDrawnFile } from './drawnFile.ts';
import { videoClickAt, videoHasStarted } from './videoClicks.ts';

/** A file a block names, as the page it is edited on knows it. */
export type KnownAsset = Readonly<{
  kind: RichTextAssetBlockKind;
  name: string;
}>;

/** How a view finds and draws the files its blocks name. */
export type AssetBlockViewSource = Readonly<{
  /**
   * The file an id names, or `undefined` when the protocol holds no such
   * file or holds one a page cannot show. A hook: called as the view renders.
   */
  useAsset: (assetId: string) => KnownAsset | undefined;
  /** Draws the file itself. */
  Preview: ComponentType<
    KnownAsset & Readonly<{ assetId: string; className?: string }>
  >;
  /**
   * Where a block's settings offer to replace its file. Without one, a block
   * keeps the file it has, and is deleted to be rid of it.
   */
  FileField?: AssetBlockFileField;
}>;

// The language of the text where an element sits: what the nearest `lang`
// says, or nothing where none does.
const languageAt = (element: Element): string | undefined =>
  element.closest('[lang]')?.getAttribute('lang') ?? undefined;

// The direction text runs in where an element sits: what the nearest `dir`
// says, or what the browser worked out where that says `auto`.
const directionAt = (element: Element): 'ltr' | 'rtl' => {
  const stated = element.closest('[dir]')?.getAttribute('dir');
  if (stated === 'rtl' || stated === 'ltr') return stated;
  return getComputedStyle(element).direction === 'rtl' ? 'rtl' : 'ltr';
};

const SETTINGS_NAMES = {
  image: 'Image settings',
  audio: 'Audio settings',
  video: 'Video settings',
} as const;

/** The name of the button that deletes a block, by the kind of its file. */
const DELETE_NAMES = {
  image: 'Delete image',
  audio: 'Delete audio',
  video: 'Delete video',
} as const;

/**
 * How a block is drawn in the text of a page being written: the file as the
 * participant will meet it, at the size and place it is given. While the
 * block shows its chrome (the pointer is over it, or it is selected), its
 * tab (`BlockTab`) stands in the gutter at the end of its line, beside the
 * file, with the settings button and the button that deletes the block. The
 * settings (`AssetBlockSettings`) open in the block's shelf (`BlockShelf`),
 * under the file, inside the block's frame: neither ever covers the file or
 * a player's controls, in any browser. While the block is selected, the
 * editor's resize handle (`resizeHandle`) stands beside the bottom corner of
 * a picture, and while it is dragged the picture follows the pointer, with
 * the size it would take named on the picture. A press on the file selects
 * the block, and a player's controls work whether or not it is selected; a
 * click on a video's picture only selects it (`videoClickAt`). A block
 * naming a file the protocol no longer contains, or one a page cannot show,
 * says so, since that is what the researcher needs to put right; its tab has
 * only the button that deletes it.
 *
 * Made from where its files come from (`AssetBlockViewSource`), so the stage
 * editor and the translation table draw the same block from their own stores.
 */
export const createAssetBlockView = ({
  useAsset,
  Preview,
  FileField,
}: AssetBlockViewSource): ComponentType<RichTextAssetBlockViewProps> =>
  function AssetBlockView({
    attributes,
    editable,
    update,
    resizeHandle,
    resizing,
    remove,
    returnToText,
    selectKeepingFocus,
  }) {
    const intl = useAppIntl();
    const asset = useAsset(attributes.assetId);
    const lineRef = useRef<HTMLDivElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const drawn = useDrawnFile(boxRef);
    // The direction of the text, which the block's description is typed in,
    // and not the interface's: a page written in Arabic is edited from an
    // English interface, and the other way about. Read at the block, since
    // the shelf takes the interface's direction.
    const appDirection = useAppDirection();
    const [direction, setDirection] = useState(appDirection);
    // And the text's language, which the block's description is written in.
    const [language, setLanguage] = useState<string | undefined>(undefined);
    // What the block says in the interface's own words, inside text in the
    // language being written.
    const interfaceLanguage = useInterfaceLanguage();
    // Whether the shelf is open: only from the settings button (or Enter on
    // the selected block, which presses it).
    const [open, setOpen] = useState(false);
    const settingsOpen = open && editable && asset !== undefined;
    // Both read as the shelf is about to open, where they may since have
    // changed.
    useLayoutEffect(() => {
      if (settingsOpen && lineRef.current !== null) {
        setDirection(directionAt(lineRef.current));
        setLanguage(languageAt(lineRef.current));
      }
    }, [settingsOpen]);
    const boxed = asset !== undefined && asset.kind !== 'audio';

    return (
      <BlockShelfRoot
        open={settingsOpen}
        onOpenChange={(next) => {
          if (next) selectKeepingFocus();
          setOpen(next);
        }}
      >
        <div ref={lineRef} className="relative">
          {editable && (
            <BlockTab>
              {/* A file that cannot be shown has nothing to set: it is only deleted. */}
              {asset !== undefined && (
                <BlockSettingsButton name={SETTINGS_NAMES[asset.kind]} />
              )}
              <BlockDeleteButton
                name={
                  asset === undefined
                    ? 'Delete block'
                    : DELETE_NAMES[asset.kind]
                }
                onClick={remove}
              />
            </BlockTab>
          )}
          <div
            ref={boxRef}
            className={cx(
              'relative',
              asset?.kind === 'audio' && assetBlockAudioRowVariants(),
            )}
            // A video's width at each size comes from its shape, once it has
            // said what that is (`assetBlockMediaVariants`).
            style={
              asset?.kind === 'video'
                ? assetBlockVideoStyle(drawn?.ratio)
                : undefined
            }
            {...assetBlockFileProps}
            // Until the file is drawn, its frame goes round the whole block.
            {...(drawn === undefined && blockBoxProps(false))}
            // A click on a video's picture selects the block (as it is
            // pressed) and does not also start or stop the video, which only
            // the player's controls do (`videoClickAt`). Chromium and Firefox
            // start or stop a video as the default action of a click on its
            // picture; Safari does so as the click reaches the player,
            // whether or not that is prevented, so a click on the picture
            // does not go on to reach it. Where Safari draws its controls
            // depends on whether the video has started (`videoHasStarted`).
            // A video in a dialog opened from the shelf is not the block's.
            onClickCapture={(event) => {
              const { target } = event;
              if (
                !editable ||
                !isEventFromOwnSubtree(event) ||
                !(target instanceof HTMLVideoElement)
              ) {
                return;
              }
              const landed = videoClickAt(
                target.getBoundingClientRect(),
                event.clientX,
                event.clientY,
                videoHasStarted(target),
              );
              if (landed === 'player') return;
              event.preventDefault();
              if (landed === 'picture') event.stopPropagation();
            }}
          >
            {asset === undefined ? (
              <Badge tone="warning" {...interfaceLanguage}>
                {intl.formatMessage(messages.unusable)}
              </Badge>
            ) : (
              <Preview
                assetId={attributes.assetId}
                kind={asset.kind}
                name={
                  attributes.description.trim() === ''
                    ? asset.name
                    : attributes.description
                }
                className={
                  asset.kind === 'audio'
                    ? ''
                    : // Drawn as the interview draws it, with the smaller
                      // corners of a boxed block. While the handle is
                      // dragged, it is held to the height it is dragged to.
                      assetBlockMediaVariants({
                        kind: asset.kind,
                        ...(resizing === undefined
                          ? { size: attributes.size ?? undefined }
                          : { dragged: true }),
                        className: 'rounded-sm',
                      })
                }
              />
            )}
            {drawn !== undefined && (
              // Where the file is drawn, which its frame is drawn round: a
              // small picture in a wide box has it round itself. The resize
              // handle stands beside its bottom corner.
              <div
                className="pointer-events-none absolute"
                style={{
                  left: drawn.left,
                  top: drawn.top,
                  width: drawn.width,
                  height: drawn.height,
                }}
                {...blockBoxProps(boxed)}
              >
                {boxed && hasRatio(drawn) && resizeHandle}
                {resizing !== undefined && (
                  <span
                    {...interfaceLanguage}
                    className="bg-primary text-primary-contrast elevation-low absolute end-3 bottom-3 rounded-sm px-2 py-0.5 text-xs font-bold whitespace-nowrap"
                  >
                    {intl.formatMessage(SIZE_LABELS[resizing.size ?? 'full'])}
                  </span>
                )}
              </div>
            )}
          </div>
          {asset !== undefined && (
            <BlockShelf
              name={SETTINGS_NAMES[asset.kind]}
              className="rounded-sm"
              margins={{ top: '0.5rem' }}
            >
              <AssetBlockSettings
                asset={asset}
                attributes={attributes}
                direction={direction}
                language={language}
                update={update}
                remove={remove}
                returnToText={returnToText}
                FileField={FileField}
              />
            </BlockShelf>
          )}
        </div>
      </BlockShelfRoot>
    );
  };
