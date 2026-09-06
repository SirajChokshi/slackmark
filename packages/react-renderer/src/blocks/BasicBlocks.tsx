import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { ImageElement, InteractiveElement, UnhandledElement } from "../elements/Elements.js";
import { PaperclipIcon, PlayIcon } from "../icons.js";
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
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.section)}>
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
          <div {...stylex.props(styles.accessory)}>
            <ImageElement element={accessory} variant="accessory" />
          </div>
        ) : (
          <InteractiveElement
            blockId={blockIdentifier(block)}
            className={stylex.props(styles.accessory).className}
            element={block.accessory}
            path={`${path}.accessory`}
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

export function ImageBlock({
  block,
  className,
}: BlockComponentProps<ImageBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <ImageElement element={block} />
      {block.title === undefined ? null : (
        <Text className={stylex.props(styles.smallText).className} text={block.title} />
      )}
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
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.context)}>
        {Array.isArray(elements) ? (
          elements.map((element, index) => {
            if (isImageElementData(element)) {
              return (
                <ImageElement
                  element={element}
                  key={`${element.type}-${String(index)}`}
                  variant="context"
                />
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

export function VideoBlock({
  block,
  className,
}: BlockComponentProps<VideoBlockData>): ReactElement {
  const href = safeHref(
    typeof block.title_url === "string"
      ? block.title_url
      : typeof block.video_url === "string"
        ? block.video_url
        : undefined,
  );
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
  const altText = imageAccessibleName(block) ?? IMAGE_FALLBACK_LABEL;
  const thumbnailUrl = safeImageSrc(
    typeof block.thumbnail_url === "string" ? block.thumbnail_url : undefined,
  );
  const content: ReactNode = (
    <>
      {thumbnailUrl === undefined ? null : (
        <span {...stylex.props(styles.videoThumbnail)}>
          <img {...stylex.props(styles.image, styles.cardHero)} alt={altText} src={thumbnailUrl} />
          <span {...stylex.props(styles.videoPlayBadge)} aria-hidden="true">
            <PlayIcon size={20} />
          </span>
        </span>
      )}
      <div {...stylex.props(styles.cardContent)}>
        <strong>{titleText}</strong>
        {descriptionText}
        {typeof block.provider_name !== "string" ? null : (
          <span {...stylex.props(styles.smallText)}>{block.provider_name}</span>
        )}
      </div>
    </>
  );
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      {href === undefined ? (
        <div {...stylex.props(styles.card)} aria-label={altText}>
          {content}
        </div>
      ) : (
        <a {...stylex.props(styles.card)} aria-label={altText} href={href} rel="noreferrer">
          {content}
        </a>
      )}
    </Frame>
  );
}
