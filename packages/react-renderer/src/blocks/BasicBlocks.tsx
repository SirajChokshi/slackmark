import * as stylex from "@stylexjs/stylex";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { useBlockKitContext } from "../context.js";
import {
  ImageElement,
  InteractiveElement,
  UnhandledElement,
  imageSource,
} from "../elements/Elements.js";
import { ActionMenu, useDismissOnOutsidePress } from "../elements/Menu.js";
import {
  CaretDownIcon,
  CaretRightIcon,
  EllipsisVerticalIcon,
  OpenInWindowIcon,
  PaperclipIcon,
  PlayIcon,
} from "../icons.js";
import {
  blockIdentifier,
  discriminator,
  fallbackLabel,
  IMAGE_FALLBACK_LABEL,
  imageAccessibleName,
  isRecord,
} from "../runtime.js";
import { safeHref, safeImageSrc } from "../safe-url.js";
import { joinClassNames, styles } from "../styles.js";
import { Markdown } from "../text/Markdown.js";
import { RichText } from "../text/RichText.js";
import { Text } from "../text/Text.js";
import type {
  BlockComponentProps,
  ContextBlockData,
  DividerBlockData,
  FileBlockData,
  HeaderBlockData,
  ImageElementData,
  ImageBlockData,
  MarkdownBlockData,
  RichTextBlockData,
  SectionBlockData,
  VideoBlockData,
} from "../types.js";

function isImageElementData(value: unknown): value is ImageElementData {
  return isRecord(value) && value["type"] === "image";
}

function isChoiceGroupData(value: unknown): boolean {
  const type = discriminator(value);
  return type === "checkboxes" || type === "radio_buttons";
}

interface FrameProps {
  readonly blockId?: string | undefined;
  readonly blockType: string;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  /** Markdown blocks lay out flush: the Builder gives them no 4px frame. */
  readonly flush?: boolean | undefined;
}

/** Shared per-block wrapper (data attributes + base style); internal to blocks/. */
export function Frame({
  blockId,
  blockType,
  children,
  className,
  flush = false,
}: FrameProps): ReactElement {
  const sx = stylex.props(styles.block, flush && styles.blockFlush);
  const runtimeBlockId: unknown = blockId;
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={typeof runtimeBlockId === "string" ? runtimeBlockId : undefined}
      data-block-type={blockType}
    >
      {children}
    </div>
  );
}

export function SectionBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<SectionBlockData>): ReactElement {
  const accessory: unknown = block.accessory;
  const fields = Array.isArray(block.fields) ? block.fields : undefined;
  const { surface } = useBlockKitContext();
  const modal = surface === "modal";
  // Checkbox and radio accessories stack under the text (Slack's
  // --stack-accessory-wrapper) instead of sitting in the end column.
  const stacked = isChoiceGroupData(accessory);
  const accessorySx = stylex.props(
    styles.accessory,
    modal && styles.accessoryModal,
    stacked && styles.accessoryStacked,
    stacked && modal && styles.accessoryStackedModal,
  );
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div
        {...stylex.props(
          styles.section,
          modal && styles.sectionModal,
          stacked && styles.sectionStacked,
        )}
      >
        <div {...stylex.props(styles.sectionContent)}>
          {block.text === undefined ? null : <Text text={block.text} />}
          {fields === undefined ? null : (
            <div
              {...stylex.props(styles.fields, block.text !== undefined && styles.fieldsAfterText)}
            >
              {fields.map((field, index) => (
                <Text key={`${discriminator(field) ?? "unknown"}-${String(index)}`} text={field} />
              ))}
            </div>
          )}
        </div>
        {accessory === undefined ? null : isImageElementData(accessory) ? (
          <div {...accessorySx}>
            <ImageElement element={accessory} variant="accessory" />
          </div>
        ) : (
          <InteractiveElement
            blockId={blockIdentifier(block)}
            className={accessorySx.className}
            element={block.accessory}
            path={`${path}.accessory`}
            placement="accessory"
          />
        )}
      </div>
    </Frame>
  );
}

