import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { useBlockKitContext } from "../context.js";
import { ImageElement, InteractiveElement } from "../elements/Elements.js";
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
import { assertBlockType } from "../validation.js";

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

function useValidateBlock(
  block: unknown,
  type:
    | "context"
    | "divider"
    | "file"
    | "header"
    | "image"
    | "markdown"
    | "rich_text"
    | "section"
    | "video",
  path: string,
): void {
  const { surface } = useBlockKitContext();
  assertBlockType(block, type, surface, path);
}

export function SectionBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<SectionBlockData>): ReactElement {
  useValidateBlock(block, "section", path);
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
  path = "block",
}: BlockComponentProps<HeaderBlockData>): ReactElement {
  useValidateBlock(block, "header", path);
  const level = block.level ?? 1;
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
  path = "block",
}: BlockComponentProps<DividerBlockData>): ReactElement {
  useValidateBlock(block, "divider", path);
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
  useValidateBlock(block, "image", path);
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

export function ContextBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ContextBlockData>): ReactElement {
  useValidateBlock(block, "context", path);
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <div {...stylex.props(styles.context)}>
        {block.elements.map((element, index) =>
          element.type === "image" ? (
            <ImageElement
              element={element}
              key={`${element.type}-${String(index)}`}
              path={`${path}.elements[${String(index)}]`}
              variant="context"
            />
          ) : (
            <Text
              className={stylex.props(styles.contextText).className}
              key={`${element.type}-${String(index)}`}
              path={`${path}.elements[${String(index)}]`}
              text={element}
            />
          ),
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
  useValidateBlock(block, "rich_text", path);
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <RichText block={block} path={path} />
    </Frame>
  );
}

export function MarkdownBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<MarkdownBlockData>): ReactElement {
  useValidateBlock(block, "markdown", path);
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      <Markdown markdown={block.text} />
    </Frame>
  );
}

export function FileBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<FileBlockData>): ReactElement {
  useValidateBlock(block, "file", path);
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
  path = "block",
}: BlockComponentProps<VideoBlockData>): ReactElement {
  useValidateBlock(block, "video", path);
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
