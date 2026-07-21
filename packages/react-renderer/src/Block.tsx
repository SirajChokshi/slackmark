import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { assertNever } from "./assert-never.js";
import {
  AlertBlock,
  CardBlock,
  CarouselBlock,
  DataTableBlock,
  DataVisualizationBlock,
  PlanBlock,
  TableBlock,
  TaskCardBlock,
} from "./blocks/AdvancedBlocks.js";
import {
  ContextBlock,
  DividerBlock,
  FileBlock,
  Frame,
  HeaderBlock,
  ImageBlock,
  MarkdownBlock,
  RichTextBlock,
  SectionBlock,
  VideoBlock,
} from "./blocks/BasicBlocks.js";
import { ActionsBlock, ContextActionsBlock, InputBlock } from "./blocks/InteractiveBlocks.js";
import { BLOCK_TYPES, type BlockType } from "./constants.js";
import { ImageElement } from "./elements/Elements.js";
import { discriminator, fallbackLabel } from "./runtime.js";
import { joinClassNames, styles } from "./styles.js";
import { RichText } from "./text/RichText.js";
import type { BlockComponentProps, ContainerBlockData, RenderableBlock } from "./types.js";

export type BlockProps = BlockComponentProps<RenderableBlock>;

function isKnownBlockType(value: string | undefined): value is BlockType {
  return value !== undefined && BLOCK_TYPES.includes(value as BlockType);
}

export function Block({ block, className, path = "block" }: BlockProps): ReactElement {
  const runtimeType = discriminator(block as unknown);
  if (!isKnownBlockType(runtimeType)) {
    const sx = stylex.props(styles.block, styles.unhandled);
    return (
      <div
        {...sx}
        className={joinClassNames(sx.className, className)}
        data-block-type={runtimeType ?? "unknown"}
        data-unhandled-block
        role="note"
      >
        {fallbackLabel(block, "Slack block")}
      </div>
    );
  }

  switch (block.type) {
    case "actions":
      return <ActionsBlock block={block} className={className} path={path} />;
    case "alert":
      return <AlertBlock block={block} className={className} path={path} />;
    case "card":
      return <CardBlock block={block} className={className} path={path} />;
    case "carousel":
      return <CarouselBlock block={block} className={className} path={path} />;
    case "container":
      return <ContainerBlock block={block} className={className} path={path} />;
    case "context":
      return <ContextBlock block={block} className={className} path={path} />;
    case "context_actions":
      return <ContextActionsBlock block={block} className={className} path={path} />;
    case "data_table":
      return <DataTableBlock block={block} className={className} path={path} />;
    case "data_visualization":
      return <DataVisualizationBlock block={block} className={className} path={path} />;
    case "divider":
      return <DividerBlock block={block} className={className} path={path} />;
    case "file":
      return <FileBlock block={block} className={className} path={path} />;
    case "header":
      return <HeaderBlock block={block} className={className} path={path} />;
    case "image":
      return <ImageBlock block={block} className={className} path={path} />;
    case "input":
      return <InputBlock block={block} className={className} path={path} />;
    case "markdown":
      return <MarkdownBlock block={block} className={className} path={path} />;
    case "plan":
      return <PlanBlock block={block} className={className} path={path} />;
    case "rich_text":
      return <RichTextBlock block={block} className={className} path={path} />;
    case "section":
      return <SectionBlock block={block} className={className} path={path} />;
    case "table":
      return <TableBlock block={block} className={className} path={path} />;
    case "task_card":
      return <TaskCardBlock block={block} className={className} path={path} />;
    case "video":
      return <VideoBlock block={block} className={className} path={path} />;
    default:
      return assertNever(block);
  }
}

// ContainerBlock lives beside Block (not in AdvancedBlocks) because its
// children re-enter the Block dispatch — anywhere else would be a cycle.

function ContainerChild({
  block,
  path,
}: {
  readonly block: ContainerBlockData["child_blocks"][number];
  readonly path: string;
}): ReactElement {
  const runtimeType = discriminator(block as unknown);
  if (!isKnownBlockType(runtimeType)) {
    return (
      <div
        {...stylex.props(styles.unhandled)}
        data-block-type={runtimeType ?? "unknown"}
        data-unhandled-block
      >
        {fallbackLabel(block, "Slack block")}
      </div>
    );
  }
  return <Block block={block} path={path} />;
}

function ContainerHeaderContents({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  return (
    <>
      {block.icon === undefined ? null : (
        <ImageElement
          className={stylex.props(styles.cardIcon).className}
          element={block.icon}
          path={`${path}.icon`}
        />
      )}
      <div>
        {block.rich_text_title === undefined ? (
          block.title === undefined ? null : (
            <strong>{block.title.text}</strong>
          )
        ) : (
          <RichText block={block.rich_text_title} path={`${path}.rich_text_title`} />
        )}
        {block.subtitle === undefined ? null : (
          <div {...stylex.props(styles.smallText)}>{block.subtitle.text}</div>
        )}
      </div>
    </>
  );
}

function ContainerBody({
  block,
  path,
}: {
  readonly block: ContainerBlockData;
  readonly path: string;
}): ReactElement {
  return (
    <div {...stylex.props(styles.containerBody)}>
      {block.child_blocks.map((child, index) => (
        <ContainerChild
          block={child}
          key={`${child.type}-${child.block_id ?? String(index)}`}
          path={`${path}.child_blocks[${String(index)}]`}
        />
      ))}
    </div>
  );
}

export function ContainerBlock({
  block,
  className,
  path = "block",
}: BlockComponentProps<ContainerBlockData>): ReactElement {
  return (
    <Frame blockId={block.block_id} blockType={block.type} className={className}>
      {block.is_collapsible === true ? (
        <details {...stylex.props(styles.container)} open={block.default_collapsed !== true}>
          <summary
            {...stylex.props(
              styles.containerHeader,
              block.has_header_divider === true && styles.containerHeaderDivider,
            )}
          >
            <ContainerHeaderContents block={block} path={path} />
          </summary>
          <ContainerBody block={block} path={path} />
        </details>
      ) : (
        <div {...stylex.props(styles.container)}>
          <div
            {...stylex.props(
              styles.containerHeader,
              block.has_header_divider === true && styles.containerHeaderDivider,
            )}
          >
            <ContainerHeaderContents block={block} path={path} />
          </div>
          <ContainerBody block={block} path={path} />
        </div>
      )}
    </Frame>
  );
}