export function HeaderBlock({
  block,
  className,
}: BlockComponentProps<HeaderBlockData>): ReactElement {
  // Slack's Builder renders a header without a level as an h2 on the "flat"
  // scale (15px/900); explicit levels use the measured per-level scale
  // (docs/slack-style-baseline.md, "header block levels").
  const rawLevel = block.level === undefined ? undefined : Math.trunc(block.level);
  const level =
    rawLevel === undefined || Number.isNaN(rawLevel)
      ? undefined
      : Math.min(4, Math.max(1, rawLevel));
  const text: unknown = block.text;
  const content =
    isRecord(text) && typeof text["text"] === "string"
      ? text["text"]
      : fallbackLabel(block, "header");
  const headingStyles = stylex.props(
    styles.heading,
    level === 1 && styles.heading1,
    (level === undefined || level === 2) && styles.heading2,
    level === 3 && styles.heading3,
    level === 4 && styles.heading4,
  );
  const heading =
    level === 1 ? (
      <h1 {...headingStyles}>{content}</h1>
    ) : level === 3 ? (
      <h3 {...headingStyles}>{content}</h3>
    ) : level === 4 ? (
      <h4 {...headingStyles}>{content}</h4>
    ) : (
      <h2 {...headingStyles}>{content}</h2>
    );
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      {heading}
    </Frame>
  );
}

export function DividerBlock({
  block,
  className,
}: BlockComponentProps<DividerBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <hr {...stylex.props(styles.divider)} />
    </Frame>
  );
}

const IMAGE_SIZE_UNITS = ["kB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"] as const;

/**
 * Slack's `convertFilesize` with its defaults (read from the Builder bundle):
 * whole bytes under 1000, otherwise decimal units rounded to a whole number
 * ("5 kB", "1 MB" for 1.43 MB).
 */
function formatImageSize(bytes: number): string {
  if (bytes === 0) {
    return "0 bytes";
  }
  if (Math.abs(bytes) < 1000) {
    return `${String(Math.round(bytes))} B`;
  }
  let unit = 0;
  let size = bytes / 1000;
  while (Math.abs(size) >= 1000 && unit < IMAGE_SIZE_UNITS.length - 1) {
    size /= 1000;
    unit += 1;
  }
  return `${String(Math.round(size))} ${IMAGE_SIZE_UNITS[unit]}`;
}

const IMAGE_PREVIEW_MAX_WIDTH = 600;
const IMAGE_PREVIEW_MAX_HEIGHT = 400;

interface ImagePreviewBox {
  readonly height: number;
  readonly width: number;
}

/**
 * Slack's preview box (measured 2026-09-05): the natural size shrunk to fit
 * 600x400 and floored to whole pixels (1280x720 becomes 600x337), which the
 * column then clamps with `max-width: 100%` while keeping that ratio.
 */
function imagePreviewBox(image: HTMLImageElement): ImagePreviewBox | undefined {
  const { naturalHeight, naturalWidth } = image;
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return undefined;
  }
  const scale = Math.min(
    1,
    IMAGE_PREVIEW_MAX_WIDTH / naturalWidth,
    IMAGE_PREVIEW_MAX_HEIGHT / naturalHeight,
  );
  return {
    height: Math.floor(naturalHeight * scale),
    width: Math.floor(naturalWidth * scale),
  };
}

/** Slack shows an image's alt text as a tooltip after this long a hover. */
const IMAGE_TOOLTIP_DELAY_MS = 300;

interface ImageHoverChromeProps {
  readonly alt: string;
  readonly children: ReactNode;
  readonly href: string | undefined;
  readonly onHide: () => void;
}

/**
 * The chrome Slack lays over a hovered message image (measured 2026-09-06):
 * a 72×40 raised toolbar 10px inside the top-right corner — radius 12, the
 * popover ring plus a 1px/3px drop shadow, two 32px icon buttons with 20px
 * glyphs: "Open in new window" and "More actions" (a 300px menu, top-aligned
 * 4px before the toolbar, offering Copy link and Hide image) — and, 300ms
 * in, the alt text as a tooltip 8px above the image: 13px/700 on the inverse
 * surface, 8px/12px padding, radius 8, with a 9px diamond arrow.
 */
