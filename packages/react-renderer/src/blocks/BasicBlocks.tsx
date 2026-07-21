import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { ImageElement, InteractiveElement } from "../elements/Elements.js";
import { discriminator, fallbackLabel, isRecord } from "../runtime.js";
import { safeHref } from "../safe-url.js";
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
  ImageBlockData,
  MarkdownBlockData,
  RichTextBlockData,
  SectionBlockData,
  VideoBlockData,
} from "../types.js";

interface FrameProps {
  readonly blockId?: string | undefined;
  readonly blockType: string;
  readonly children: ReactNode;
  readonly className?: string | undefined;
}

function Frame({ blockId, blockType, children, className }: FrameProps): ReactElement {
  const sx = stylex.props(styles.block);
  return (
    <div
      {...sx}
      className={joinClassNames(sx.className, className)}
      data-block-id={blockId}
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
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.section)}>
        <div {...stylex.props(styles.sectionContent)}>
          {block.text === undefined ? null : <Text path={`${path}.text`} text={block.text} />}
          {block.fields === undefined ? null : (
            <div {...stylex.props(styles.fields)}>
              {block.fields.map((field, index) => (
                <Text
                  key={`${field.type}-${String(index)}`}
                  path={`${path}.fields[${String(index)}]`}
                  text={field}
                />
              ))}
            </div>
          )}
        </div>
        {block.accessory === undefined ? null : block.accessory.type === "image" ? (
          <div {...stylex.props(styles.accessory)}>
            <ImageElement
              element={block.accessory}
              path={`${path}.accessory`}
              variant="accessory"
            />
          </div>
        ) : (
          <InteractiveElement
            blockId={block.block_id}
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
  const level = Math.min(4, Math.max(1, Math.trunc(block.level ?? 1)));
  const content = block.text.text;
  const headingStyles = stylex.props(
    styles.heading,
    level === 1 && styles.heading1,
    level === 2 && styles.heading2,
    level === 3 && styles.heading3,
    level === 4 && styles.heading4,
  );
  const heading =
    level === 1 ? (
      <h1 {...headingStyles}>{content}</h1>
    ) : level === 2 ? (
      <h2 {...headingStyles}>{content}</h2>
    ) : level === 3 ? (
      <h3 {...headingStyles}>{content}</h3>
    ) : (
      <h4 {...headingStyles}>{content}</h4>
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
  path = "block",
}: BlockComponentProps<ImageBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <ImageElement element={block} path={path} />
      {block.title === undefined ? null : (
        <Text
          className={stylex.props(styles.smallText).className}
          path={`${path}.title`}
          text={block.title}
        />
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
  path = "block",
}: BlockComponentProps<ContextBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.context)}>
        {block.elements.map((element, index) => {
          if (element.type === "image") {
            return (
              <ImageElement
                element={element}
                key={`${element.type}-${String(index)}`}
                path={`${path}.elements[${String(index)}]`}
                variant="context"
              />
            );
          }
          if (!isContextTextElement(element)) {
            return (
              <span
                {...stylex.props(styles.unhandled)}
                data-unhandled-element={discriminator(element) ?? "unknown"}
                key={`unhandled-${String(index)}`}
              >
                {fallbackLabel(element, "context element")}
              </span>
            );
          }
          return (
            <Text
              className={stylex.props(styles.contextText).className}
              key={`${element.type}-${String(index)}`}
              path={`${path}.elements[${String(index)}]`}
              text={element}
            />
          );
        })}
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
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <Markdown markdown={block.text} />
    </Frame>
  );
}

export function FileBlock({ block, className }: BlockComponentProps<FileBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.file)}>
        <span aria-hidden="true">📎</span>
        <div>
          <strong>Remote file</strong>
          <div {...stylex.props(styles.smallText)}>{block.external_id}</div>
        </div>
      </div>
    </Frame>
  );
}

export function VideoBlock({
  block,
  className,
}: BlockComponentProps<VideoBlockData>): ReactElement {
  const href = safeHref(block.title_url ?? block.video_url);
  const content: ReactNode = (
    <>
      <img
        {...stylex.props(styles.image, styles.cardHero)}
        alt={block.alt_text}
        src={block.thumbnail_url}
      />
      <div {...stylex.props(styles.cardContent)}>
        <strong>{block.title.text}</strong>
        {block.description === undefined ? null : block.description.text}
        {block.provider_name === undefined ? null : (
          <span {...stylex.props(styles.smallText)}>{block.provider_name}</span>
        )}
      </div>
    </>
  );
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      {href === undefined ? (
        <div {...stylex.props(styles.card)} aria-label={block.alt_text}>
          {content}
        </div>
      ) : (
        <a {...stylex.props(styles.card)} aria-label={block.alt_text} href={href} rel="noreferrer">
          {content}
        </a>
      )}
    </Frame>
  );
}