function ImageHoverChrome({ alt, children, href, onHide }: ImageHoverChromeProps): ReactElement {
  const [hovered, setHovered] = useState(false);
  const [tooltip, setTooltip] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreWrapRef = useRef<HTMLSpanElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const closeMore = useCallback((): void => {
    setMoreOpen(false);
  }, []);
  useDismissOnOutsidePress(moreOpen, moreWrapRef, closeMore);
  useEffect(() => {
    if (!hovered) {
      setTooltip(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setTooltip(true);
    }, IMAGE_TOOLTIP_DELAY_MS);
    return (): void => {
      clearTimeout(timer);
    };
  }, [hovered]);
  const showChrome = hovered || moreOpen;
  return (
    <div
      {...stylex.props(styles.imageBlockMedia, styles.imageHoverHost)}
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
    >
      {children}
      {tooltip && alt !== "" ? (
        <div {...stylex.props(styles.imageTooltip)} role="tooltip">
          {alt}
          <span {...stylex.props(styles.imageTooltipArrow)} aria-hidden="true" />
        </div>
      ) : null}
      <div
        {...stylex.props(styles.imageActions, showChrome && styles.imageActionsVisible)}
        data-image-actions
        onFocus={() => {
          setHovered(true);
        }}
      >
        {href === undefined ? null : (
          <a
            {...stylex.props(styles.imageActionButton)}
            aria-label="Open in new window"
            href={href}
            rel="noreferrer"
            tabIndex={showChrome ? undefined : -1}
            target="_blank"
          >
            <OpenInWindowIcon size={20} />
          </a>
        )}
        <span {...stylex.props(styles.imageActionMenuWrap)} ref={moreWrapRef}>
          <button
            {...stylex.props(styles.imageActionButton)}
            aria-controls={moreOpen ? menuId : undefined}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            aria-label="More actions"
            onClick={() => {
              setMoreOpen((open) => !open);
            }}
            ref={moreButtonRef}
            tabIndex={showChrome ? undefined : -1}
            type="button"
          >
            <EllipsisVerticalIcon size={20} />
          </button>
          {moreOpen ? (
            <ActionMenu
              id={menuId}
              items={[
                { label: "Copy link", value: "copy" },
                { label: "Hide image", value: "hide" },
              ]}
              label="More actions"
              onClose={() => {
                closeMore();
                moreButtonRef.current?.focus();
              }}
              onPick={(item) => {
                closeMore();
                if (item.value === "copy") {
                  if (href !== undefined) {
                    void navigator.clipboard?.writeText(href);
                  }
                  moreButtonRef.current?.focus();
                } else {
                  onHide();
                }
              }}
              placement="beside"
              width="wide"
            />
          ) : null}
        </span>
      </div>
    </div>
  );
}

interface MediaToggleProps {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** Names the media in the accessible label ("Hide image"). */
  readonly subject: string;
}

/**
 * Slack's expandable-media caret (image and video captions): a 15px button in
 * the highlight tone whose glyph swaps between down and right, as the Builder
 * swaps icons rather than rotating one.
 */
function MediaToggle({ expanded, onToggle, subject }: MediaToggleProps): ReactElement {
  return (
    <button
      {...stylex.props(styles.mediaToggle)}
      aria-expanded={expanded}
      aria-label={`${expanded ? "Hide" : "Show"} ${subject}`}
      onClick={onToggle}
      type="button"
    >
      <span {...stylex.props(styles.mediaToggleGlyph)} aria-hidden="true">
        {expanded ? <CaretDownIcon size={15} /> : <CaretRightIcon size={15} />}
      </span>
    </button>
  );
}

/**
 * Slack's image block (measured 2026-09-05): a 22px caption row — the title in
 * the 13px context tone, the file size in parentheses when the host's
 * `imageSize` resolver knows it, and a link-colored caret that collapses the
 * image — then the image 5px below in its preview box with an 8px radius.
 * Hovering the image reveals Slack's toolbar and alt-text tooltip.
 */
export function ImageBlock({
  block,
  className,
}: BlockComponentProps<ImageBlockData>): ReactElement {
  const { resolvers, surface } = useBlockKitContext();
  const [expanded, setExpanded] = useState(true);
  // Until the image loads the CSS caps size it; afterwards the measured box
  // reproduces Slack's whole-pixel ratio. A cached image can be complete before
  // React attaches `onLoad`, so the ref callback measures too.
  const [box, setBox] = useState<ImagePreviewBox | undefined>(undefined);
  const measure = useCallback((image: HTMLImageElement | null): void => {
    if (image === null || !image.complete) {
      return;
    }
    const next = imagePreviewBox(image);
    if (next === undefined) {
      return;
    }
    setBox((current) =>
      current?.width === next.width && current.height === next.height ? current : next,
    );
  }, []);
  const source = imageSource(block);
  const size = source === undefined ? undefined : resolvers.imageSize?.(source);
  const image = (
    <ImageElement
      element={block}
      imgRef={measure}
      onLoad={(event) => {
        measure(event.currentTarget);
      }}
      style={
        box === undefined
          ? undefined
          : {
              aspectRatio: `${String(box.width)} / ${String(box.height)}`,
              width: `${String(box.width)}px`,
            }
      }
      variant="block"
    />
  );
  // Modals and the home tab (measured 2026-09-06) put the image first — centred
  // in modals, 5px down on the home tab — and the title on a 22px row beneath
  // it, with no size or collapse caret.
  if (surface !== "message") {
    const modal = surface === "modal";
    return (
      <Frame blockId={block.block_id} blockType={block.type} className={className}>
        <div {...stylex.props(styles.imageBlock, modal && styles.imageBlockModal)}>
          <div {...stylex.props(modal ? styles.imageBlockMediaCentred : styles.imageBlockMedia)}>
            {image}
          </div>
          {block.title === undefined ? null : (
            <div {...stylex.props(styles.imageBlockCaption)}>
              <Text className={stylex.props(styles.imageBlockTitle).className} text={block.title} />
            </div>
          )}
        </div>
      </Frame>
    );
  }
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.imageBlock)}>
        <div {...stylex.props(styles.imageBlockCaption)}>
          {block.title === undefined ? null : (
            <Text className={stylex.props(styles.imageBlockTitle).className} text={block.title} />
          )}
          {size === undefined ? null : (
            <span {...stylex.props(styles.imageBlockSize)}>
              {block.title === undefined ? "" : " "}({formatImageSize(size)})
            </span>
          )}
          <MediaToggle
            expanded={expanded}
            onToggle={() => {
              setExpanded((open) => !open);
            }}
            subject="image"
          />
        </div>
        {expanded ? (
          <ImageHoverChrome
            alt={block.alt_text}
            // Only a loadable image gets an "Open in new window" link.
            href={safeImageSrc(source) === undefined ? undefined : safeHref(source)}
            onHide={() => {
              setExpanded(false);
            }}
          >
            {image}
          </ImageHoverChrome>
        ) : null}
      </div>
    </Frame>
  );
}

type ContextTextElementData = Extract<
  ContextBlockData["elements"][number],
  { readonly type: "mrkdwn" | "plain_text" }
>;
/**
 * Runtime payloads may carry context-element shapes this renderer does not
 * know; validation no longer runs before render, so gate on the full text
 * shape instead of assuming every non-image entry is a text object.
 */
function isContextTextElement(value: unknown): value is ContextTextElementData {
  return (
    isRecord(value) &&
    (value["type"] === "mrkdwn" || value["type"] === "plain_text") &&
    typeof value["text"] === "string"
  );
}

export function ContextBlock({
  block,
  className,
}: BlockComponentProps<ContextBlockData>): ReactElement {
  const elements: unknown = block.elements;
  const { surface } = useBlockKitContext();
  // Modal context blocks (measured 2026-09-06) drop the 4px block margins
  // (the modal wrapper spaces them) and shrink image elements to 16px.
  const modal = surface === "modal";
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.context, modal && styles.contextModal)}>
        {Array.isArray(elements) ? (
          elements.map((element, index) => {
            if (isImageElementData(element)) {
              return (
                <span
                  {...stylex.props(styles.contextImageLine)}
                  key={`${element.type}-${String(index)}`}
                >
                  <ImageElement element={element} variant={modal ? "contextCompact" : "context"} />
                </span>
              );
            }
            if (!isContextTextElement(element)) {
              return (
                <UnhandledElement
                  category="context element"
                  element={element}
                  key={`unhandled-${String(index)}`}
                />
              );
            }
            return (
              <div
                {...stylex.props(styles.contextElement)}
                key={`${element.type}-${String(index)}`}
              >
                <Text className={stylex.props(styles.contextText).className} text={element} />
              </div>
            );
          })
        ) : (
          <span {...stylex.props(styles.unhandled)} data-unhandled-element="context">
            {fallbackLabel(block, "context block")}
          </span>
        )}
      </div>
    </Frame>
  );
}

export function RichTextBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<RichTextBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <RichText block={block} path={path} />
    </Frame>
  );
}

export function MarkdownBlock({
  block,
  className,
}: BlockComponentProps<MarkdownBlockData>): ReactElement {
  const markdown =
    typeof block.text === "string" ? block.text : fallbackLabel(block, "markdown block");
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className} flush>
      <Markdown markdown={markdown} />
    </Frame>
  );
}

export function FileBlock({ block, className }: BlockComponentProps<FileBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.file)}>
        {/* File media never mounts in the Builder (baseline open questions);
            20px sits between the two text lines it fronts (inferred). */}
        <span {...stylex.props(styles.iconSlot)} aria-hidden="true">
          <PaperclipIcon size={20} />
        </span>
        <div>
          <strong>Remote file</strong>
          <div {...stylex.props(styles.smallText)}>
            {typeof block.external_id === "string"
              ? block.external_id
              : fallbackLabel(block, "remote file")}
          </div>
        </div>
      </div>
    </Frame>
  );
}

/**
 * Slack's video block (measured 2026-09-05): 8px of padding around a byline
 * (provider icon and name in black weight, " | ", author), the description,
 * the title (a link when `title_url` is given) with the collapse caret, and a
 * fixed 360x283 poster box that letterboxes the thumbnail on black and plays
 * through a full-size control with a "Video" pill. The renderer cannot embed
 * the player, so the control links to `video_url`.
 */
export function VideoBlock({
  block,
  className,
}: BlockComponentProps<VideoBlockData>): ReactElement {
  const [expanded, setExpanded] = useState(true);
  const titleHref = safeHref(typeof block.title_url === "string" ? block.title_url : undefined);
  const videoHref = safeHref(typeof block.video_url === "string" ? block.video_url : undefined);
  const title: unknown = block.title;
  const titleText =
    isRecord(title) && typeof title["text"] === "string"
      ? title["text"]
      : fallbackLabel(block, "video");
  const description: unknown = block.description;
  const descriptionText =
    isRecord(description) && typeof description["text"] === "string"
      ? description["text"]
      : undefined;
  const providerName = typeof block.provider_name === "string" ? block.provider_name : undefined;
  const providerIcon = safeImageSrc(
    typeof block.provider_icon_url === "string" ? block.provider_icon_url : undefined,
  );
  const authorName = typeof block.author_name === "string" ? block.author_name : undefined;
  const altText = imageAccessibleName(block) ?? IMAGE_FALLBACK_LABEL;
  const thumbnailUrl = safeImageSrc(
    typeof block.thumbnail_url === "string" ? block.thumbnail_url : undefined,
  );
  const playLabel = `Play ${titleText}`;
  const controls = (
    <div {...stylex.props(styles.videoControls)}>
      <span {...stylex.props(styles.videoPlayPill)}>
        <PlayIcon size={20} />
        <span {...stylex.props(styles.videoPlayLabel)}>Video</span>
      </span>
    </div>
  );
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.video)}>
        {providerName === undefined && authorName === undefined ? null : (
          <div {...stylex.props(styles.videoByline)}>
            {providerName === undefined ? null : (
              <span {...stylex.props(styles.videoProvider)}>
                {providerIcon === undefined ? null : (
                  <img {...stylex.props(styles.videoProviderIcon)} alt="" src={providerIcon} />
                )}
                <span {...stylex.props(styles.videoProviderName)}>{providerName}</span>
              </span>
            )}
            {providerName === undefined || authorName === undefined ? null : " | "}
            {authorName === undefined ? null : (
              <span {...stylex.props(styles.videoAuthor)}>{authorName}</span>
            )}
          </div>
        )}
        {descriptionText === undefined ? null : (
          <div {...stylex.props(styles.videoDescription)}>{descriptionText}</div>
        )}
        <div {...stylex.props(styles.videoTitleRow)}>
          {titleHref === undefined ? (
            <span {...stylex.props(styles.videoTitle)}>{titleText}</span>
          ) : (
            <a {...stylex.props(styles.link)} href={titleHref} rel="noreferrer">
              {titleText}
            </a>
          )}
          <span {...stylex.props(styles.videoTrigger)}>
            {" "}
            <MediaToggle
              expanded={expanded}
              onToggle={() => {
                setExpanded((open) => !open);
              }}
              subject="video"
            />
          </span>
        </div>
        {expanded ? (
          <div {...stylex.props(styles.videoRow)}>
            <div {...stylex.props(styles.videoFrame)}>
              {thumbnailUrl === undefined ? null : (
                <img {...stylex.props(styles.videoPoster)} alt={altText} src={thumbnailUrl} />
              )}
              <div {...stylex.props(styles.videoOverlay)}>
                {videoHref === undefined ? null : (
                  <a
                    {...stylex.props(styles.videoPlayHit)}
                    aria-label={playLabel}
                    href={videoHref}
                    rel="noreferrer"
                  />
                )}
                {controls}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Frame>
  );
}
